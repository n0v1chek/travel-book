const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware } = require('../middlewares/auth');
const crypto = require('crypto');

// Configuration (fallback values, tiers take priority)
const SUBSCRIPTION_PRICE = parseFloat(process.env.SUBSCRIPTION_PRICE || '2990');
const SUBSCRIPTION_DAYS = parseInt(process.env.SUBSCRIPTION_DAYS || '365');
const WEBAPP_URL = process.env.WEBAPP_URL;

// YooKassa configuration
const YOOKASSA_SHOP_ID = process.env.YOOKASSA_SHOP_ID;
const YOOKASSA_SECRET_KEY = process.env.YOOKASSA_SECRET_KEY;

// T-Kassa configuration
const TKASSA_TERMINAL_KEY = process.env.TKASSA_TERMINAL_KEY;
const TKASSA_PASSWORD = process.env.TKASSA_PASSWORD;

// Prodamus configuration
const PRODAMUS_API_KEY = process.env.PRODAMUS_API_KEY;
const PRODAMUS_SHOP_ID = process.env.PRODAMUS_SHOP_ID;

// Check which payment providers are configured
const getAvailableProviders = () => {
  const providers = [];

  if (YOOKASSA_SHOP_ID && YOOKASSA_SECRET_KEY) {
    providers.push({
      id: 'yookassa',
      name: 'ЮMoney / Банковская карта',
      icon: '💳',
    });
  }

  if (TKASSA_TERMINAL_KEY && TKASSA_PASSWORD) {
    providers.push({
      id: 'tkassa',
      name: 'Т-Касса',
      icon: '🏦',
    });
  }

  if (PRODAMUS_API_KEY && PRODAMUS_SHOP_ID) {
    providers.push({
      id: 'prodamus',
      name: 'Prodamus',
      icon: '💰',
    });
  }

  return providers;
};

// Helper to make YooKassa API requests
const yookassaRequest = async (method, endpoint, data = null) => {
  const auth = Buffer.from(`${YOOKASSA_SHOP_ID}:${YOOKASSA_SECRET_KEY}`).toString('base64');

  const options = {
    method,
    headers: {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/json',
      'Idempotence-Key': crypto.randomUUID(),
    },
  };

  if (data) {
    options.body = JSON.stringify(data);
  }

  const response = await fetch(`https://api.yookassa.ru/v3/${endpoint}`, options);
  return response.json();
};

// Helper to make T-Kassa API requests
const tkassaRequest = async (method, endpoint, data = null) => {
  const options = {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
  };

  if (data) {
    data.TerminalKey = TKASSA_TERMINAL_KEY;

    const values = Object.keys(data)
      .sort()
      .map(key => data[key])
      .join('') + TKASSA_PASSWORD;
    data.Token = crypto.createHash('sha256').update(values).digest('hex');

    options.body = JSON.stringify(data);
  }

  const response = await fetch(`https://securepay.tinkoff.ru/v2/${endpoint}`, options);
  return response.json();
};

// Helper to make Prodamus API requests
const prodamusRequest = async (data) => {
  const options = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${PRODAMUS_API_KEY}`,
    },
    body: JSON.stringify(data),
  };

  const response = await fetch(`https://api.prodamus.ru/v1/payments/create`, options);
  return response.json();
};

