const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');

// Get dashboard stats
router.get('/dashboard', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    // Total users
    const totalUsersResult = await db.query(`SELECT COUNT(*) as count FROM users`);

    // New users today
    const newTodayResult = await db.query(`
      SELECT COUNT(*) as count FROM users
      WHERE DATE(created_at) = CURRENT_DATE
    `);

    // New users this week
    const newWeekResult = await db.query(`
      SELECT COUNT(*) as count FROM users
      WHERE created_at >= CURRENT_DATE - INTERVAL '7 days'
    `);

    // New users this month
    const newMonthResult = await db.query(`
      SELECT COUNT(*) as count FROM users
      WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
    `);

    // Active subscriptions
    const activeSubsResult = await db.query(`
      SELECT COUNT(DISTINCT user_id) as count FROM subscriptions
      WHERE status = 'active' AND expires_at > NOW()
    `);

    // Subscriptions expiring soon (within 7 days)
    const expiringResult = await db.query(`
      SELECT COUNT(DISTINCT user_id) as count FROM subscriptions
      WHERE status = 'active'
        AND expires_at > NOW()
        AND expires_at <= NOW() + INTERVAL '7 days'
    `);

    // Total revenue
    const revenueResult = await db.query(`
      SELECT COALESCE(SUM(amount), 0) as total FROM payments
      WHERE status = 'succeeded'
    `);

    // Revenue this month
    const revenueMonthResult = await db.query(`
      SELECT COALESCE(SUM(amount), 0) as total FROM payments
      WHERE status = 'succeeded'
        AND created_at >= DATE_TRUNC('month', CURRENT_DATE)
    `);

    // Content stats
    const countriesResult = await db.query(`SELECT COUNT(*) as count FROM countries WHERE is_active = TRUE`);
    const citiesResult = await db.query(`SELECT COUNT(*) as count FROM cities WHERE is_active = TRUE`);
    const placesResult = await db.query(`SELECT COUNT(*) as count FROM places WHERE is_active = TRUE`);

    res.json({
      users: {
        total: parseInt(totalUsersResult.rows[0].count),
        newToday: parseInt(newTodayResult.rows[0].count),
        newWeek: parseInt(newWeekResult.rows[0].count),
        newMonth: parseInt(newMonthResult.rows[0].count),
      },
      subscriptions: {
        active: parseInt(activeSubsResult.rows[0].count),
        expiringSoon: parseInt(expiringResult.rows[0].count),
      },
      revenue: {
        total: parseFloat(revenueResult.rows[0].total),
        thisMonth: parseFloat(revenueMonthResult.rows[0].total),
      },
      content: {
        countries: parseInt(countriesResult.rows[0].count),
        cities: parseInt(citiesResult.rows[0].count),
        places: parseInt(placesResult.rows[0].count),
      },
    });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ error: 'Failed to get stats' });
  }
});

// Get registration chart data
router.get('/registrations', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { period = '30' } = req.query;

    const result = await db.query(`
      SELECT DATE(created_at) as date, COUNT(*) as count
      FROM users
      WHERE created_at >= CURRENT_DATE - INTERVAL '${parseInt(period)} days'
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error('Get registrations error:', error);
    res.status(500).json({ error: 'Failed to get registrations' });
  }
});

// Get revenue chart data
router.get('/revenue', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { period = '30' } = req.query;

    const result = await db.query(`
      SELECT DATE(created_at) as date, SUM(amount) as total, COUNT(*) as count
      FROM payments
      WHERE status = 'succeeded'
        AND created_at >= CURRENT_DATE - INTERVAL '${parseInt(period)} days'
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error('Get revenue error:', error);
    res.status(500).json({ error: 'Failed to get revenue' });
  }
});

// Get popular places
router.get('/popular-places', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT p.id, p.name, c.name as city_name, COUNT(f.id) as favorites_count
      FROM places p
      JOIN cities c ON p.city_id = c.id
      LEFT JOIN favorites f ON p.id = f.place_id
      WHERE p.is_active = TRUE
      GROUP BY p.id, p.name, c.name
      ORDER BY favorites_count DESC
      LIMIT 10
    `);

    res.json(result.rows);
  } catch (error) {
    console.error('Get popular places error:', error);
    res.status(500).json({ error: 'Failed to get popular places' });
  }
});

// Get expiring subscriptions
router.get('/expiring', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT u.id, u.telegram_id, u.username, u.first_name, u.last_name,
             s.expires_at
      FROM subscriptions s
      JOIN users u ON s.user_id = u.id
      WHERE s.status = 'active'
        AND s.expires_at > NOW()
        AND s.expires_at <= NOW() + INTERVAL '7 days'
      ORDER BY s.expires_at ASC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error('Get expiring error:', error);
    res.status(500).json({ error: 'Failed to get expiring subscriptions' });
  }
});

module.exports = router;
