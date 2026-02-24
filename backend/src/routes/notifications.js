const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');
const axios = require('axios');

const BOT_TOKEN = process.env.BOT_TOKEN;

// Get user's notifications (in-app)
router.get('/', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const hasSubscription = req.user.hasActiveSubscription;

    // Get active notifications for user's audience
    const result = await db.query(`
      SELECT
        n.id,
        n.title,
        n.message,
        n.type,
        n.link,
        n.icon,
        n.created_at,
        COALESCE(un.is_read, false) as is_read,
        un.read_at
      FROM notifications n
      LEFT JOIN user_notifications un ON n.id = un.notification_id AND un.user_id = $1
      WHERE n.is_active = true
        AND (n.expires_at IS NULL OR n.expires_at > NOW())
        AND (
          n.target_audience = 'all'
          OR (n.target_audience = 'subscribed' AND $2 = true)
          OR (n.target_audience = 'unsubscribed' AND $2 = false)
        )
      ORDER BY n.created_at DESC
      LIMIT 50
    `, [userId, hasSubscription]);

    res.json(result.rows);
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ error: 'Failed to get notifications' });
  }
});

// Get unread count
router.get('/unread-count', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const hasSubscription = req.user.hasActiveSubscription;

    const result = await db.query(`
      SELECT COUNT(*) as count
      FROM notifications n
      LEFT JOIN user_notifications un ON n.id = un.notification_id AND un.user_id = $1
      WHERE n.is_active = true
        AND (n.expires_at IS NULL OR n.expires_at > NOW())
        AND (un.is_read IS NULL OR un.is_read = false)
        AND (
          n.target_audience = 'all'
          OR (n.target_audience = 'subscribed' AND $2 = true)
          OR (n.target_audience = 'unsubscribed' AND $2 = false)
        )
    `, [userId, hasSubscription]);

    res.json({ count: parseInt(result.rows[0].count) });
  } catch (error) {
    console.error('Get unread count error:', error);
    res.status(500).json({ error: 'Failed to get unread count' });
  }
});

// Mark notification as read
router.post('/:id/read', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const notificationId = req.params.id;

    await db.query(`
      INSERT INTO user_notifications (user_id, notification_id, is_read, read_at)
      VALUES ($1, $2, true, NOW())
      ON CONFLICT (user_id, notification_id)
      DO UPDATE SET is_read = true, read_at = NOW()
    `, [userId, notificationId]);

    res.json({ success: true });
  } catch (error) {
    console.error('Mark as read error:', error);
    res.status(500).json({ error: 'Failed to mark as read' });
  }
});

// Mark all as read
router.post('/read-all', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const hasSubscription = req.user.hasActiveSubscription;

    // Get all unread notification IDs for this user
    const unreadResult = await db.query(`
      SELECT n.id
      FROM notifications n
      LEFT JOIN user_notifications un ON n.id = un.notification_id AND un.user_id = $1
      WHERE n.is_active = true
        AND (n.expires_at IS NULL OR n.expires_at > NOW())
        AND (un.is_read IS NULL OR un.is_read = false)
        AND (
          n.target_audience = 'all'
          OR (n.target_audience = 'subscribed' AND $2 = true)
          OR (n.target_audience = 'unsubscribed' AND $2 = false)
        )
    `, [userId, hasSubscription]);

    // Mark each as read
    for (const row of unreadResult.rows) {
      await db.query(`
        INSERT INTO user_notifications (user_id, notification_id, is_read, read_at)
        VALUES ($1, $2, true, NOW())
        ON CONFLICT (user_id, notification_id)
        DO UPDATE SET is_read = true, read_at = NOW()
      `, [userId, row.id]);
    }

    res.json({ success: true, count: unreadResult.rows.length });
  } catch (error) {
    console.error('Mark all as read error:', error);
    res.status(500).json({ error: 'Failed to mark all as read' });
  }
});

// ============ ADMIN ENDPOINTS ============

// ============ AUTO-NOTIFICATION SETTINGS (must be before :id routes) ============

// Default settings
const DEFAULT_SETTINGS = {
  auto_inapp_country: false,
  auto_inapp_city: false,
  auto_inapp_place: false,
  auto_push_country: false,
  auto_push_city: false,
  auto_push_place: false,
  auto_notify_audience: 'subscribed'
};

// Get auto-notification settings (admin)
router.get('/admin/settings', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    // Check if app_settings table exists, create if not
    await db.query(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key VARCHAR(100) PRIMARY KEY,
        value JSONB,
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);

    const result = await db.query(
      `SELECT value FROM app_settings WHERE key = 'auto_notifications'`
    );

    if (result.rows.length === 0) {
      res.json(DEFAULT_SETTINGS);
    } else {
      res.json({ ...DEFAULT_SETTINGS, ...result.rows[0].value });
    }
  } catch (error) {
    console.error('Get notification settings error:', error);
    res.status(500).json({ error: 'Failed to get settings' });
  }
});

