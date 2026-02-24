const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');
const XLSX = require('xlsx');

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
             t.name as tier_name,
             t.code as tier_code,
             t.has_vip_access
      FROM users u
      LEFT JOIN (
        SELECT DISTINCT ON (user_id) *
        FROM subscriptions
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

    // New tier filter - supports 'active', 'expired', or tier id
    if (tier) {
      if (tier === 'active') {
        query += ` AND s.expires_at > NOW() AND s.status = 'active'`;
      } else if (tier === 'expired') {
        query += ` AND (s.expires_at IS NULL OR s.expires_at <= NOW() OR s.status != 'active')`;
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
    console.error('Get users error:', error);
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
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to get user' });
  }
});

// Grant/extend subscription manually
router.post('/users/:id/subscription', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { days, tier_id } = req.body;

    if (!days || days < 1) {
      return res.status(400).json({ error: 'Invalid days' });
    }

    // Check if user has active subscription
    const activeSubResult = await db.query(
      `SELECT * FROM subscriptions
       WHERE user_id = $1 AND status = 'active' AND expires_at > NOW()
       ORDER BY expires_at DESC LIMIT 1`,
      [id]
    );

    let startsAt, expiresAt;

    if (activeSubResult.rows.length > 0) {
      // Extend existing subscription
      startsAt = activeSubResult.rows[0].starts_at;
      expiresAt = new Date(activeSubResult.rows[0].expires_at);
      expiresAt.setDate(expiresAt.getDate() + parseInt(days));
    } else {
      // Create new subscription
      startsAt = new Date();
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + parseInt(days));
    }

    const result = await db.query(
      `INSERT INTO subscriptions (user_id, starts_at, expires_at, payment_id, amount, status, tier_id)
       VALUES ($1, $2, $3, $4, $5, 'active', $6)
       RETURNING *`,
      [id, startsAt, expiresAt, `manual_${Date.now()}`, 0, tier_id || null]
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Grant subscription error:', error);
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
    console.error('Revoke subscription error:', error);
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
    console.error('Set admin error:', error);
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
    console.error('Set moderator error:', error);
    res.status(500).json({ error: 'Failed to set moderator' });
  }
});

// Export users to Excel
router.get('/export/users', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        u.telegram_id as "Telegram ID",
        u.username as "Username",
        u.first_name as "Имя",
        u.last_name as "Фамилия",
        u.language_code as "Язык",
        CASE WHEN u.is_premium THEN 'Да' ELSE 'Нет' END as "Premium",
        CASE WHEN u.is_admin THEN 'Да' ELSE 'Нет' END as "Админ",
        CASE WHEN u.allows_write_to_pm THEN 'Да' ELSE 'Нет' END as "Разрешил ЛС",
        u.last_activity_at as "Последняя активность",
        s.starts_at as "Подписка с",
        s.expires_at as "Подписка до",
        s.status as "Статус подписки",
        s.amount as "Сумма оплаты",
        u.created_at as "Дата регистрации"
      FROM users u
      LEFT JOIN (
        SELECT DISTINCT ON (user_id) *
        FROM subscriptions
        ORDER BY user_id, expires_at DESC
      ) s ON u.id = s.user_id
      ORDER BY u.created_at DESC
    `);

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(result.rows);
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Users');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=users_${Date.now()}.xlsx`);
    res.send(buffer);
  } catch (error) {
    console.error('Export users error:', error);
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
    console.error('Export payments error:', error);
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
    console.error('Get content error:', error);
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
    console.error('Get admin places error:', error);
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
    console.error('Get admin place error:', error);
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
    console.error('Get user history error:', error);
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
    console.error('Send notification error:', error);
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
    console.error('Get notifications error:', error);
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
    console.error('Mark notification sent error:', error);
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
    console.error('Create category error:', error);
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
    console.error('Update category error:', error);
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
    console.error('Delete category error:', error);
    res.status(500).json({ error: 'Failed to delete category' });
  }
});

module.exports = router;
