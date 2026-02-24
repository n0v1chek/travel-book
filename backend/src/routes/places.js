const logger = require('../config/logger');
const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, moderatorMiddleware, subscriptionMiddleware } = require('../middlewares/auth');
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const sharp = require('sharp');
const fs = require('fs').promises;
const ffmpeg = require('fluent-ffmpeg');

// Import auto-notification helper (lazy loaded to avoid circular deps)
let sendAutoNotification = null;
const getAutoNotificationHelper = () => {
  if (!sendAutoNotification) {
    const notifications = require('./notifications');
    sendAutoNotification = notifications.sendAutoNotification;
  }
  return sendAutoNotification;
};

// Директория для загрузок
const uploadsDir = path.join(__dirname, '../../uploads');

// Функция для обработки видео (сжатие + faststart + превью)
const processVideo = (inputPath, outputPath) => {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .videoCodec('libx264')
      .audioCodec('aac')
      .size('?x1080') // Максимум 1080p по высоте, ширина пропорционально
      .videoBitrate('2000k')
      .audioBitrate('128k')
      .outputOptions([
        '-preset fast',
        '-crf 23',
        '-movflags +faststart', // Для стриминга - метаданные в начале файла
        '-pix_fmt yuv420p' // Совместимость с браузерами
      ])
      .on('start', (cmd) => {
        logger.info('FFmpeg started:', cmd);
      })
      .on('progress', (progress) => {
        if (progress.percent) {
          logger.info(`Video processing: ${Math.round(progress.percent)}%`);
        }
      })
      .on('end', () => {
        logger.info('Video processing completed');
        resolve();
      })
      .on('error', (err) => {
        logger.error('Video processing error:', err.message);
        reject(err);
      })
      .save(outputPath);
  });
};

// Функция для создания превью из видео
const createVideoThumbnail = (videoPath, thumbnailPath) => {
  return new Promise((resolve, reject) => {
    ffmpeg(videoPath)
      .screenshots({
        timestamps: ['00:00:01'], // Кадр на 1 секунде
        filename: path.basename(thumbnailPath),
        folder: path.dirname(thumbnailPath),
        size: '400x400'
      })
      .on('end', () => {
        logger.info('Video thumbnail created');
        resolve();
      })
      .on('error', (err) => {
        logger.error('Thumbnail creation error:', err.message);
        reject(err);
      });
  });
};

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../../uploads'));
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    // Поддерживаемые расширения
    const allowedExtensions = /\.(jpeg|jpg|png|gif|webp|heic|heif|mp4|mov|webm|avi|mkv|m4v|3gp|wmv|flv|mpeg|mpg)$/i;
    // Поддерживаемые MIME типы
    const allowedMimes = [
      'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/heic', 'image/heif',
      'video/mp4', 'video/quicktime', 'video/webm', 'video/x-msvideo', 'video/x-matroska',
      'video/x-m4v', 'video/3gpp', 'video/x-ms-wmv', 'video/x-flv', 'video/mpeg'
    ];

    const extValid = allowedExtensions.test(file.originalname);
    const mimeValid = allowedMimes.includes(file.mimetype) || file.mimetype.startsWith('video/') || file.mimetype.startsWith('image/');

    if (extValid || mimeValid) {
      cb(null, true);
    } else {
      logger.error('Rejected file:', file.originalname, 'mime:', file.mimetype);
      cb(new Error('Invalid file type. Supported: jpg, png, gif, webp, mp4, mov, webm, avi, mkv, 3gp'));
    }
  },
});

// Ensure uploads directory exists
fs.mkdir(uploadsDir, { recursive: true }).catch(console.error);

