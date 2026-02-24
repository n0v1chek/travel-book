const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');

// Get all categories (filters VIP categories for non-VIP users)
router.get('/', authMiddleware, async (req, res) => {
  try {
    const hasVipAccess = req.user?.hasVipAccess || req.user?.is_admin || false;

    let query;
    if (hasVipAccess) {
      // VIP users and admins see all categories
      query = `SELECT id, name, icon, color, position, is_vip
               FROM categories
               WHERE is_active = TRUE
               ORDER BY position ASC`;
    } else {
      // Regular users don't see VIP categories
      query = `SELECT id, name, icon, color, position, is_vip
               FROM categories
               WHERE is_active = TRUE AND (is_vip = FALSE OR is_vip IS NULL)
               ORDER BY position ASC`;
    }

    const result = await db.query(query);
    res.json(result.rows);
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({ error: 'Failed to get categories' });
  }
});

// Admin: Create category
router.post('/', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { name, icon, color, position } = req.body;

    const result = await db.query(
      `INSERT INTO categories (name, icon, color, position)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name, icon, color, position || 0]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Create category error:', error);
    res.status(500).json({ error: 'Failed to create category' });
  }
});

// Admin: Update category
router.put('/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, icon, color, position, is_active } = req.body;

    const result = await db.query(
      `UPDATE categories
       SET name = COALESCE($1, name),
           icon = COALESCE($2, icon),
           color = COALESCE($3, color),
           position = COALESCE($4, position),
           is_active = COALESCE($5, is_active)
       WHERE id = $6
       RETURNING *`,
      [name, icon, color, position, is_active, id]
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

// Admin: Delete category
router.delete('/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    await db.query('DELETE FROM categories WHERE id = $1', [id]);

    res.json({ success: true });
  } catch (error) {
    console.error('Delete category error:', error);
    res.status(500).json({ error: 'Failed to delete category' });
  }
});

// Admin: Reorder categories
router.post('/reorder', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { items } = req.body;

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      for (const item of items) {
        await client.query(
          'UPDATE categories SET position = $1 WHERE id = $2',
          [item.position, item.id]
        );
      }

      await client.query('COMMIT');
      res.json({ success: true });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Reorder categories error:', error);
    res.status(500).json({ error: 'Failed to reorder categories' });
  }
});

module.exports = router;
