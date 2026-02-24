const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middlewares/auth');

// Get current user
router.get('/me', authMiddleware, async (req, res) => {
  try {
    res.json({
      user: {
        id: req.user.id,
        telegramId: req.user.telegram_id,
        username: req.user.username,
        firstName: req.user.first_name,
        lastName: req.user.last_name,
        isAdmin: req.user.is_admin,
        isModerator: req.user.is_moderator || false,
        hasActiveSubscription: req.user.hasActiveSubscription,
        subscription: req.user.subscription ? {
          expiresAt: req.user.subscription.expires_at,
          startsAt: req.user.subscription.starts_at,
        } : null,
      },
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to get user' });
  }
});

module.exports = router;