// Словарь синонимов для поиска
const synonymGroups = [
  // Еда и рестораны
  ['ресторан', 'кафе', 'еда', 'поесть', 'перекусить', 'покушать', 'обед', 'ужин', 'завтрак', 'кухня', 'столовая', 'бистро', 'закусочная', 'фастфуд'],
  ['бар', 'паб', 'выпить', 'коктейль', 'пиво', 'вино', 'алкоголь', 'напитки'],
  ['кофе', 'кофейня', 'капучино', 'латте', 'эспрессо', 'чай', 'десерт', 'выпечка', 'пекарня', 'кондитерская'],

  // Жильё
  ['отель', 'гостиница', 'жильё', 'ночевка', 'переночевать', 'номер', 'хостел', 'апартаменты', 'проживание', 'заселиться'],

  // Достопримечательности
  ['достопримечательность', 'памятник', 'музей', 'смотреть', 'посмотреть', 'экскурсия', 'история', 'культура', 'искусство', 'галерея', 'выставка'],
  ['храм', 'церковь', 'собор', 'мечеть', 'монастырь', 'святыня', 'религия'],
  ['замок', 'дворец', 'крепость', 'башня', 'форт', 'руины'],

  // Шопинг
  ['магазин', 'шопинг', 'покупки', 'торговый', 'молл', 'тц', 'бутик', 'рынок', 'базар', 'сувениры', 'подарки', 'купить'],

  // Природа и отдых
  ['пляж', 'море', 'купаться', 'плавать', 'океан', 'берег', 'песок', 'загорать', 'бассейн'],
  ['парк', 'сад', 'природа', 'гулять', 'прогулка', 'зелень', 'деревья', 'лес', 'ботанический'],
  ['гора', 'горы', 'хайкинг', 'треккинг', 'поход', 'вершина', 'скалы', 'альпинизм'],

  // Развлечения
  ['развлечения', 'клуб', 'дискотека', 'танцы', 'ночная жизнь', 'вечеринка', 'тусовка', 'диджей'],
  ['кино', 'кинотеатр', 'фильм', 'театр', 'спектакль', 'концерт', 'шоу', 'представление'],
  ['аттракцион', 'парк развлечений', 'карусель', 'аквапарк', 'зоопарк', 'океанариум', 'дельфинарий'],

  // Спа и здоровье
  ['спа', 'массаж', 'релакс', 'отдых', 'сауна', 'баня', 'хамам', 'велнес', 'wellness', 'оздоровление', 'процедуры'],
  ['фитнес', 'спорт', 'тренажёрный', 'зал', 'йога', 'пилатес', 'тренировка'],

  // Транспорт
  ['такси', 'трансфер', 'машина', 'аренда авто', 'каршеринг', 'водитель'],
  ['метро', 'автобус', 'транспорт', 'поезд', 'электричка', 'трамвай'],
  ['аэропорт', 'самолёт', 'рейс', 'вылет', 'прилёт', 'перелёт'],

  // Разное
  ['вид', 'панорама', 'смотровая', 'обзор', 'фото', 'фотография', 'инстаграм', 'красивый'],
  ['дешёво', 'бюджет', 'недорого', 'экономия', 'скидка', 'акция'],
  ['дорого', 'люкс', 'премиум', 'vip', 'элитный', 'роскошь'],
  ['дети', 'ребёнок', 'детский', 'семья', 'семейный', 'игровая', 'аниматор'],
  ['романтика', 'романтический', 'свидание', 'пара', 'влюблённые', 'медовый месяц'],
  ['wifi', 'вай-фай', 'интернет', 'связь', 'сим-карта'],
];

// Функция для получения всех синонимов слова
const getSynonyms = (word) => {
  const lowerWord = word.toLowerCase();
  const synonyms = new Set([lowerWord]);

  for (const group of synonymGroups) {
    const lowerGroup = group.map(s => s.toLowerCase());
    if (lowerGroup.some(s => s.includes(lowerWord) || lowerWord.includes(s))) {
      lowerGroup.forEach(s => synonyms.add(s));
    }
  }

  return Array.from(synonyms);
};

// Функция для расширения поискового запроса синонимами
const expandSearchQuery = (query) => {
  const words = query.toLowerCase().split(/\s+/).filter(w => w.length >= 2);
  const allTerms = new Set();

  for (const word of words) {
    const synonyms = getSynonyms(word);
    synonyms.forEach(s => allTerms.add(s));
  }

  return Array.from(allTerms);
};