// Update auto-notification settings (admin)
router.put('/admin/settings', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const settings = req.body;

    // Ensure table exists
    await db.query(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key VARCHAR(100) PRIMARY KEY,
        value JSONB,
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);

    // Upsert settings
    await db.query(`
      INSERT INTO app_settings (key, value, updated_at)
      VALUES ('auto_notifications', $1, NOW())
      ON CONFLICT (key)
      DO UPDATE SET value = $1, updated_at = NOW()
    `, [JSON.stringify(settings)]);

    res.json({ success: true, settings });
  } catch (error) {
    console.error('Update notification settings error:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

// Get all notifications (admin)
router.get('/admin/list', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        n.*,
        (SELECT COUNT(*) FROM user_notifications un WHERE un.notification_id = n.id AND un.is_read = true) as read_count
      FROM notifications n
      ORDER BY n.created_at DESC
      LIMIT 100
    `);

    res.json(result.rows);
  } catch (error) {
    console.error('Get admin notifications error:', error);
    res.status(500).json({ error: 'Failed to get notifications' });
  }
});

// Create in-app notification (admin)
router.post('/admin/create', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { title, message, type, target_audience, link, icon, expires_at } = req.body;

    const result = await db.query(`
      INSERT INTO notifications (title, message, type, target_audience, link, icon, is_active, expires_at)
      VALUES ($1, $2, $3, $4, $5, $6, true, $7)
      RETURNING *
    `, [title, message, type || 'info', target_audience || 'all', link, icon, expires_at]);

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Create notification error:', error);
    res.status(500).json({ error: 'Failed to create notification' });
  }
});

// Update notification (admin)
router.put('/admin/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { title, message, type, target_audience, link, icon, is_active, expires_at } = req.body;
    const notificationId = req.params.id;

    const result = await db.query(`
      UPDATE notifications
      SET title = $1, message = $2, type = $3, target_audience = $4,
          link = $5, icon = $6, is_active = $7, expires_at = $8
      WHERE id = $9
      RETURNING *
    `, [title, message, type, target_audience, link, icon, is_active, expires_at, notificationId]);

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update notification error:', error);
    res.status(500).json({ error: 'Failed to update notification' });
  }
});

// Delete notification (admin)
router.delete('/admin/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const notificationId = req.params.id;
    // First delete related user_notifications records
    await db.query('DELETE FROM user_notifications WHERE notification_id = $1', [notificationId]);
    // Then delete the notification itself
    await db.query('DELETE FROM notifications WHERE id = $1', [notificationId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete notification error:', error);
    res.status(500).json({ error: 'Failed to delete notification' });
  }
});

// Send push notification via Telegram (admin)
router.post('/admin/push', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { title, message, target_audience } = req.body;
    const adminId = req.user.id;

    // Get target users
    let usersQuery = 'SELECT telegram_id FROM users WHERE telegram_id IS NOT NULL';
    if (target_audience === 'subscribed') {
      usersQuery = `
        SELECT u.telegram_id
        FROM users u
        JOIN subscriptions s ON u.id = s.user_id
        WHERE u.telegram_id IS NOT NULL
          AND s.expires_at > NOW()
      `;
    } else if (target_audience === 'unsubscribed') {
      usersQuery = `
        SELECT u.telegram_id
        FROM users u
        LEFT JOIN subscriptions s ON u.id = s.user_id AND s.expires_at > NOW()
        WHERE u.telegram_id IS NOT NULL
          AND s.id IS NULL
      `;
    }

    const usersResult = await db.query(usersQuery);
    const users = usersResult.rows;

    let sentCount = 0;
    let failedCount = 0;
    const text = title ? `*${title}*\n\n${message}` : message;

    // Send to each user
    for (const user of users) {
      try {
        await axios.post(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          chat_id: user.telegram_id,
          text: text,
          parse_mode: 'Markdown',
          disable_web_page_preview: true
        });
        sentCount++;
        // Small delay to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 50));
      } catch (err) {
        failedCount++;
        console.error(`Failed to send to ${user.telegram_id}:`, err.response?.data || err.message);
      }
    }

    // Save to history
    await db.query(`
      INSERT INTO push_history (title, message, target_audience, sent_count, failed_count, sent_by)
      VALUES ($1, $2, $3, $4, $5, $6)
    `, [title, message, target_audience || 'all', sentCount, failedCount, adminId]);

    res.json({
      success: true,
      sent_count: sentCount,
      failed_count: failedCount,
      total_users: users.length
    });
  } catch (error) {
    console.error('Send push error:', error);
    res.status(500).json({ error: 'Failed to send push notification' });
  }
});

// Get push history (admin)
router.get('/admin/push-history', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        ph.*,
        u.first_name as sent_by_name
      FROM push_history ph
      LEFT JOIN users u ON ph.sent_by = u.id
      ORDER BY ph.created_at DESC
      LIMIT 50
    `);

    res.json(result.rows);
  } catch (error) {
    console.error('Get push history error:', error);
    res.status(500).json({ error: 'Failed to get push history' });
  }
});

