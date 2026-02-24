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
    cb(null, 'country-' + uniqueSuffix + path.extname(file.originalname));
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

// Get all countries (public - for preview)
router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, name, name_en, flag, cover_image, description, position
       FROM countries
       WHERE is_active = TRUE
       ORDER BY position ASC, name ASC`
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get countries error:', error);
    res.status(500).json({ error: 'Failed to get countries' });
  }
});

// Get single country with cities (requires subscription)
router.get('/:id', authMiddleware, subscriptionMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const countryResult = await db.query(
      `SELECT * FROM countries WHERE id = $1 AND is_active = TRUE`,
      [id]
    );

    if (countryResult.rows.length === 0) {
      return res.status(404).json({ error: 'Country not found' });
    }

    const citiesResult = await db.query(
      `SELECT id, name, name_en, cover_image, description, position
       FROM cities
       WHERE country_id = $1 AND is_active = TRUE
       ORDER BY position ASC, name ASC`,
      [id]
    );

    res.json({
      ...countryResult.rows[0],
      cities: citiesResult.rows,
    });
  } catch (error) {
    console.error('Get country error:', error);
    res.status(500).json({ error: 'Failed to get country' });
  }
});

// Admin: Create country
router.post('/', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { name, name_en, flag, cover_image, description, position } = req.body;

    const result = await db.query(
      `INSERT INTO countries (name, name_en, flag, cover_image, description, position)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [name, name_en, flag, cover_image, description, position || 0]
    );

    const country = result.rows[0];

    // Send auto-notification
    try {
      const notify = getAutoNotificationHelper();
      if (notify) {
        await notify('create', 'country', country.name, country.id);
      }
    } catch (notifyError) {
      console.error('Auto-notification failed:', notifyError);
    }

    res.status(201).json(country);
  } catch (error) {
    console.error('Create country error:', error);
    res.status(500).json({ error: 'Failed to create country' });
  }
});

// Admin: Update country
router.put('/:id', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, name_en, flag, cover_image, description, position, is_active } = req.body;

    const result = await db.query(
      `UPDATE countries
       SET name = COALESCE($1, name),
           name_en = COALESCE($2, name_en),
           flag = COALESCE($3, flag),
           cover_image = COALESCE($4, cover_image),
           description = COALESCE($5, description),
           position = COALESCE($6, position),
           is_active = COALESCE($7, is_active),
           updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [name, name_en, flag, cover_image, description, position, is_active, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Country not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update country error:', error);
    res.status(500).json({ error: 'Failed to update country' });
  }
});

// Admin: Delete country
router.delete('/:id', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    await db.query('DELETE FROM countries WHERE id = $1', [id]);

    res.json({ success: true });
  } catch (error) {
    console.error('Delete country error:', error);
    res.status(500).json({ error: 'Failed to delete country' });
  }
});

// Admin: Reorder countries
router.post('/reorder', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { items } = req.body; // [{ id: 1, position: 0 }, ...]

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      for (const item of items) {
        await client.query(
          'UPDATE countries SET position = $1 WHERE id = $2',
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
    console.error('Reorder countries error:', error);
    res.status(500).json({ error: 'Failed to reorder countries' });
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

    // Update country with new cover image
    const result = await db.query(
      `UPDATE countries SET cover_image = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [url, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Country not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Upload cover error:', error);
    res.status(500).json({ error: 'Failed to upload cover' });
  }
});

// Admin: Get country media
router.get('/:id/media', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query(
      `SELECT * FROM country_media WHERE country_id = $1 ORDER BY position ASC`,
      [id]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get country media error:', error);
    res.status(500).json({ error: 'Failed to get media' });
  }
});

// Admin: Upload country media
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
      `SELECT COALESCE(MAX(position), 0) + 1 as next_pos FROM country_media WHERE country_id = $1`,
      [id]
    );

    const result = await db.query(
      `INSERT INTO country_media (country_id, type, url, position)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [id, type, url, posResult.rows[0].next_pos]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Upload country media error:', error);
    res.status(500).json({ error: 'Failed to upload media' });
  }
});

// Admin: Delete country media
router.delete('/media/:mediaId', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { mediaId } = req.params;

    const mediaResult = await db.query(
      `SELECT url FROM country_media WHERE id = $1`,
      [mediaId]
    );

    if (mediaResult.rows.length > 0) {
      const filePath = path.join(__dirname, '../../', mediaResult.rows[0].url);
      await fs.unlink(filePath).catch(() => {});
    }

    await db.query('DELETE FROM country_media WHERE id = $1', [mediaId]);

    res.json({ success: true });
  } catch (error) {
    console.error('Delete country media error:', error);
    res.status(500).json({ error: 'Failed to delete media' });
  }
});

module.exports = router;
