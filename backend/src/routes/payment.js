const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware } = require('../middlewares/auth');
const crypto = require('crypto');

// Configuration (fallback values, tiers take priority)
const SUBSCRIPTION_PRICE = parseFloat(process.env.SUBSCRIPTION_PRICE || '2990');
const SUBSCRIPTION_MONTHS = parseInt(process.env.SUBSCRIPTION_MONTHS || '3');
const WEBAPP_URL = process.env.WEBAPP_URL;

// YooKassa configuration
const YOOKASSA_SHOP_ID = process.env.YOOKASSA_SHOP_ID;
const YOOKASSA_SECRET_KEY = process.env.YOOKASSA_SECRET_KEY;

// T-Kassa configuration
const TKASSA_TERMINAL_KEY = process.env.TKASSA_TERMINAL_KEY;
const TKASSA_PASSWORD = process.env.TKASSA_PASSWORD;

// Prodamus configuration
const PRODAMUS_SECRET_KEY = process.env.PRODAMUS_SECRET_KEY;
const PRODAMUS_FORM_URL = process.env.PRODAMUS_FORM_URL;

// Helper: Add months to date (handles calendar months correctly)
function addMonths(date, months) {
  const result = new Date(date);
  const day = result.getDate();
  result.setMonth(result.getMonth() + months);
  // Handle edge cases like Jan 31 + 1 month = Feb 28/29
  if (result.getDate() !== day) {
    result.setDate(0); // Go to last day of previous month
  }
  return result;
}

