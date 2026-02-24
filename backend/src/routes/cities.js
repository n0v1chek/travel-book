const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs').promises;
const multer = require('multer');
const db = require('../config/database');
const { authMiddleware, moderatorMiddleware, subscriptionMiddleware } = require('../middlewares/auth');
const { imageOnlyFilter, mediaFilter, getFileType } = require('../utils/fileFilter');

// Import auto-notification helper (lazy loaded to avoid circular deps)
let sendAutoNotification = null;
const getAutoNotificationHelper = () => {
  if (!sendAutoNotification) {
    const notifications = require('./notifications');
    sendAutoNotification = notifications.sendAutoNotification;
  }
  return sendAutoNotification;
};

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../../uploads'));
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'city-' + uniqueSuffix + path.extname(file.originalname));
  }
});

// Upload для обложек (только изображения)
const uploadCover = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
  fileFilter: imageOnlyFilter
});

// Upload для медиа (изображения + видео)
const uploadMedia = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB для видео
  fileFilter: mediaFilter
});

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, '../../uploads');
fs.mkdir(uploadsDir, { recursive: true }).catch(console.error);

// Get cities by country
router.get('/country/:countryId', authMiddleware, subscriptionMiddleware, async (req, res) => {
  try {
    const { countryId } = req.params;

    const result = await db.query(
      `SELECT id, name, name_en, cover_image, description, position
       FROM cities
       WHERE country_id = $1 AND is_active = TRUE
       ORDER BY position ASC, name ASC`,
      [countryId]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get cities error:', error);
    res.status(500).json({ error: 'Failed to get cities' });
  }
});

// Get single city with places count by category
router.get('/:id', authMiddleware, subscriptionMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const hasVipAccess = req.user?.hasVipAccess || req.user?.is_admin || false;

    const cityResult = await db.query(
      `SELECT c.*, co.name as country_name, co.flag as country_flag
       FROM cities c
       JOIN countries co ON c.country_id = co.id
       WHERE c.id = $1 AND c.is_active = TRUE`,
      [id]
    );

    if (cityResult.rows.length === 0) {
      return res.status(404).json({ error: 'City not found' });
    }

    // Get categories with places count (filter VIP categories for non-VIP users)
    const categoriesResult = await db.query(
      `SELECT cat.id, cat.name, cat.icon, cat.color, COUNT(p.id) as places_count
       FROM categories cat
       LEFT JOIN places p ON p.category_id = cat.id AND p.city_id = $1 AND p.is_active = TRUE
       WHERE cat.is_active = TRUE
         AND (cat.is_vip = FALSE OR cat.is_vip IS NULL OR $2 = TRUE)
       GROUP BY cat.id, cat.name, cat.icon, cat.color, cat.position
       HAVING COUNT(p.id) > 0
       ORDER BY cat.position ASC`,
      [id, hasVipAccess]
    );

    // Get districts with places count (from districts table)
    const districtsResult = await db.query(
      `SELECT
         d.id,
         d.name,
         d.name_en,
         d.name_local,
         COUNT(p.id) as places_count
       FROM districts d
       LEFT JOIN places p ON p.district_id = d.id AND p.is_active = TRUE
       WHERE d.city_id = $1 AND d.is_active = TRUE
       GROUP BY d.id, d.name, d.name_en, d.name_local, d.position
       ORDER BY d.position ASC, d.name ASC`,
      [id]
    );

    res.json({
      ...cityResult.rows[0],
      categories: categoriesResult.rows,
      districts: districtsResult.rows,
    });
  } catch (error) {
    console.error('Get city error:', error);
    res.status(500).json({ error: 'Failed to get city' });
  }
});

// Admin: Create city
router.post('/', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { country_id, name, name_en, cover_image, description, position } = req.body;

    const result = await db.query(
      `INSERT INTO cities (country_id, name, name_en, cover_image, description, position)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [country_id, name, name_en, cover_image, description, position || 0]
    );

    const city = result.rows[0];

    // Send auto-notification
    try {
      const notify = getAutoNotificationHelper();
      if (notify) {
        await notify('create', 'city', city.name, city.id);
      }
    } catch (notifyError) {
      console.error('Auto-notification failed:', notifyError);
    }

    res.status(201).json(city);
  } catch (error) {
    console.error('Create city error:', error);
    res.status(500).json({ error: 'Failed to create city' });
  }
});

// Admin: Update city
router.put('/:id', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { country_id, name, name_en, cover_image, description, position, is_active } = req.body;

    const result = await db.query(
      `UPDATE cities
       SET country_id = COALESCE($1, country_id),
           name = COALESCE($2, name),
           name_en = COALESCE($3, name_en),
           cover_image = COALESCE($4, cover_image),
           description = COALESCE($5, description),
           position = COALESCE($6, position),
           is_active = COALESCE($7, is_active),
           updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [country_id, name, name_en, cover_image, description, position, is_active, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'City not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update city error:', error);
    res.status(500).json({ error: 'Failed to update city' });
  }
});

// Admin: Delete city
router.delete('/:id', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    await db.query('DELETE FROM cities WHERE id = $1', [id]);

    res.json({ success: true });
  } catch (error) {
    console.error('Delete city error:', error);
    res.status(500).json({ error: 'Failed to delete city' });
  }
});

