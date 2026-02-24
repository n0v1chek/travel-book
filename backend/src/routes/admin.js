const logger = require('../config/logger');
const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');
const XLSX = require('xlsx');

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

// Get all users (paginated)
router.get('/users', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { page = 1, limit = 50, search, hasSubscription, tierId, tier } = req.query;
    const offset = (page - 1) * limit;

    let query = `
      SELECT u.*,
             s.expires_at as subscription_expires,
             s.status as subscription_status,
             s.tier_id,
             s.amount as subscription_amount,
             t.name as tier_name,
             t.code as tier_code,
             t.has_vip_access
      FROM users u
      LEFT JOIN (
        SELECT DISTINCT ON (user_id) *
        FROM subscriptions
        WHERE status = 'active'
        ORDER BY user_id, expires_at DESC
      ) s ON u.id = s.user_id
      LEFT JOIN subscription_tiers t ON s.tier_id = t.id
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    if (search) {
      query += ` AND (u.username ILIKE $${paramIndex} OR u.first_name ILIKE $${paramIndex} OR u.last_name ILIKE $${paramIndex} OR u.telegram_id::text LIKE $${paramIndex})`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    if (hasSubscription === 'true') {
      query += ` AND s.expires_at > NOW() AND s.status = 'active'`;
    } else if (hasSubscription === 'false') {
      query += ` AND (s.expires_at IS NULL OR s.expires_at <= NOW() OR s.status != 'active')`;
    }

    // New tier filter - supports 'active', 'expired', 'discount', 'full', 'granted', or tier id
    if (tier) {
      if (tier === 'active') {
        query += ` AND s.expires_at > NOW() AND s.status = 'active'`;
      } else if (tier === 'expired') {
        query += ` AND (s.expires_at IS NULL OR s.expires_at <= NOW() OR s.status != 'active')`;
      } else if (tier === 'discount') {
        // Скидка - amount <= 3990 и > 0
        query += ` AND s.expires_at > NOW() AND s.status = 'active' AND s.amount > 0 AND s.amount <= 3990`;
      } else if (tier === 'full') {
        // Полная цена - amount > 3990
        query += ` AND s.expires_at > NOW() AND s.status = 'active' AND s.amount > 3990`;
      } else if (tier === 'granted') {
        // Выдано админом - amount = 0 или NULL
        query += ` AND s.expires_at > NOW() AND s.status = 'active' AND (s.amount = 0 OR s.amount IS NULL)`;
      } else if (!isNaN(parseInt(tier))) {
        query += ` AND s.tier_id = $${paramIndex} AND s.expires_at > NOW() AND s.status = 'active'`;
        params.push(parseInt(tier));
        paramIndex++;
      }
    }

    // Legacy filter by tier id
    if (tierId && !tier) {
      query += ` AND s.tier_id = $${paramIndex}`;
      params.push(parseInt(tierId));
      paramIndex++;
    }

    // Get total count
    const countResult = await db.query(
      `SELECT COUNT(*) FROM (${query}) as subquery`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    // Get paginated results
    query += ` ORDER BY u.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await db.query(query, params);

    res.json({
      users: result.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    logger.error('Get users error:', error);
    res.status(500).json({ error: 'Failed to get users' });
  }
});

// Get single user details
router.get('/users/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const userResult = await db.query(
      `SELECT * FROM users WHERE id = $1`,
      [id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const subscriptionsResult = await db.query(
      `SELECT * FROM subscriptions WHERE user_id = $1 ORDER BY created_at DESC`,
      [id]
    );

    const paymentsResult = await db.query(
      `SELECT * FROM payments WHERE user_id = $1 ORDER BY created_at DESC`,
      [id]
    );

    res.json({
      user: userResult.rows[0],
      subscriptions: subscriptionsResult.rows,
      payments: paymentsResult.rows,
    });
  } catch (error) {
    logger.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to get user' });
  }
});