// Get places by city and category (with VIP filtering)
router.get('/city/:cityId', authMiddleware, subscriptionMiddleware, async (req, res) => {
  try {
    const { cityId } = req.params;
    const { category_id, district } = req.query;
    const hasVipAccess = req.user?.hasVipAccess || false;

    // Check if requested category is VIP and user doesn't have access
    if (category_id && !hasVipAccess) {
      const catCheck = await db.query(
        `SELECT is_vip FROM categories WHERE id = $1`,
        [category_id]
      );
      if (catCheck.rows.length > 0 && catCheck.rows[0].is_vip) {
        return res.status(403).json({ error: 'VIP access required', vipRequired: true });
      }
    }

    let query = `
      SELECT p.*, c.name as category_name, c.icon as category_icon, c.color as category_color
      FROM places p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.city_id = $1 AND p.is_active = TRUE
        AND (c.is_vip = FALSE OR c.is_vip IS NULL OR $2 = TRUE)
    `;
    const params = [cityId, hasVipAccess];
    let paramIndex = 3;

    if (category_id) {
      query += ` AND p.category_id = $${paramIndex}`;
      params.push(category_id);
      paramIndex++;
    }

    if (district) {
      // Support both district_id (number) and district name (string) for backward compatibility
      if (!isNaN(district)) {
        query += ` AND p.district_id = $${paramIndex}`;
        params.push(parseInt(district));
      } else {
        query += ` AND p.district = $${paramIndex}`;
        params.push(district);
      }
      paramIndex++;
    }

    query += ` ORDER BY p.position ASC, p.name ASC`;

    const result = await db.query(query, params);

    // Get media for each place
    const placesWithMedia = await Promise.all(
      result.rows.map(async (place) => {
        const mediaResult = await db.query(
          `SELECT * FROM place_media WHERE place_id = $1 ORDER BY position ASC`,
          [place.id]
        );
        const linksResult = await db.query(
          `SELECT * FROM place_links WHERE place_id = $1 ORDER BY position ASC`,
          [place.id]
        );
        return {
          ...place,
          media: mediaResult.rows,
          links: linksResult.rows,
        };
      })
    );

    res.json(placesWithMedia);
  } catch (error) {
    logger.error('Get places error:', error);
    res.status(500).json({ error: 'Failed to get places' });
  }
});

// Get single place (with VIP access check)
router.get('/:id', authMiddleware, subscriptionMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const hasVipAccess = req.user?.hasVipAccess || false;

    const placeResult = await db.query(
      `SELECT p.*, c.name as category_name, c.icon as category_icon, c.color as category_color,
              c.is_vip as category_is_vip,
              ci.name as city_name, co.name as country_name, co.flag as country_flag,
              d.name as district_name, d.name_en as district_name_en, d.name_local as district_name_local
       FROM places p
       LEFT JOIN categories c ON p.category_id = c.id
       LEFT JOIN cities ci ON p.city_id = ci.id
       LEFT JOIN countries co ON ci.country_id = co.id
       LEFT JOIN districts d ON p.district_id = d.id
       WHERE p.id = $1 AND p.is_active = TRUE`,
      [id]
    );

    if (placeResult.rows.length === 0) {
      return res.status(404).json({ error: 'Place not found' });
    }

    const place = placeResult.rows[0];

    // Check VIP access
    if (place.category_is_vip && !hasVipAccess) {
      return res.status(403).json({ error: 'VIP access required', vipRequired: true });
    }

    const mediaResult = await db.query(
      `SELECT * FROM place_media WHERE place_id = $1 ORDER BY position ASC`,
      [id]
    );

    const linksResult = await db.query(
      `SELECT * FROM place_links WHERE place_id = $1 ORDER BY position ASC`,
      [id]
    );

    // Check if favorited
    let isFavorite = false;
    if (req.user) {
      const favResult = await db.query(
        `SELECT id FROM favorites WHERE user_id = $1 AND place_id = $2`,
        [req.user.id, id]
      );
      isFavorite = favResult.rows.length > 0;
    }

    // Remove is_vip from response
    delete place.category_is_vip;

    res.json({
      ...place,
      media: mediaResult.rows,
      links: linksResult.rows,
      isFavorite,
    });
  } catch (error) {
    logger.error('Get place error:', error);
    res.status(500).json({ error: 'Failed to get place' });
  }
});