// Get subscription tiers
router.get('/tiers', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, name, code, price, days, has_vip_access, description, features, position
       FROM subscription_tiers
       WHERE is_active = TRUE
       ORDER BY position ASC`
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get tiers error:', error);
    // If table doesn't exist yet, return default tier
    res.json([
      { id: 1, name: '3 месяца', code: 'tier_1', price: 1990, days: 90, has_vip_access: false },
      { id: 2, name: '1 год', code: 'tier_2', price: 2990, days: 365, has_vip_access: false },
      { id: 3, name: '1 год + VIP', code: 'tier_3', price: 3990, days: 365, has_vip_access: true },
    ]);
  }
});

// Get subscription info and price
router.get('/subscription-info', async (req, res) => {
  try {
    const providers = getAvailableProviders();

    // Get tiers
    let tiers = [];
    try {
      const tiersResult = await db.query(
        `SELECT id, name, code, price, days, has_vip_access, features
         FROM subscription_tiers WHERE is_active = TRUE ORDER BY position ASC`
      );
      tiers = tiersResult.rows;
    } catch (e) {
      // Fallback if table doesn't exist
      tiers = [
        { id: 1, name: '3 месяца', code: 'tier_1', price: 1990, days: 90, has_vip_access: false },
        { id: 2, name: '1 год', code: 'tier_2', price: 2990, days: 365, has_vip_access: false },
        { id: 3, name: '1 год + VIP', code: 'tier_3', price: 3990, days: 365, has_vip_access: true },
      ];
    }

    res.json({
      price: SUBSCRIPTION_PRICE,
      days: SUBSCRIPTION_DAYS,
      currency: 'RUB',
      providers: providers,
      isConfigured: providers.length > 0,
      tiers: tiers,
    });
  } catch (error) {
    console.error('Get subscription info error:', error);
    res.status(500).json({ error: 'Failed to get subscription info' });
  }
});

// Create payment
router.post('/create', authMiddleware, async (req, res) => {
  try {
    const { provider = 'yookassa', tierId } = req.body;
    const user = req.user;

    // Get tier info
    let tierPrice = SUBSCRIPTION_PRICE;
    let tierDays = SUBSCRIPTION_DAYS;
    let tierName = 'Подписка';
    let actualTierId = tierId;

    if (tierId) {
      try {
        const tierResult = await db.query(
          'SELECT * FROM subscription_tiers WHERE id = $1 AND is_active = TRUE',
          [tierId]
        );
        if (tierResult.rows.length > 0) {
          const tier = tierResult.rows[0];
          tierPrice = parseFloat(tier.price);
          tierDays = tier.days;
          tierName = tier.name;
        }
      } catch (e) {
        console.error('Failed to get tier:', e);
      }
    }

    let payment = null;
    let confirmationUrl = null;
    let paymentId = null;

    if (provider === 'yookassa') {
      if (!YOOKASSA_SHOP_ID || !YOOKASSA_SECRET_KEY) {
        return res.status(500).json({ error: 'YooKassa не настроена' });
      }

      payment = await yookassaRequest('POST', 'payments', {
        amount: {
          value: tierPrice.toFixed(2),
          currency: 'RUB',
        },
        confirmation: {
          type: 'redirect',
          return_url: `${WEBAPP_URL}/payment/success`,
        },
        capture: true,
        description: `Travel Book - ${tierName} (${tierDays} дней)`,
        metadata: {
          user_id: user.id,
          telegram_id: user.telegram_id,
          provider: 'yookassa',
          tier_id: actualTierId,
        },
      });

      if (payment.id) {
        paymentId = payment.id;
        confirmationUrl = payment.confirmation.confirmation_url;
      }
    } else if (provider === 'tkassa') {
      if (!TKASSA_TERMINAL_KEY || !TKASSA_PASSWORD) {
        return res.status(500).json({ error: 'Т-Касса не настроена' });
      }

      const orderId = `TB_${user.id}_${Date.now()}`;

      payment = await tkassaRequest('POST', 'Init', {
        Amount: tierPrice * 100,
        OrderId: orderId,
        Description: `Travel Book - ${tierName} (${tierDays} дней)`,
        DATA: {
          user_id: user.id,
          telegram_id: user.telegram_id,
          tier_id: actualTierId,
        },
        SuccessURL: `${WEBAPP_URL}/payment/success`,
        FailURL: `${WEBAPP_URL}/payment`,
      });

      if (payment.Success) {
        paymentId = payment.PaymentId;
        confirmationUrl = payment.PaymentURL;
      }
    } else if (provider === 'prodamus') {
      if (!PRODAMUS_API_KEY || !PRODAMUS_SHOP_ID) {
        return res.status(500).json({ error: 'Prodamus не настроен' });
      }

      const orderId = `TB_${user.id}_${Date.now()}`;

      payment = await prodamusRequest({
        shop_id: PRODAMUS_SHOP_ID,
        order_id: orderId,
        amount: tierPrice,
        currency: 'RUB',
        description: `Travel Book - ${tierName} (${tierDays} дней)`,
        success_url: `${WEBAPP_URL}/payment/success`,
        fail_url: `${WEBAPP_URL}/payment`,
        metadata: {
          user_id: user.id,
          telegram_id: user.telegram_id,
          tier_id: actualTierId,
        },
      });

      if (payment.payment_id) {
        paymentId = payment.payment_id;
        confirmationUrl = payment.payment_url;
      }
    }

    if (paymentId && confirmationUrl) {
      // Save payment to database
      await db.query(
        `INSERT INTO payments (user_id, payment_id, amount, status, provider, tier_id)
         VALUES ($1, $2, $3, 'pending', $4, $5)`,
        [user.id, paymentId, tierPrice, provider, actualTierId]
      );

      res.json({
        paymentId,
        confirmationUrl,
        amount: tierPrice,
        days: tierDays,
        tierName: tierName,
      });
    } else {
      console.error('Payment creation failed:', payment);
      res.status(500).json({ error: 'Не удалось создать платёж', details: payment });
    }
  } catch (error) {
    console.error('Create payment error:', error);
    res.status(500).json({ error: 'Ошибка создания платежа' });
  }
});

// YooKassa webhook
router.post('/webhook/yookassa', async (req, res) => {
  try {
    const { event, object: payment } = req.body;

    console.log('YooKassa webhook:', event, payment?.id);

    if (event === 'payment.succeeded' && payment) {
      await processSuccessfulPayment(
        payment.id,
        payment.metadata?.user_id,
        'yookassa',
        payment,
        payment.metadata?.tier_id
      );
    } else if (event === 'payment.canceled' && payment) {
      await updatePaymentStatus(payment.id, 'canceled');
    }

    res.json({ success: true });
  } catch (error) {
    console.error('YooKassa webhook error:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// T-Kassa webhook
router.post('/webhook/tkassa', async (req, res) => {
  try {
    const { Status, PaymentId, OrderId, DATA } = req.body;

    console.log('T-Kassa webhook:', Status, PaymentId);

    const userId = OrderId?.split('_')[1];
    const tierId = DATA?.tier_id;

    if (Status === 'CONFIRMED' && userId) {
      await processSuccessfulPayment(PaymentId, userId, 'tkassa', req.body, tierId);
    } else if (Status === 'REJECTED' || Status === 'CANCELED') {
      await updatePaymentStatus(PaymentId, 'canceled');
    }

    res.send('OK');
  } catch (error) {
    console.error('T-Kassa webhook error:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// Prodamus webhook
router.post('/webhook/prodamus', async (req, res) => {
  try {
    const { payment_id, status, metadata } = req.body;

    console.log('Prodamus webhook:', status, payment_id);

    if (status === 'success' && metadata?.user_id) {
      await processSuccessfulPayment(
        payment_id,
        metadata.user_id,
        'prodamus',
        req.body,
        metadata.tier_id
      );
    } else if (status === 'failed' || status === 'canceled') {
      await updatePaymentStatus(payment_id, 'canceled');
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Prodamus webhook error:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// Legacy webhook endpoint
router.post('/webhook', async (req, res) => {
  if (req.body.event && req.body.object) {
    return router.handle({ ...req, url: '/webhook/yookassa' }, res);
  } else if (req.body.TerminalKey) {
    return router.handle({ ...req, url: '/webhook/tkassa' }, res);
  } else {
    return router.handle({ ...req, url: '/webhook/prodamus' }, res);
  }
});

// Helper: Process successful payment
async function processSuccessfulPayment(paymentId, userId, provider, paymentData, tierId) {
  try {
    // Get tier info
    let tierDays = SUBSCRIPTION_DAYS;
    let tierPrice = SUBSCRIPTION_PRICE;
    let tierName = 'Подписка';

    if (tierId) {
      try {
        const tierResult = await db.query(
          'SELECT * FROM subscription_tiers WHERE id = $1',
          [tierId]
        );
        if (tierResult.rows.length > 0) {
          const tier = tierResult.rows[0];
          tierDays = tier.days;
          tierPrice = parseFloat(tier.price);
          tierName = tier.name;
        }
      } catch (e) {
        console.error('Failed to get tier for subscription:', e);
      }
    }

    // Update payment status
    await db.query(
      `UPDATE payments SET status = 'succeeded', payment_method = $1, metadata = $2, tier_id = $3, updated_at = NOW()
       WHERE payment_id = $4`,
      [provider, JSON.stringify(paymentData), tierId, paymentId]
    );

    // Check for existing active subscription to extend
    const activeSubResult = await db.query(
      `SELECT * FROM subscriptions
       WHERE user_id = $1 AND status = 'active' AND expires_at > NOW()
       ORDER BY expires_at DESC LIMIT 1`,
      [userId]
    );

    let startsAt, expiresAt;

    if (activeSubResult.rows.length > 0) {
      // Extend existing subscription
      startsAt = activeSubResult.rows[0].starts_at;
      expiresAt = new Date(activeSubResult.rows[0].expires_at);
      expiresAt.setDate(expiresAt.getDate() + tierDays);
    } else {
      // Create new subscription
      startsAt = new Date();
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + tierDays);
    }

    await db.query(
      `INSERT INTO subscriptions (user_id, tier_id, starts_at, expires_at, payment_id, amount, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'active')`,
      [userId, tierId, startsAt, expiresAt, paymentId, tierPrice]
    );

    console.log(`✅ Subscription created for user ${userId} via ${provider} (tier: ${tierName}, ${tierDays} days)`);

    // Get user's telegram_id for notification
    const userResult = await db.query('SELECT telegram_id FROM users WHERE id = $1', [userId]);
    if (userResult.rows[0]?.telegram_id) {
      const message = `🎉 <b>Подписка активирована!</b>\n\nСпасибо за покупку! Ваша подписка "<b>${tierName}</b>" активна до ${expiresAt.toLocaleDateString('ru-RU')}.\n\nТеперь вам доступен весь контент приложения. Приятных путешествий! ✈️`;

      await db.query(
        `INSERT INTO notifications (message, user_ids, status) VALUES ($1, $2, 'pending')`,
        [message, JSON.stringify([userResult.rows[0].telegram_id])]
      );
    }

  } catch (error) {
    console.error('Process successful payment error:', error);
    throw error;
  }
}

// Helper: Update payment status
async function updatePaymentStatus(paymentId, status) {
  await db.query(
    `UPDATE payments SET status = $1, updated_at = NOW() WHERE payment_id = $2`,
    [status, paymentId]
  );
}

// Check payment status
router.get('/status/:paymentId', authMiddleware, async (req, res) => {
  try {
    const { paymentId } = req.params;

    const result = await db.query(
      `SELECT * FROM payments WHERE payment_id = $1 AND user_id = $2`,
      [paymentId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    const payment = result.rows[0];

    if (payment.status === 'pending') {
      const provider = payment.provider;

      if (provider === 'yookassa' && YOOKASSA_SHOP_ID) {
        const yookassaPayment = await yookassaRequest('GET', `payments/${paymentId}`);
        if (yookassaPayment.status && yookassaPayment.status !== payment.status) {
          if (yookassaPayment.status === 'succeeded') {
            await processSuccessfulPayment(
              paymentId,
              req.user.id,
              'yookassa',
              yookassaPayment,
              yookassaPayment.metadata?.tier_id
            );
          }
          await updatePaymentStatus(paymentId, yookassaPayment.status);
          payment.status = yookassaPayment.status;
        }
      }
    }

    const subResult = await db.query(
      `SELECT s.*, t.name as tier_name, t.has_vip_access
       FROM subscriptions s
       LEFT JOIN subscription_tiers t ON s.tier_id = t.id
       WHERE s.payment_id = $1`,
      [paymentId]
    );

    res.json({
      payment,
      subscription: subResult.rows[0] || null,
    });
  } catch (error) {
    console.error('Check status error:', error);
    res.status(500).json({ error: 'Failed to check payment status' });
  }
});

// Get user's payments history
router.get('/history', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT p.*, t.name as tier_name
       FROM payments p
       LEFT JOIN subscription_tiers t ON p.tier_id = t.id
       WHERE p.user_id = $1
       ORDER BY p.created_at DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get history error:', error);
    res.status(500).json({ error: 'Failed to get payment history' });
  }
});

module.exports = router;
