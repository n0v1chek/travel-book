const crypto = require('crypto');
const db = require('../config/database');

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_IDS = (process.env.ADMIN_IDS || '').split(',').map(id => id.trim());

// Validate Telegram WebApp data
const validateTelegramData = (initData) => {
  if (!initData) return null;

  const urlParams = new URLSearchParams(initData);
  const hash = urlParams.get('hash');
  urlParams.delete('hash');

  const dataCheckString = Array.from(urlParams.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(BOT_TOKEN)
    .digest();

  const calculatedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (calculatedHash !== hash) return null;

  const user = urlParams.get('user');
  return user ? JSON.parse(user) : null;
};

// Auth middleware
const authMiddleware = async (req, res, next) => {
  try {
    const initData = req.headers['x-telegram-init-data'];

    if (!initData) {
      return res.status(401).json({ error: 'No authentication data' });
    }

    const telegramUser = validateTelegramData(initData);

    if (!telegramUser) {
      return res.status(401).json({ error: 'Invalid authentication data' });
    }

    // Get or create user
    let result = await db.query(
      'SELECT * FROM users WHERE telegram_id = $1',
      [telegramUser.id]
    );

    let user;
    if (result.rows.length === 0) {
      // Create new user
      const isAdmin = ADMIN_IDS.includes(String(telegramUser.id));
      result = await db.query(
        `INSERT INTO users (telegram_id, username, first_name, last_name, language_code, is_premium, allows_write_to_pm, photo_url, is_admin, last_activity_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
         RETURNING *`,
        [
          telegramUser.id,
          telegramUser.username,
          telegramUser.first_name,
          telegramUser.last_name,
          telegramUser.language_code,
          telegramUser.is_premium || false,
          telegramUser.allows_write_to_pm !== false,
          telegramUser.photo_url,
          isAdmin
        ]
      );
      user = result.rows[0];
    } else {
      user = result.rows[0];
      // Update user info if changed
      await db.query(
        `UPDATE users SET
          username = $1,
          first_name = $2,
          last_name = $3,
          language_code = $4,
          is_premium = $5,
          allows_write_to_pm = $6,
          photo_url = $7,
          last_activity_at = NOW(),
          updated_at = NOW()
         WHERE telegram_id = $8`,
        [
          telegramUser.username,
          telegramUser.first_name,
          telegramUser.last_name,
          telegramUser.language_code,
          telegramUser.is_premium || false,
          telegramUser.allows_write_to_pm !== false,
          telegramUser.photo_url,
          telegramUser.id
        ]
      );
    }

    // Check subscription with tier info
    const subResult = await db.query(
      `SELECT s.*, t.name as tier_name, t.code as tier_code, t.has_vip_access
       FROM subscriptions s
       LEFT JOIN subscription_tiers t ON s.tier_id = t.id
       WHERE s.user_id = $1 AND s.status = 'active' AND s.expires_at > NOW()
       ORDER BY s.expires_at DESC LIMIT 1`,
      [user.id]
    );

    const subscription = subResult.rows[0] || null;

    req.user = {
      ...user,
      hasActiveSubscription: subResult.rows.length > 0,
      subscription: subscription,
      hasVipAccess: subscription?.has_vip_access || false,
      tierCode: subscription?.tier_code || null,
      tierName: subscription?.tier_name || null,
    };

    next();
  } catch (error) {
    console.error('Auth error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
};

// Admin middleware
const adminMiddleware = (req, res, next) => {
  if (!req.user || !req.user.is_admin) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};

// Subscription middleware
const subscriptionMiddleware = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  // Admins have access to everything
  if (req.user.is_admin) {
    return next();
  }

  if (!req.user.hasActiveSubscription) {
    return res.status(403).json({ error: 'Active subscription required' });
  }

  next();
};

module.exports = {
  authMiddleware,
  adminMiddleware,
  subscriptionMiddleware,
  validateTelegramData,
};