// Search places with synonyms + fuzzy matching (with VIP filtering)
router.get('/search/query', authMiddleware, subscriptionMiddleware, async (req, res) => {
  try {
    const { q, city_id, country_id } = req.query;
    const hasVipAccess = req.user?.hasVipAccess || false;

    if (!q || q.length < 2) {
      return res.json([]);
    }

    // Расширяем поиск синонимами
    const searchTerms = expandSearchQuery(q);

    // Строим условия для точного совпадения (ILIKE)
    const exactConditions = searchTerms.map((_, i) =>
      `(p.name ILIKE $${i + 1} OR p.description ILIKE $${i + 1} OR p.address ILIKE $${i + 1} OR p.district ILIKE $${i + 1} OR p.district_en ILIKE $${i + 1} OR p.district_local ILIKE $${i + 1} OR c.name ILIKE $${i + 1})`
    ).join(' OR ');

    const params = searchTerms.map(term => `%${term}%`);
    let paramIndex = params.length + 1;

    // Добавляем оригинальный запрос для fuzzy поиска
    const fuzzyParam = paramIndex;
    params.push(q.toLowerCase());
    paramIndex++;

    // Добавляем hasVipAccess параметр
    const vipParam = paramIndex;
    params.push(hasVipAccess);
    paramIndex++;

    // Fuzzy условие через pg_trgm (similarity > 0.3)
    const fuzzyCondition = `(
      word_similarity($${fuzzyParam}, LOWER(p.name)) > 0.3 OR
      word_similarity($${fuzzyParam}, LOWER(COALESCE(p.description, ''))) > 0.2 OR
      word_similarity($${fuzzyParam}, LOWER(COALESCE(p.district, ''))) > 0.3 OR
      word_similarity($${fuzzyParam}, LOWER(COALESCE(p.district_en, ''))) > 0.3 OR
      word_similarity($${fuzzyParam}, LOWER(COALESCE(p.district_local, ''))) > 0.3 OR
      word_similarity($${fuzzyParam}, LOWER(c.name)) > 0.3
    )`;

    let query = `
      SELECT DISTINCT p.*, c.name as category_name, c.icon as category_icon,
             ci.name as city_name, co.name as country_name, co.flag as country_flag,
             GREATEST(
               word_similarity($${fuzzyParam}, LOWER(p.name)),
               word_similarity($${fuzzyParam}, LOWER(c.name)),
               word_similarity($${fuzzyParam}, LOWER(COALESCE(p.district, ''))),
               CASE WHEN (${exactConditions}) THEN 1.0 ELSE 0.0 END
             ) as relevance
       FROM places p
       LEFT JOIN categories c ON p.category_id = c.id
       LEFT JOIN cities ci ON p.city_id = ci.id
       LEFT JOIN countries co ON ci.country_id = co.id
       WHERE p.is_active = TRUE
         AND ((${exactConditions}) OR ${fuzzyCondition})
         AND (c.is_vip = FALSE OR c.is_vip IS NULL OR $${vipParam} = TRUE)
    `;

    if (city_id) {
      query += ` AND p.city_id = $${paramIndex}`;
      params.push(city_id);
      paramIndex++;
    }

    if (country_id) {
      query += ` AND ci.country_id = $${paramIndex}`;
      params.push(country_id);
    }

    query += ` ORDER BY relevance DESC, p.name ASC LIMIT 50`;

    const result = await db.query(query, params);

    res.json(result.rows);
  } catch (error) {
    logger.error('Search places error:', error);
    res.status(500).json({ error: 'Failed to search places' });
  }
});