// Grant/extend subscription manually
router.post('/users/:id/subscription', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    logger.info('Grant subscription body:', req.body);
    const { tier_id } = req.body;

    if (!tier_id) {
      return res.status(400).json({ error: 'Tier ID is required' });
    }

    // Get tier info to get months
    const tierResult = await db.query(
      'SELECT * FROM subscription_tiers WHERE id = $1',
      [tier_id]
    );

    if (tierResult.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid tier' });
    }

    const tier = tierResult.rows[0];
    const tierMonths = tier.months || 12;

    // Cancel all existing active subscriptions for this user
    await db.query(
      `UPDATE subscriptions SET status = 'cancelled' WHERE user_id = $1 AND status = 'active'`,
      [id]
    );

    // Create new subscription from current date
    let startsAt = new Date();
    let expiresAt = addMonths(new Date(), tierMonths);

    const result = await db.query(
      `INSERT INTO subscriptions (user_id, starts_at, expires_at, payment_id, amount, status, tier_id)
       VALUES ($1, $2, $3, $4, $5, 'active', $6)
       RETURNING *`,
      [id, startsAt, expiresAt, `manual_${Date.now()}`, 0, tier_id]
    );

    res.json(result.rows[0]);
  } catch (error) {
    logger.error('Grant subscription error:', error);
    res.status(500).json({ error: 'Failed to grant subscription' });
  }
});

// Revoke subscription
router.delete('/users/:id/subscription', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    await db.query(
      `UPDATE subscriptions SET status = 'revoked' WHERE user_id = $1 AND status = 'active'`,
      [id]
    );

    res.json({ success: true });
  } catch (error) {
    logger.error('Revoke subscription error:', error);
    res.status(500).json({ error: 'Failed to revoke subscription' });
  }
});

// Set/remove admin
router.post('/users/:id/admin', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { isAdmin } = req.body;

    const result = await db.query(
      `UPDATE users SET is_admin = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [isAdmin, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    logger.error('Set admin error:', error);
    res.status(500).json({ error: 'Failed to set admin' });
  }
});

// Set/remove moderator
router.post('/users/:id/moderator', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { isModerator } = req.body;

    const result = await db.query(
      `UPDATE users SET is_moderator = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [isModerator, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    logger.error('Set moderator error:', error);
    res.status(500).json({ error: 'Failed to set moderator' });
  }
});

// Export users to Excel
router.get('/export/users', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        u.id as "ID",
        u.telegram_id as "Telegram ID",
        u.username as "Username",
        u.first_name as "Имя",
        u.last_name as "Фамилия",
        u.language_code as "Язык",
        CASE WHEN u.is_premium THEN 'Да' ELSE 'Нет' END as "TG Premium",
        CASE WHEN u.is_admin THEN 'Да' ELSE 'Нет' END as "Админ",
        CASE WHEN u.is_moderator THEN 'Да' ELSE 'Нет' END as "Модератор",
        COALESCE(fav.favorites_count, 0) as "Избранных мест",
        COALESCE(pay.payments_count, 0) as "Кол-во платежей",
        COALESCE(pay.total_paid, 0) as "Всего оплачено ₽",
        t.name as "Тариф",
        CASE WHEN t.has_vip_access THEN 'Да' ELSE 'Нет' END as "VIP доступ",
        s.starts_at as "Подписка с",
        s.expires_at as "Подписка до",
        CASE 
          WHEN s.status = 'active' AND s.expires_at > NOW() THEN 'Активна'
          WHEN s.status = 'active' AND s.expires_at <= NOW() THEN 'Истекла'
          ELSE 'Нет'
        END as "Статус подписки",
        CASE 
          WHEN s.expires_at > NOW() THEN 
            EXTRACT(DAY FROM (s.expires_at - NOW()))::int
          ELSE NULL
        END as "Дней до конца",
        u.last_activity_at as "Последняя активность",
        u.created_at as "Дата регистрации",
        EXTRACT(DAY FROM (NOW() - u.created_at))::int as "Дней с регистрации"
      FROM users u
      LEFT JOIN (
        SELECT DISTINCT ON (user_id) user_id, starts_at, expires_at, status, tier_id
        FROM subscriptions
        ORDER BY user_id, expires_at DESC
      ) s ON u.id = s.user_id
      LEFT JOIN subscription_tiers t ON s.tier_id = t.id
      LEFT JOIN (
        SELECT user_id, COUNT(*) as favorites_count
        FROM favorites
        GROUP BY user_id
      ) fav ON u.id = fav.user_id
      LEFT JOIN (
        SELECT user_id, COUNT(*) as payments_count, SUM(amount) as total_paid
        FROM payments
        WHERE status = 'succeeded'
        GROUP BY user_id
      ) pay ON u.id = pay.user_id
      ORDER BY u.created_at DESC
    `);

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(result.rows);
    
    // Auto-width columns
    const colWidths = [];
    result.rows.forEach(row => {
      Object.keys(row).forEach((key, i) => {
        const value = row[key] ? String(row[key]) : '';
        const len = Math.max(key.length, value.length);
        colWidths[i] = Math.max(colWidths[i] || 10, Math.min(len + 2, 30));
      });
    });
    worksheet['!cols'] = colWidths.map(w => ({ wch: w }));
    
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Пользователи');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=users_' + Date.now() + '.xlsx');
    res.send(buffer);
  } catch (error) {
    logger.error('Export users error:', error);
    res.status(500).json({ error: 'Failed to export users' });
  }
});

// Export payments to Excel
router.get('/export/payments', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        p.payment_id as "ID платежа",
        u.telegram_id as "Telegram ID",
        u.username as "Username",
        u.first_name as "Имя",
        p.amount as "Сумма",
        p.currency as "Валюта",
        p.status as "Статус",
        p.payment_method as "Метод оплаты",
        p.created_at as "Дата"
      FROM payments p
      LEFT JOIN users u ON p.user_id = u.id
      ORDER BY p.created_at DESC
    `);

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(result.rows);
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Payments');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=payments_${Date.now()}.xlsx`);
    res.send(buffer);
  } catch (error) {
    logger.error('Export payments error:', error);
    res.status(500).json({ error: 'Failed to export payments' });
  }
});

