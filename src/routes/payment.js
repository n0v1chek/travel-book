const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware } = require('../middlewares/auth');
const crypto = require('crypto');

// Configuration (legacy - used as fallback)
const SUBSCRIPTION_PRICE = parseFloat(process.env.SUBSCRIPTION_PRICE || '1000');
const SUBSCRIPTION_DAYS = parseInt(process.env.SUBSCRIPTION_DAYS || '365');
const WEBAPP_URL = process.env.WEBAPP_URL;

// Helper: Get tier by id
const getTierById = async (tierId) => {
  const result = await db.query(
    'SELECT * FROM subscription_tiers WHERE id = $1 AND is_active = TRUE',
    [tierId]
  );
  return result.rows[0] || null;
};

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
    // Add terminal key and generate token
    data.TerminalKey = TKASSA_TERMINAL_KEY;

    // Generate token (SHA-256 hash of sorted values + password)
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

// Get all active tiers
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
    res.status(500).json({ error: 'Failed to get tiers' });
  }
});

// Get subscription info and price (legacy + new tiers)
router.get('/subscription-info', async (req, res) => {
  try {
    const providers = getAvailableProviders();

    // Get tiers from database
    const tiersResult = await db.query(
      `SELECT id, name, code, price, days, has_vip_access, description, features, position
       FROM subscription_tiers
       WHERE is_active = TRUE
       ORDER BY position ASC`
    );

    res.json({
      price: SUBSCRIPTION_PRICE,
      days: SUBSCRIPTION_DAYS,
      currency: 'RUB',
      providers: providers,
      isConfigured: providers.length > 0,
      tiers: tiersResult.rows,
    });
  } catch (error) {
    console.error('Get subscription info error:', error);
    res.status(500).json({ error: 'Failed to get subscription info' });
  }
});