// Toggle favorite
router.post('/:id/favorite', authMiddleware, subscriptionMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await db.query(
      `SELECT id FROM favorites WHERE user_id = $1 AND place_id = $2`,
      [req.user.id, id]
    );

    if (existing.rows.length > 0) {
      await db.query(
        `DELETE FROM favorites WHERE user_id = $1 AND place_id = $2`,
        [req.user.id, id]
      );
      res.json({ isFavorite: false });
    } else {
      await db.query(
        `INSERT INTO favorites (user_id, place_id) VALUES ($1, $2)`,
        [req.user.id, id]
      );
      res.json({ isFavorite: true });
    }
  } catch (error) {
    logger.error('Toggle favorite error:', error);
    res.status(500).json({ error: 'Failed to toggle favorite' });
  }
});

// Get user favorites (with VIP filtering)
router.get('/user/favorites', authMiddleware, subscriptionMiddleware, async (req, res) => {
  try {
    const hasVipAccess = req.user?.hasVipAccess || false;

    const result = await db.query(
      `SELECT p.*, c.name as category_name, c.icon as category_icon,
              ci.name as city_name, co.name as country_name, co.flag as country_flag
       FROM favorites f
       JOIN places p ON f.place_id = p.id
       LEFT JOIN categories c ON p.category_id = c.id
       LEFT JOIN cities ci ON p.city_id = ci.id
       LEFT JOIN countries co ON ci.country_id = co.id
       WHERE f.user_id = $1 AND p.is_active = TRUE
         AND (c.is_vip = FALSE OR c.is_vip IS NULL OR $2 = TRUE)
       ORDER BY f.created_at DESC`,
      [req.user.id, hasVipAccess]
    );

    res.json(result.rows);
  } catch (error) {
    logger.error('Get favorites error:', error);
    res.status(500).json({ error: 'Failed to get favorites' });
  }
});

// Admin: Create place
router.post('/', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const {
      city_id, category_id, name, name_en, name_local, description,
      address, address_en, address_local, coordinates,
      district_id,
      website, phone, price_range, working_hours, tips, position
    } = req.body;

    const result = await db.query(
      `INSERT INTO places (city_id, category_id, name, name_en, name_local, description,
                           address, address_en, address_local, coordinates,
                           district_id,
                           website, phone, price_range, working_hours, tips, position)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
       RETURNING *`,
      [city_id, category_id, name, name_en, name_local, description,
       address, address_en, address_local, coordinates,
       district_id || null,
       website, phone, price_range, working_hours, tips, position || 0]
    );

    const place = result.rows[0];

    // Send auto-notification
    try {
      const notify = getAutoNotificationHelper();
      if (notify) {
        await notify('create', 'place', place.name, place.id);
      }
    } catch (notifyError) {
      logger.error('Auto-notification failed:', notifyError);
    }

    try {
      const { delCache } = require('../config/redis');
      await delCache('places:*');
      await delCache('cities:*');
      await delCache('countries:*');
    } catch(e) {}

    res.status(201).json(place);
  } catch (error) {
    logger.error('Create place error:', error);
    res.status(500).json({ error: 'Failed to create place' });
  }
});