// Get all content for admin (countries, cities, places)
router.get('/content', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const countriesResult = await db.query(
      `SELECT * FROM countries ORDER BY position ASC, name ASC`
    );

    const citiesResult = await db.query(
      `SELECT c.*, co.name as country_name, co.flag as country_flag
       FROM cities c
       JOIN countries co ON c.country_id = co.id
       ORDER BY c.position ASC, c.name ASC`
    );

    const categoriesResult = await db.query(
      `SELECT id, name, icon, color, position, is_active, is_vip FROM categories ORDER BY position ASC`
    );

    const placesResult = await db.query(
      `SELECT p.*, c.name as city_name, cat.name as category_name, cat.icon as category_icon
       FROM places p
       LEFT JOIN cities c ON p.city_id = c.id
       LEFT JOIN categories cat ON p.category_id = cat.id
       ORDER BY p.position ASC, p.name ASC`
    );

    res.json({
      countries: countriesResult.rows,
      cities: citiesResult.rows,
      categories: categoriesResult.rows,
      places: placesResult.rows,
    });
  } catch (error) {
    logger.error('Get content error:', error);
    res.status(500).json({ error: 'Failed to get content' });
  }
});

// Get places for a specific city (admin)
router.get('/places/:cityId', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { cityId } = req.params;

    const result = await db.query(
      `SELECT p.*, cat.name as category_name, cat.icon as category_icon
       FROM places p
       LEFT JOIN categories cat ON p.category_id = cat.id
       WHERE p.city_id = $1
       ORDER BY p.position ASC, p.name ASC`,
      [cityId]
    );

    res.json(result.rows);
  } catch (error) {
    logger.error('Get admin places error:', error);
    res.status(500).json({ error: 'Failed to get places' });
  }
});

// Get single place with all details (admin)
router.get('/place/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const placeResult = await db.query(
      `SELECT p.*, c.name as city_name, cat.name as category_name
       FROM places p
       LEFT JOIN cities c ON p.city_id = c.id
       LEFT JOIN categories cat ON p.category_id = cat.id
       WHERE p.id = $1`,
      [id]
    );

    if (placeResult.rows.length === 0) {
      return res.status(404).json({ error: 'Place not found' });
    }

    const mediaResult = await db.query(
      `SELECT * FROM place_media WHERE place_id = $1 ORDER BY position ASC`,
      [id]
    );

    const linksResult = await db.query(
      `SELECT * FROM place_links WHERE place_id = $1 ORDER BY position ASC`,
      [id]
    );

    res.json({
      ...placeResult.rows[0],
      media: mediaResult.rows,
      links: linksResult.rows,
    });
  } catch (error) {
    logger.error('Get admin place error:', error);
    res.status(500).json({ error: 'Failed to get place' });
  }
});