function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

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

  if (PRODAMUS_SECRET_KEY && PRODAMUS_FORM_URL) {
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

// Helper to build Prodamus payment form URL
const buildProdamusUrl = (orderId, tierName, tierPrice, userId, telegramId, tierId, userEmail) => {
  // Build URL with proper encoding for Prodamus/Payform
  const baseUrl = PRODAMUS_FORM_URL;

  const params = new URLSearchParams();
  params.append('order_id', orderId);
  params.append('products[0][name]', `Travel Book - ${tierName}`);
  params.append('products[0][price]', tierPrice.toString());
  params.append('products[0][quantity]', '1');
  params.append('customer_extra', `user_id:${userId};telegram_id:${telegramId};tier_id:${tierId || ''}`);
  params.append('urlSuccess', `${WEBAPP_URL}/payment/success`);
  params.append('urlReturn', `${WEBAPP_URL}/payment`);
  params.append('urlNotification', `${WEBAPP_URL}/api/payment/webhook/prodamus`);
  params.append('do', 'pay');
  if (userEmail) params.append('customer_email', userEmail);

  return `${baseUrl}?${params.toString()}`;
};

// Helper to verify Prodamus webhook signature (HMAC SHA256)
const verifyProdamusSignature = (data, signature) => {
  if (!PRODAMUS_SECRET_KEY || !signature) return false;

  try {
    // Prodamus uses HMAC SHA256 with sorted JSON
    const sortData = (obj) => {
      if (Array.isArray(obj)) {
        return obj.map(sortData);
      } else if (obj !== null && typeof obj === 'object') {
        return Object.keys(obj).sort().reduce((result, key) => {
          result[key] = sortData(obj[key]);
          return result;
        }, {});
      }
      return obj;
    };

    const sortedData = sortData(data);
    const jsonString = JSON.stringify(sortedData);

    const expectedSign = crypto.createHmac('sha256', PRODAMUS_SECRET_KEY)
      .update(jsonString)
      .digest('hex');

    return expectedSign === signature;
  } catch (error) {
    console.error('Signature verification error:', error);
    return false;
  }
};

// Get subscription tiers
router.get('/tiers', async (req, res) => {
  try {
    const telegramId = req.query.telegram_id;
    
    let tierCode = 'tier_regular'; // по умолчанию обычная цена (3990)
    
    if (telegramId) {
      // Проверяем время регистрации пользователя
      const userResult = await db.query(
        'SELECT created_at FROM users WHERE telegram_id = $1',
        [telegramId]
      );
      
      if (userResult.rows.length > 0) {
        const createdAt = new Date(userResult.rows[0].created_at);
        const hoursSinceRegistration = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60);
        
        if (hoursSinceRegistration < 24) {
          tierCode = 'tier_discount'; // скидка первые 24 часа (2990)
        }
      }
    }
    
    const result = await db.query(
      `SELECT id, name, code, price, months, has_vip_access, description, features, position
       FROM subscription_tiers
       WHERE is_active = TRUE AND code = $1
       ORDER BY position ASC`,
      [tierCode]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get tiers error:', error);
    // If table doesn't exist yet, return default tier
    res.json([
      { id: 2, name: '3 месяца', code: 'tier_regular', price: 3990, months: 3, has_vip_access: true },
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
        `SELECT id, name, code, price, months, has_vip_access, features
         FROM subscription_tiers WHERE is_active = TRUE ORDER BY position ASC`
      );
      tiers = tiersResult.rows;
    } catch (e) {
      // Fallback if table doesn't exist
      tiers = [
        { id: 1, name: '3 месяца (скидка)', code: 'tier_discount', price: 2990, months: 3, has_vip_access: true },
        { id: 2, name: '3 месяца', code: 'tier_regular', price: 3990, months: 3, has_vip_access: true },
      ];
    }

    res.json({
      price: SUBSCRIPTION_PRICE,
      months: SUBSCRIPTION_MONTHS,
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
    const { provider = 'prodamus', tier_id: tierId } = req.body;
    console.log('Create payment:', { provider, tierId, body: req.body });
    const user = req.user;

    // Get tier info
    let tierPrice = SUBSCRIPTION_PRICE;
    let tierMonths = SUBSCRIPTION_MONTHS;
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

          // Validate discount tier eligibility
          if (tier.code === 'tier_discount') {
            const userCreatedAt = new Date(user.created_at);
            const hoursSinceRegistration = (Date.now() - userCreatedAt.getTime()) / (1000 * 60 * 60);
            if (hoursSinceRegistration >= 24) {
              // Discount expired — switch to regular tier
              console.log(`Discount expired for user ${user.id}, switching to regular tier`);
              const regularResult = await db.query(
                "SELECT * FROM subscription_tiers WHERE code = 'tier_regular' AND is_active = TRUE LIMIT 1"
              );
              if (regularResult.rows.length > 0) {
                const regularTier = regularResult.rows[0];
                tierPrice = parseFloat(regularTier.price);
                tierMonths = regularTier.months || 3;
                tierName = regularTier.name;
                actualTierId = regularTier.id;
              } else {
                tierPrice = parseFloat(tier.price);
                tierMonths = tier.months || 3;
                tierName = tier.name;
              }
            } else {
              tierPrice = parseFloat(tier.price);
              tierMonths = tier.months || 3;
              tierName = tier.name;
            }
          } else {
            tierPrice = parseFloat(tier.price);
            tierMonths = tier.months || 3;
            tierName = tier.name;
          }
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
        description: `Travel Book - ${tierName}`,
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
        Description: `Travel Book - ${tierName}`,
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
      if (!PRODAMUS_SECRET_KEY || !PRODAMUS_FORM_URL) {
        return res.status(500).json({ error: 'Prodamus не настроен' });
      }

      const orderId = `TB_${user.id}_${Date.now()}`;
      paymentId = orderId;
      confirmationUrl = buildProdamusUrl(orderId, tierName, tierPrice, user.id, user.telegram_id, actualTierId, user.email);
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
        months: tierMonths,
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
      // Verify payment by fetching from YooKassa API
      if (YOOKASSA_SHOP_ID && YOOKASSA_SECRET_KEY) {
        const verified = await yookassaRequest('GET', `payments/${payment.id}`);
        if (verified.status !== 'succeeded') {
          console.error('YooKassa webhook: payment verification failed', verified.status);
          return res.json({ success: true }); // Accept webhook but don't process
        }
      }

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
    const signature = req.headers['sign'] || req.headers['Sign'];
    const data = req.body;

    console.log('Prodamus webhook received:', {
      order_num: data.order_num,
      payment_status: data.payment_status,
      sum: data.sum
    });

    // Verify signature
    if (PRODAMUS_SECRET_KEY) {
      if (!signature) {
        console.error('Prodamus webhook: missing signature');
        return res.status(400).json({ error: 'Missing signature' });
      }
      const isValid = verifyProdamusSignature(data, signature);
      if (!isValid) {
        console.error('Prodamus webhook: invalid signature');
        return res.status(400).json({ error: 'Invalid signature' });
      }
    }

    // Parse customer_extra to get user_id and tier_id
    // Format: "user_id:123;telegram_id:456;tier_id:1"
    let userId = null;
    let tierId = null;
    if (data.customer_extra) {
      const parts = data.customer_extra.split(';');
      for (const part of parts) {
        const [key, value] = part.split(':');
        if (key === 'user_id') userId = value;
        if (key === 'tier_id' && value) tierId = value;
      }
    }

    const orderId = data.order_num || data.order_id;
    const paymentStatus = data.payment_status;

    if (paymentStatus === 'success' && userId) {
      await processSuccessfulPayment(
        orderId,
        userId,
        'prodamus',
        data,
        tierId
      );
      console.log(`✅ Prodamus payment successful: order=${orderId}, user=${userId}`);
    } else if (paymentStatus === 'failed' || paymentStatus === 'canceled') {
      await updatePaymentStatus(orderId, 'canceled');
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
    // Check if this payment was already processed
    const existingPayment = await db.query(
      "SELECT status FROM payments WHERE payment_id = $1 AND status = 'succeeded'",
      [paymentId]
    );
    if (existingPayment.rows.length > 0) {
      console.log(`Payment ${paymentId} already processed, skipping`);
      return;
    }

    // Get tier info
    let tierMonths = SUBSCRIPTION_MONTHS;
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
          tierMonths = tier.months || 3;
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
      // Extend existing subscription using days
      startsAt = activeSubResult.rows[0].starts_at;
      expiresAt = addMonths(new Date(activeSubResult.rows[0].expires_at), tierMonths);
    } else {
      // Create new subscription using days
      startsAt = new Date();
      expiresAt = addMonths(new Date(), tierMonths);
    }

    await db.query(
      `INSERT INTO subscriptions (user_id, tier_id, starts_at, expires_at, payment_id, amount, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'active')`,
      [userId, tierId, startsAt, expiresAt, paymentId, tierPrice]
    );

    console.log(`Subscription created for user ${userId} via ${provider} (tier: ${tierName}, ${tierMonths} months)`);

    // Get user's telegram_id for notification
    const userResult = await db.query('SELECT telegram_id FROM users WHERE id = $1', [userId]);
    if (userResult.rows[0]?.telegram_id) {
      const message = `🎉 <b>Подписка активирована!</b>\n\nСпасибо за покупку! Ваша подписка "<b>${tierName}</b>" активна до ${expiresAt.toLocaleDateString('ru-RU')}.\n\nТеперь вам доступен весь контент приложения. Приятных путешествий! ✈️`;

      await db.query(
        `INSERT INTO notifications (message, user_ids, status, is_active) VALUES ($1, $2, 'pending', true)`,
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
            // Only process if not already succeeded
            if (payment.status !== 'succeeded') {
              await processSuccessfulPayment(
                paymentId,
                req.user.id,
                'yookassa',
                yookassaPayment,
                yookassaPayment.metadata?.tier_id
              );
            }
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