// Admin: Update place
router.put('/:id', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      city_id, category_id, name, name_en, name_local, description,
      address, address_en, address_local, coordinates,
      district_id,
      website, phone, price_range, working_hours, tips, position, is_active, cover_image
    } = req.body;

    // Get existing place to preserve district_id when not explicitly provided
    let resolvedDistrictId;
    if (district_id !== undefined) {
      resolvedDistrictId = district_id;
    } else {
      const existingPlace = await db.query('SELECT district_id FROM places WHERE id = $1', [id]);
      resolvedDistrictId = existingPlace.rows.length > 0 ? existingPlace.rows[0].district_id : null;
    }

    const result = await db.query(
      `UPDATE places
       SET city_id = COALESCE($1, city_id),
           category_id = COALESCE($2, category_id),
           name = COALESCE($3, name),
           name_en = $4,
           name_local = $5,
           description = COALESCE($6, description),
           address = COALESCE($7, address),
           address_en = $8,
           address_local = $9,
           coordinates = COALESCE($10, coordinates),
           district_id = $11,
           website = COALESCE($12, website),
           phone = COALESCE($13, phone),
           price_range = COALESCE($14, price_range),
           working_hours = COALESCE($15, working_hours),
           tips = COALESCE($16, tips),
           position = COALESCE($17, position),
           is_active = COALESCE($18, is_active),
           cover_image = COALESCE($19, cover_image),
           updated_at = NOW()
       WHERE id = $20
       RETURNING *`,
      [city_id, category_id, name, name_en, name_local, description,
       address, address_en, address_local, coordinates,
       resolvedDistrictId,
       website, phone, price_range, working_hours, tips, position, is_active, cover_image, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Place not found' });
    }

    try {
      const { delCache } = require('../config/redis');
      await delCache('places:*');
      await delCache('cities:*');
      await delCache('countries:*');
    } catch(e) {}

    res.json(result.rows[0]);
  } catch (error) {
    logger.error('Update place error:', error);
    res.status(500).json({ error: 'Failed to update place' });
  }
});

// Admin: Delete place
router.delete('/:id', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    // Delete media files
    const mediaResult = await db.query(
      `SELECT url, thumbnail FROM place_media WHERE place_id = $1`,
      [id]
    );

    // Delete files in parallel for speed
    const unlinkPromises = [];
    for (const media of mediaResult.rows) {
      if (media.url) {
        unlinkPromises.push(fs.unlink(path.join(__dirname, '../../', media.url)).catch(() => {}));
      }
      if (media.thumbnail) {
        unlinkPromises.push(fs.unlink(path.join(__dirname, '../../', media.thumbnail)).catch(() => {}));
      }
    }
    await Promise.all(unlinkPromises);

    await db.query('DELETE FROM places WHERE id = $1', [id]);

    // Invalidate Redis cache
    try {
      const { delCache } = require('../config/redis');
      await delCache('places:*');
      await delCache('cities:*');
      await delCache('countries:*');
    } catch (e) {}

    res.json({ success: true });
  } catch (error) {
    logger.error('Delete place error:', error);
    res.status(500).json({ error: 'Failed to delete place' });
  }
});