// ============ HELPER: Send auto-notification ============
// This function is exported for use by other routes

const sendAutoNotification = async (type, contentType, contentName, contentId) => {
  try {
    // Get settings
    const settingsResult = await db.query(
      `SELECT value FROM app_settings WHERE key = 'auto_notifications'`
    );

    const settings = settingsResult.rows.length > 0
      ? { ...DEFAULT_SETTINGS, ...settingsResult.rows[0].value }
      : DEFAULT_SETTINGS;

    const inappKey = `auto_inapp_${contentType}`;
    const pushKey = `auto_push_${contentType}`;

    const shouldInapp = settings[inappKey];
    const shouldPush = settings[pushKey];
    const audience = settings.auto_notify_audience || 'subscribed';

    if (!shouldInapp && !shouldPush) {
      return { sent: false, reason: 'Auto-notifications disabled' };
    }

    // Prepare notification content
    const typeLabels = {
      country: { emoji: '🌍', label: 'страна', linkPrefix: '/country/' },
      city: { emoji: '🏙️', label: 'город', linkPrefix: '/city/' },
      place: { emoji: '📍', label: 'место', linkPrefix: '/place/' }
    };

    const typeInfo = typeLabels[contentType] || { emoji: '✨', label: 'контент', linkPrefix: '/' };
    const title = `${typeInfo.emoji} Новый контент!`;
    const message = `Добавлен${contentType === 'place' ? 'о' : contentType === 'country' ? 'а' : ''} ${typeInfo.label}: ${contentName}`;
    const link = `${typeInfo.linkPrefix}${contentId}`;

    let inappResult = null;
    let pushResult = null;

    // Create in-app notification
    if (shouldInapp) {
      const notifResult = await db.query(`
        INSERT INTO notifications (title, message, type, target_audience, link, icon, is_active)
        VALUES ($1, $2, 'update', $3, $4, $5, true)
        RETURNING *
      `, [title, message, audience, link, typeInfo.emoji]);
      inappResult = notifResult.rows[0];
    }

    // Send push notification
    if (shouldPush) {
      // Get target users
      let usersQuery = 'SELECT telegram_id FROM users WHERE telegram_id IS NOT NULL';
      if (audience === 'subscribed') {
        usersQuery = `
          SELECT DISTINCT u.telegram_id
          FROM users u
          JOIN subscriptions s ON u.id = s.user_id
          WHERE u.telegram_id IS NOT NULL
            AND s.expires_at > NOW() AND s.status = 'active'
        `;
      } else if (audience === 'unsubscribed') {
        usersQuery = `
          SELECT u.telegram_id
          FROM users u
          LEFT JOIN subscriptions s ON u.id = s.user_id AND s.expires_at > NOW() AND s.status = 'active'
          WHERE u.telegram_id IS NOT NULL
            AND s.id IS NULL
        `;
      }

      const usersResult = await db.query(usersQuery);
      const users = usersResult.rows;

      let sentCount = 0;
      let failedCount = 0;
      const text = `*${title}*\n\n${message}`;

      for (const user of users) {
        try {
          await axios.post(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
            chat_id: user.telegram_id,
            text: text,
            parse_mode: 'Markdown',
            disable_web_page_preview: true
          });
          sentCount++;
          await new Promise(resolve => setTimeout(resolve, 50));
        } catch (err) {
          failedCount++;
        }
      }

      // Save to history
      await db.query(`
        INSERT INTO push_history (title, message, target_audience, sent_count, failed_count, sent_by)
        VALUES ($1, $2, $3, $4, $5, NULL)
      `, [title, message, audience, sentCount, failedCount]);

      pushResult = { sentCount, failedCount, totalUsers: users.length };
    }

    return { sent: true, inapp: inappResult, push: pushResult };
  } catch (error) {
    console.error('Auto-notification error:', error);
    return { sent: false, error: error.message };
  }
};

// Export helper for use in other routes
router.sendAutoNotification = sendAutoNotification;

module.exports = router;