// Create payment
router.post('/create', authMiddleware, async (req, res) => {
  try {
    const { provider = 'yookassa', tier_id } = req.body;
    const user = req.user;

    // Get tier info
    let price = SUBSCRIPTION_PRICE;
    let days = SUBSCRIPTION_DAYS;
    let tierName = 'Подписка';
    let tier = null;

    if (tier_id) {
      tier = await getTierById(tier_id);
      if (!tier) {
        return res.status(400).json({ error: 'Тариф не найден' });
      }
      price = parseFloat(tier.price);
      days = tier.days;
      tierName = tier.name;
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
          value: price.toFixed(2),
          currency: 'RUB',
        },
        confirmation: {
          type: 'redirect',
          return_url: `${WEBAPP_URL}/payment/success`,
        },
        capture: true,
        description: `Travel Book - ${tierName} (${days} дней)`,
        metadata: {
          user_id: user.id,
          telegram_id: user.telegram_id,
          tier_id: tier_id || null,
          provider: 'yookassa',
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

      const orderId = `TB_${user.id}_${tier_id || 0}_${Date.now()}`;

      payment = await tkassaRequest('POST', 'Init', {
        Amount: price * 100, // in kopeks
        OrderId: orderId,
        Description: `Travel Book - ${tierName} (${days} дней)`,
        DATA: {
          user_id: user.id,
          telegram_id: user.telegram_id,
          tier_id: tier_id || null,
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

      payment = await prodamusRequest({
        shop_id: PRODAMUS_SHOP_ID,
        order_id: `TB_${user.id}_${tier_id || 0}_${Date.now()}`,
        amount: price,
        currency: 'RUB',
        description: `Travel Book - ${tierName} (${days} дней)`,
        customer: {
          telegram_id: user.telegram_id,
        },
        success_url: `${WEBAPP_URL}/payment/success`,
        fail_url: `${WEBAPP_URL}/payment`,
        metadata: {
          user_id: user.id,
          telegram_id: user.telegram_id,
          tier_id: tier_id || null,
        },
      });

      if (payment.payment_id) {
        paymentId = payment.payment_id;
        confirmationUrl = payment.payment_url;
      }
    } else {
      return res.status(400).json({ error: 'Неизвестная платёжная система' });
    }

    if (paymentId && confirmationUrl) {
      // Save payment to database with tier_id in metadata
      const metadata = {
        ...payment,
        tier_id: tier_id || null,
      };

      await db.query(
        `INSERT INTO payments (user_id, payment_id, amount, currency, status, payment_method, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [user.id, paymentId, price, 'RUB', 'pending', provider, JSON.stringify(metadata)]
      );

      res.json({
        paymentId,
        confirmationUrl,
        provider,
        tier: tier ? { id: tier.id, name: tier.name, price, days } : null,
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
      await processSuccessfulPayment(payment.id, payment.metadata?.user_id, 'yookassa', payment);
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
    const { Status, PaymentId, OrderId } = req.body;

    console.log('T-Kassa webhook:', Status, PaymentId);

    // Extract user_id from OrderId (format: TB_userId_timestamp)
    const userId = OrderId?.split('_')[1];

    if (Status === 'CONFIRMED' && userId) {
      await processSuccessfulPayment(PaymentId, userId, 'tkassa', req.body);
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
      await processSuccessfulPayment(payment_id, metadata.user_id, 'prodamus', req.body);
    } else if (status === 'failed' || status === 'canceled') {
      await updatePaymentStatus(payment_id, 'canceled');
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Prodamus webhook error:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// Legacy webhook endpoint (for backward compatibility)
router.post('/webhook', async (req, res) => {
  // Try to detect provider from request
  if (req.body.event && req.body.object) {
    // YooKassa format
    return router.handle({ ...req, url: '/webhook/yookassa' }, res);
  } else if (req.body.TerminalKey) {
    // T-Kassa format
    return router.handle({ ...req, url: '/webhook/tkassa' }, res);
  } else {
    // Assume Prodamus
    return router.handle({ ...req, url: '/webhook/prodamus' }, res);
  }
});

// Helper: Process successful payment
async function processSuccessfulPayment(paymentId, userId, provider, paymentData) {
  try {
    // Get payment record to extract tier_id
    const paymentResult = await db.query(
      'SELECT metadata FROM payments WHERE payment_id = $1',
      [paymentId]
    );

    let tierId = null;
    let tier = null;
    let days = SUBSCRIPTION_DAYS;
    let price = SUBSCRIPTION_PRICE;
    let tierName = 'Подписка';
    let hasVipAccess = false;

    if (paymentResult.rows[0]?.metadata) {
      const metadata = paymentResult.rows[0].metadata;
      tierId = metadata.tier_id || paymentData.metadata?.tier_id || null;
    }

    // If no tier_id in stored metadata, check paymentData
    if (!tierId && paymentData.metadata?.tier_id) {
      tierId = paymentData.metadata.tier_id;
    }

    // Get tier info if tierId exists
    if (tierId) {
      tier = await getTierById(tierId);
      if (tier) {
        days = tier.days;
        price = parseFloat(tier.price);
        tierName = tier.name;
        hasVipAccess = tier.has_vip_access;
      }
    }

    // Update payment status
    await db.query(
      `UPDATE payments SET status = 'succeeded', payment_method = $1, metadata = $2, updated_at = NOW()
       WHERE payment_id = $3`,
      [provider, JSON.stringify({ ...paymentData, tier_id: tierId }), paymentId]
    );

    // Create subscription with tier_id
    const startsAt = new Date();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + days);

    await db.query(
      `INSERT INTO subscriptions (user_id, tier_id, starts_at, expires_at, payment_id, amount, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'active')`,
      [userId, tierId, startsAt, expiresAt, paymentId, price]
    );

    console.log(`✅ Subscription created for user ${userId} via ${provider} (tier: ${tierName})`);

    // Get user's telegram_id for notification
    const userResult = await db.query('SELECT telegram_id FROM users WHERE id = $1', [userId]);
    if (userResult.rows[0]?.telegram_id) {
      // Create notification for the user
      let vipText = hasVipAccess ? '\n\n🌟 <b>VIP доступ активирован!</b> Вам доступны все VIP категории.' : '';
      const message = `🎉 <b>Подписка активирована!</b>\n\n📦 Тариф: <b>${tierName}</b>\nДействует до: ${expiresAt.toLocaleDateString('ru-RU')}${vipText}\n\nТеперь вам доступен весь контент приложения. Приятных путешествий! ✈️`;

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

    // If pending, check with provider
    if (payment.status === 'pending') {
      const provider = payment.payment_method;

      if (provider === 'yookassa' && YOOKASSA_SHOP_ID) {
        const yookassaPayment = await yookassaRequest('GET', `payments/${paymentId}`);
        if (yookassaPayment.status && yookassaPayment.status !== payment.status) {
          if (yookassaPayment.status === 'succeeded') {
            await processSuccessfulPayment(paymentId, req.user.id, 'yookassa', yookassaPayment);
          }
          await updatePaymentStatus(paymentId, yookassaPayment.status);
          payment.status = yookassaPayment.status;
        }
      }
    }

    // Check if subscription was created
    const subResult = await db.query(
      `SELECT * FROM subscriptions WHERE payment_id = $1`,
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
      `SELECT * FROM payments WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get history error:', error);
    res.status(500).json({ error: 'Failed to get payment history' });
  }
});

module.exports = router;