// Admin: Upload cover image
router.post('/:id/cover', authMiddleware, moderatorMiddleware, upload.single('file'), async (req, res) => {
  try {
    const { id } = req.params;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // Delete old cover image file if exists
    try {
      const oldResult = await db.query('SELECT cover_image FROM places WHERE id = $1', [id]);
      if (oldResult.rows.length > 0 && oldResult.rows[0].cover_image) {
        const oldPath = path.join(__dirname, '../../', oldResult.rows[0].cover_image);
        await fs.unlink(oldPath).catch(() => {});
      }
    } catch(e) {}

    let url = `/uploads/${file.filename}`;

    // Сжимаем изображения (не видео)
    if (file.mimetype.startsWith('image/') && !file.mimetype.includes('gif')) {
      try {
        const compressedFilename = `compressed_${file.filename.replace(/\.[^.]+$/, '.jpg')}`;
        const compressedPath = path.join(uploadsDir, compressedFilename);

        await sharp(file.path)
          .rotate() // Авто-поворот по EXIF
          .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 85, progressive: true })
          .toFile(compressedPath);

        // Удаляем оригинал
        await fs.unlink(file.path).catch(() => {});

        url = `/uploads/${compressedFilename}`;
        logger.info(`Cover compressed: ${file.originalname} -> ${compressedFilename}`);
      } catch (compressError) {
        logger.error('Cover compression failed, using original:', compressError.message);
      }
    }

    const result = await db.query(
      `UPDATE places SET cover_image = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [url, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Place not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    logger.error('Upload cover error:', error);
    res.status(500).json({ error: 'Failed to upload cover' });
  }
});

// Admin: Reorder places
router.post('/reorder', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { items } = req.body;

    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      for (const item of items) {
        await client.query(
          'UPDATE places SET position = $1 WHERE id = $2',
          [item.position, item.id]
        );
      }

      await client.query('COMMIT');

      try {
        const { delCache } = require('../config/redis');
        await delCache('places:*');
        await delCache('cities:*');
        await delCache('countries:*');
      } catch(e) {}

      res.json({ success: true });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    logger.error('Reorder places error:', error);
    res.status(500).json({ error: 'Failed to reorder places' });
  }
});

// Admin: Reorder media for a place
router.post('/:id/media/reorder', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { items } = req.body;
    if (!items || !Array.isArray(items)) {
      return res.status(400).json({ error: 'Items array is required' });
    }

    const client = await db.getClient();
    try {
      await client.query('BEGIN');
      for (const item of items) {
        await client.query(
          'UPDATE place_media SET position = $1 WHERE id = $2 AND place_id = $3',
          [item.position, item.id, req.params.id]
        );
      }
      await client.query('COMMIT');

      try {
        const { delCache } = require('../config/redis');
        await delCache('places:*');
      } catch(e) {}

      const result = await db.query(
        'SELECT * FROM place_media WHERE place_id = $1 ORDER BY position ASC',
        [req.params.id]
      );
      res.json(result.rows);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    logger.error('Reorder media error:', error);
    res.status(500).json({ error: 'Failed to reorder media' });
  }
});

// Admin: Upload media
router.post('/:id/media', authMiddleware, moderatorMiddleware, upload.single('file'), async (req, res) => {
  try {
    const { id } = req.params;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // Определяем тип файла по mimetype и расширению
    const isVideo = file.mimetype.startsWith('video/') ||
                    /\.(mp4|mov|webm|avi|mkv|m4v|3gp|wmv|flv|mpeg|mpg)$/i.test(file.originalname);
    const type = isVideo ? 'video' : 'image';
    let url = `/uploads/${file.filename}`;
    let thumbnail = null;
    let filePath = file.path;

    // Обработка видео: сжатие + faststart + превью
    if (isVideo) {
      try {
        const compressedFilename = `compressed_${file.filename.replace(/\.[^.]+$/, '.mp4')}`;
        const compressedPath = path.join(uploadsDir, compressedFilename);
        const thumbFilename = `thumb_${file.filename.replace(/\.[^.]+$/, '.jpg')}`;
        const thumbPath = path.join(uploadsDir, thumbFilename);

        logger.info(`Processing video: ${file.originalname}`);

        // Сжимаем видео
        await processVideo(file.path, compressedPath);

        // Создаём превью из видео
        try {
          await createVideoThumbnail(compressedPath, thumbPath);
          thumbnail = `/uploads/${thumbFilename}`;
        } catch (thumbErr) {
          logger.error('Video thumbnail failed:', thumbErr.message);
        }

        // Удаляем оригинал
        await fs.unlink(file.path).catch(() => {});

        url = `/uploads/${compressedFilename}`;
        filePath = compressedPath;
        logger.info(`Video compressed: ${file.originalname} -> ${compressedFilename}`);
      } catch (videoError) {
        logger.error('Video processing failed, using original:', videoError.message);
        // Пробуем хотя бы создать превью из оригинала
        try {
          const thumbFilename = `thumb_${file.filename.replace(/\.[^.]+$/, '.jpg')}`;
          const thumbPath = path.join(uploadsDir, thumbFilename);
          await createVideoThumbnail(file.path, thumbPath);
          thumbnail = `/uploads/${thumbFilename}`;
        } catch (thumbErr) {
          logger.error('Original video thumbnail also failed:', thumbErr.message);
        }
      }
    }

    // Сжимаем изображения (не видео и не GIF)
    if (!isVideo && file.mimetype.startsWith('image/') && !file.mimetype.includes('gif')) {
      try {
        const compressedFilename = `compressed_${file.filename.replace(/\.[^.]+$/, '.jpg')}`;
        const compressedPath = path.join(uploadsDir, compressedFilename);

        await sharp(file.path)
          .rotate() // Авто-поворот по EXIF
          .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 85, progressive: true })
          .toFile(compressedPath);

        // Удаляем оригинал
        await fs.unlink(file.path).catch(() => {});

        url = `/uploads/${compressedFilename}`;
        filePath = compressedPath;
        logger.info(`Media compressed: ${file.originalname} -> ${compressedFilename}`);
      } catch (compressError) {
        logger.error('Media compression failed, using original:', compressError.message);
      }
    }

    // Create thumbnail only for images (not videos - they already have thumbnails)
    if (!isVideo && file.mimetype.startsWith('image/')) {
      try {
        const thumbFilename = `thumb_${path.basename(filePath).replace(/\.[^.]+$/, '.jpg')}`;
        const thumbPath = path.join(uploadsDir, thumbFilename);
        await sharp(filePath)
          .rotate() // Авто-поворот по EXIF
          .resize(400, 400, { fit: 'cover' })
          .jpeg({ quality: 80 })
          .toFile(thumbPath);
        thumbnail = `/uploads/${thumbFilename}`;
      } catch (thumbError) {
        logger.error('Thumbnail creation failed:', thumbError.message);
        // Continue without thumbnail
      }
    }

    // Get max position
    const posResult = await db.query(
      `SELECT COALESCE(MAX(position), 0) + 1 as next_pos FROM place_media WHERE place_id = $1`,
      [id]
    );

    const result = await db.query(
      `INSERT INTO place_media (place_id, type, url, thumbnail, position)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [id, type, url, thumbnail, posResult.rows[0].next_pos]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    logger.error('Upload media error:', error);
    res.status(500).json({ error: 'Failed to upload media' });
  }
});