// Admin: Reorder cities
router.post('/reorder', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { items } = req.body;

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      for (const item of items) {
        await client.query(
          'UPDATE cities SET position = $1 WHERE id = $2',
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
    console.error('Reorder cities error:', error);
    res.status(500).json({ error: 'Failed to reorder cities' });
  }
});

// Admin: Upload cover image
router.post('/:id/cover', authMiddleware, moderatorMiddleware, uploadCover.single('file'), async (req, res) => {
  try {
    const { id } = req.params;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const url = `/uploads/${file.filename}`;

    const result = await db.query(
      `UPDATE cities SET cover_image = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [url, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'City not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Upload cover error:', error);
    res.status(500).json({ error: 'Failed to upload cover' });
  }
});

// Admin: Get city media
router.get('/:id/media', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query(
      `SELECT * FROM city_media WHERE city_id = $1 ORDER BY position ASC`,
      [id]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get city media error:', error);
    res.status(500).json({ error: 'Failed to get media' });
  }
});

// Admin: Upload city media
router.post('/:id/media', authMiddleware, moderatorMiddleware, uploadMedia.single('file'), async (req, res) => {
  try {
    const { id } = req.params;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const type = getFileType(file);
    const url = `/uploads/${file.filename}`;

    const posResult = await db.query(
      `SELECT COALESCE(MAX(position), 0) + 1 as next_pos FROM city_media WHERE city_id = $1`,
      [id]
    );

    const result = await db.query(
      `INSERT INTO city_media (city_id, type, url, position)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [id, type, url, posResult.rows[0].next_pos]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Upload city media error:', error);
    res.status(500).json({ error: 'Failed to upload media' });
  }
});

// Admin: Delete city media
router.delete('/media/:mediaId', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { mediaId } = req.params;

    const mediaResult = await db.query(
      `SELECT url FROM city_media WHERE id = $1`,
      [mediaId]
    );

    if (mediaResult.rows.length > 0) {
      const filePath = path.join(__dirname, '../../', mediaResult.rows[0].url);
      await fs.unlink(filePath).catch(() => {});
    }

    await db.query('DELETE FROM city_media WHERE id = $1', [mediaId]);

    res.json({ success: true });
  } catch (error) {
    console.error('Delete city media error:', error);
    res.status(500).json({ error: 'Failed to delete media' });
  }
});

// ============ DISTRICTS CRUD ============

// Get all districts for a city
router.get('/:cityId/districts', authMiddleware, async (req, res) => {
  try {
    const { cityId } = req.params;
    const result = await db.query(
      `SELECT d.*, COUNT(p.id) as places_count
       FROM districts d
       LEFT JOIN places p ON p.district_id = d.id AND p.is_active = TRUE
       WHERE d.city_id = $1 AND d.is_active = TRUE
       GROUP BY d.id
       ORDER BY d.position ASC, d.name ASC`,
      [cityId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get districts error:', error);
    res.status(500).json({ error: 'Failed to get districts' });
  }
});

// Create district
router.post('/:cityId/districts', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { cityId } = req.params;
    const { name, name_en, name_local } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'District name is required' });
    }

    // Get next position
    const posResult = await db.query(
      `SELECT COALESCE(MAX(position), 0) + 1 as next_pos FROM districts WHERE city_id = $1`,
      [cityId]
    );

    const result = await db.query(
      `INSERT INTO districts (city_id, name, name_en, name_local, position)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [cityId, name.trim(), name_en?.trim() || null, name_local?.trim() || null, posResult.rows[0].next_pos]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') { // unique violation
      return res.status(400).json({ error: 'District with this name already exists in this city' });
    }
    console.error('Create district error:', error);
    res.status(500).json({ error: 'Failed to create district' });
  }
});

// Update district
router.put('/districts/:id', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, name_en, name_local, position, is_active } = req.body;

    const result = await db.query(
      `UPDATE districts
       SET name = COALESCE($1, name),
           name_en = COALESCE($2, name_en),
           name_local = COALESCE($3, name_local),
           position = COALESCE($4, position),
           is_active = COALESCE($5, is_active),
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [name?.trim(), name_en?.trim(), name_local?.trim(), position, is_active, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'District not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') {
      return res.status(400).json({ error: 'District with this name already exists in this city' });
    }
    console.error('Update district error:', error);
    res.status(500).json({ error: 'Failed to update district' });
  }
});

// Delete district
router.delete('/districts/:id', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    // Remove district reference from places
    await db.query('UPDATE places SET district_id = NULL WHERE district_id = $1', [id]);

    // Delete district
    await db.query('DELETE FROM districts WHERE id = $1', [id]);

    res.json({ success: true });
  } catch (error) {
    console.error('Delete district error:', error);
    res.status(500).json({ error: 'Failed to delete district' });
  }
});

// Reorder districts
router.post('/:cityId/districts/reorder', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { items } = req.body;

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      for (const item of items) {
        await client.query(
          'UPDATE districts SET position = $1 WHERE id = $2',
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
    console.error('Reorder districts error:', error);
    res.status(500).json({ error: 'Failed to reorder districts' });
  }
});

module.exports = router;