// Get user full history
router.get('/users/:id/history', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    // Get user
    const userResult = await db.query(`SELECT * FROM users WHERE id = $1`, [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get subscriptions history
    const subscriptions = await db.query(
      `SELECT * FROM subscriptions WHERE user_id = $1 ORDER BY created_at DESC`,
      [id]
    );

    // Get payments history
    const payments = await db.query(
      `SELECT * FROM payments WHERE user_id = $1 ORDER BY created_at DESC`,
      [id]
    );

    // Get favorites
    const favorites = await db.query(
      `SELECT f.*, p.name as place_name, c.name as city_name, co.name as country_name
       FROM favorites f
       JOIN places p ON f.place_id = p.id
       JOIN cities c ON p.city_id = c.id
       JOIN countries co ON c.country_id = co.id
       WHERE f.user_id = $1
       ORDER BY f.created_at DESC`,
      [id]
    );

    res.json({
      user: userResult.rows[0],
      subscriptions: subscriptions.rows,
      payments: payments.rows,
      favorites: favorites.rows,
    });
  } catch (error) {
    logger.error('Get user history error:', error);
    res.status(500).json({ error: 'Failed to get user history' });
  }
});

// Send notification to all users
router.post('/notify', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { message, onlySubscribed } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    let query = `SELECT telegram_id FROM users`;
    if (onlySubscribed) {
      query = `
        SELECT DISTINCT u.telegram_id
        FROM users u
        JOIN subscriptions s ON u.id = s.user_id
        WHERE s.status = 'active' AND s.expires_at > NOW()
      `;
    }

    const result = await db.query(query);
    const userIds = result.rows.map(r => r.telegram_id);

    // Store notification request for bot to process
    await db.query(
      `INSERT INTO notifications (message, user_ids, status) VALUES ($1, $2, 'pending')`,
      [message, JSON.stringify(userIds)]
    );

    res.json({
      success: true,
      message: `Notification queued for ${userIds.length} users`
    });
  } catch (error) {
    logger.error('Send notification error:', error);
    res.status(500).json({ error: 'Failed to send notification' });
  }
});

// Get pending notifications (for bot to poll)
router.get('/notifications/pending', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT * FROM notifications WHERE status = 'pending' ORDER BY created_at ASC LIMIT 10`
    );
    res.json(result.rows);
  } catch (error) {
    logger.error('Get notifications error:', error);
    res.status(500).json({ error: 'Failed to get notifications' });
  }
});

// Mark notification as sent
router.post('/notifications/:id/sent', async (req, res) => {
  try {
    const { id } = req.params;
    const { sentCount, failedCount } = req.body;

    await db.query(
      `UPDATE notifications SET status = 'sent', sent_count = $1, failed_count = $2, sent_at = NOW() WHERE id = $3`,
      [sentCount || 0, failedCount || 0, id]
    );

    res.json({ success: true });
  } catch (error) {
    logger.error('Mark notification sent error:', error);
    res.status(500).json({ error: 'Failed to mark notification' });
  }
});

// Create category
router.post('/categories', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { name, icon, color, position } = req.body;

    const result = await db.query(
      `INSERT INTO categories (name, icon, color, position) VALUES ($1, $2, $3, $4) RETURNING *`,
      [name, icon || '📍', color || '#3B82F6', position || 0]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    logger.error('Create category error:', error);
    res.status(500).json({ error: 'Failed to create category' });
  }
});

// Update category
router.put('/categories/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, icon, color, position, is_active, is_vip } = req.body;

    const result = await db.query(
      `UPDATE categories
       SET name = COALESCE($1, name),
           icon = COALESCE($2, icon),
           color = COALESCE($3, color),
           position = COALESCE($4, position),
           is_active = COALESCE($5, is_active),
           is_vip = COALESCE($6, is_vip)
       WHERE id = $7 RETURNING *`,
      [name, icon, color, position, is_active, is_vip, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Category not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    logger.error('Update category error:', error);
    res.status(500).json({ error: 'Failed to update category' });
  }
});

// Delete category
router.delete('/categories/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    await db.query('DELETE FROM categories WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (error) {
    logger.error('Delete category error:', error);
    res.status(500).json({ error: 'Failed to delete category' });
  }
});

module.exports = router;