// Admin: Delete media
router.delete('/media/:mediaId', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { mediaId } = req.params;

    const mediaResult = await db.query(
      `SELECT url, thumbnail FROM place_media WHERE id = $1`,
      [mediaId]
    );

    if (mediaResult.rows.length > 0) {
      const media = mediaResult.rows[0];
      try {
        if (media.url) {
          const filePath = path.join(__dirname, '../../', media.url);
          await fs.unlink(filePath).catch(() => {});
        }
        if (media.thumbnail) {
          const thumbPath = path.join(__dirname, '../../', media.thumbnail);
          await fs.unlink(thumbPath).catch(() => {});
        }
      } catch (e) {}
    }

    await db.query('DELETE FROM place_media WHERE id = $1', [mediaId]);

    res.json({ success: true });
  } catch (error) {
    logger.error('Delete media error:', error);
    res.status(500).json({ error: 'Failed to delete media' });
  }
});

// Admin: Add media by URL (for YouTube videos, etc.)
router.post('/:id/media-url', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { url, type, thumbnail } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'URL is required' });
    }

    const posResult = await db.query(
      `SELECT COALESCE(MAX(position), 0) + 1 as next_pos FROM place_media WHERE place_id = $1`,
      [id]
    );

    const result = await db.query(
      `INSERT INTO place_media (place_id, type, url, thumbnail, position)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, type || 'video', url, thumbnail || null, posResult.rows[0].next_pos]
    );

    res.json(result.rows[0]);
  } catch (error) {
    logger.error('Add media URL error:', error);
    res.status(500).json({ error: 'Failed to add media' });
  }
});

// Admin: Add link
router.post('/:id/links', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, url, icon } = req.body;

    const posResult = await db.query(
      `SELECT COALESCE(MAX(position), 0) + 1 as next_pos FROM place_links WHERE place_id = $1`,
      [id]
    );

    const result = await db.query(
      `INSERT INTO place_links (place_id, title, url, icon, position)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [id, title, url, icon, posResult.rows[0].next_pos]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    logger.error('Add link error:', error);
    res.status(500).json({ error: 'Failed to add link' });
  }
});

// Admin: Delete link
router.delete('/links/:linkId', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { linkId } = req.params;

    await db.query('DELETE FROM place_links WHERE id = $1', [linkId]);

    res.json({ success: true });
  } catch (error) {
    logger.error('Delete link error:', error);
    res.status(500).json({ error: 'Failed to delete link' });
  }
});

module.exports = router;
