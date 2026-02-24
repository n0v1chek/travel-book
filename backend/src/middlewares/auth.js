const logger = require('../config/logger');
const crypto = require('crypto');
const db = require('../config/database');

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_IDS = (process.env.ADMIN_IDS || '').split(',').map(id => id.trim());

// Generate auth token for user (used by bot)
const generateAuthToken = (userId, expiresIn = 86400) => {
  const expires = Math.floor(Date.now() / 1000) + expiresIn;
  const data = `${userId}:${expires}`;
  const signature = crypto
    .createHmac('sha256', BOT_TOKEN)
    .update(data)
    .digest('hex')
    .substring(0, 16);
  return Buffer.from(`${data}:${signature}`).toString('base64url');
};

// Verify auth token
const verifyAuthToken = (token) => {
  try {
    const decoded = Buffer.from(token, 'base64url').toString();
    const [userId, expires, signature] = decoded.split(':');
    
    // Check expiration
    if (parseInt(expires) < Math.floor(Date.now() / 1000)) {
      logger.info('[AUTH] Token expired');
      return null;
    }
    
    // Verify signature
    const expectedSig = crypto
      .createHmac('sha256', BOT_TOKEN)
      .update(`${userId}:${expires}`)
      .digest('hex')
      .substring(0, 16);
    
    if (signature !== expectedSig) {
      logger.info('[AUTH] Invalid token signature');
      return null;
    }
    
    return { id: parseInt(userId) };
  } catch (e) {
    logger.info('[AUTH] Token parse error:', e.message);
    return null;
  }
};

// Validate Telegram WebApp data
const validateTelegramData = (initData) => {
  if (!initData) return null;

  try {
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
  } catch (e) {
    logger.info('[AUTH] initData parse error:', e.message);
    return null;
  }
};

// Auth middleware
const authMiddleware = async (req, res, next) => {
  try {
    const initData = req.headers['x-telegram-init-data'] || req.query.initData;
    const authToken = req.headers['x-auth-token'] || req.query.auth;

    let telegramUser = null;

    // Try initData first (standard Telegram WebApp auth)
    if (initData && initData.length > 0) {
      telegramUser = validateTelegramData(initData);
      if (telegramUser) {
        logger.info('[AUTH] Authenticated via initData:', telegramUser.id);
      }
    }

    // Fallback to auth token
    if (!telegramUser && authToken) {
      const tokenUser = verifyAuthToken(authToken);
      if (tokenUser) {
        telegramUser = tokenUser;
        logger.info('[AUTH] Authenticated via token:', tokenUser.id);
      }
    }

    if (!telegramUser) {
      return res.status(401).json({ error: 'No authentication data' });
    }

    // Get user from database
    let result = await db.query(
      'SELECT * FROM users WHERE telegram_id = $1',
      [telegramUser.id]
    );

    if (result.rows.length === 0) {
      // User not found - for token auth, user must exist
      if (!initData) {
        return res.status(401).json({ error: 'User not found' });
      }
      
      // Create new user (only for initData auth with full user info)
      const isAdmin = ADMIN_IDS.includes(String(telegramUser.id));
      result = await db.query(
        `INSERT INTO users (telegram_id, username, first_name, last_name, language_code, is_premium, allows_write_to_pm, photo_url, is_admin, is_moderator, last_activity_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, FALSE, NOW())
         RETURNING *`,
        [
          telegramUser.id,
          telegramUser.username || null,
          telegramUser.first_name || null,
          telegramUser.last_name || null,
          telegramUser.language_code || null,
          telegramUser.is_premium || false,
          telegramUser.allows_write_to_pm !== false,
          telegramUser.photo_url || null,
          isAdmin
        ]
      );
    } else if (initData && telegramUser.username) {
      // Update user info if we have fresh data from initData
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

    const user = result.rows[0];

    // Check subscription
    let subResult;
    try {
      subResult = await db.query(
        `SELECT s.*, t.code as tier_code, t.name as tier_name, t.has_vip_access
         FROM subscriptions s
         LEFT JOIN subscription_tiers t ON s.tier_id = t.id
         WHERE s.user_id = $1 AND s.status = 'active' AND s.expires_at > NOW()
         ORDER BY s.expires_at DESC LIMIT 1`,
        [user.id]
      );
    } catch (e) {
      subResult = await db.query(
        `SELECT * FROM subscriptions
         WHERE user_id = $1 AND status = 'active' AND expires_at > NOW()
         ORDER BY expires_at DESC LIMIT 1`,
        [user.id]
      );
    }

    const subscription = subResult.rows[0] || null;
    const hasActiveSubscription = subResult.rows.length > 0;
    let hasVipAccess = subscription?.has_vip_access || false;

    if (user.is_admin) hasVipAccess = true;

    req.user = {
      ...user,
      hasActiveSubscription,
      subscription,
      hasVipAccess,
      tierCode: subscription?.tier_code || null,
      tierName: subscription?.tier_name || null,
    };

    next();
  } catch (error) {
    logger.error('Auth error:', error);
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

// Moderator middleware
const moderatorMiddleware = (req, res, next) => {
  if (!req.user || (!req.user.is_admin && !req.user.is_moderator)) {
    return res.status(403).json({ error: 'Moderator access required' });
  }
  next();
};

// Subscription middleware
const subscriptionMiddleware = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (req.user.is_admin || req.user.is_moderator) {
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
  moderatorMiddleware,
  subscriptionMiddleware,
  validateTelegramData,
  generateAuthToken,
  verifyAuthToken,
};
