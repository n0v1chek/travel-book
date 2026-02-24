const express = require('express');
const router = express.Router();
const multer = require('multer');
const XLSX = require('xlsx');
const db = require('../config/database');
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');

// Configure multer for Excel file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
        file.mimetype === 'application/vnd.ms-excel' ||
        file.originalname.endsWith('.xlsx') ||
        file.originalname.endsWith('.xls')) {
      cb(null, true);
    } else {
      cb(new Error('Only Excel files are allowed'));
    }
  }
});

// Helper: Get or create country
const getOrCreateCountry = async (client, name, flag = null) => {
  if (!name || !name.trim()) return null;

  const trimmedName = name.trim();

  // Try to find existing
  const existing = await client.query(
    `SELECT id FROM countries WHERE LOWER(name) = LOWER($1)`,
    [trimmedName]
  );

  if (existing.rows.length > 0) {
    return existing.rows[0].id;
  }

  // Create new
  const result = await client.query(
    `INSERT INTO countries (name, flag, position)
     VALUES ($1, $2, (SELECT COALESCE(MAX(position), 0) + 1 FROM countries))
     RETURNING id`,
    [trimmedName, flag]
  );

  return result.rows[0].id;
};

// Helper: Get or create city
const getOrCreateCity = async (client, countryId, name, nameEn = null) => {
  if (!name || !name.trim() || !countryId) return null;

  const trimmedName = name.trim();

  // Try to find existing
  const existing = await client.query(
    `SELECT id FROM cities WHERE country_id = $1 AND LOWER(name) = LOWER($2)`,
    [countryId, trimmedName]
  );

  if (existing.rows.length > 0) {
    return existing.rows[0].id;
  }

  // Create new
  const result = await client.query(
    `INSERT INTO cities (country_id, name, name_en, position)
     VALUES ($1, $2, $3, (SELECT COALESCE(MAX(position), 0) + 1 FROM cities WHERE country_id = $1))
     RETURNING id`,
    [countryId, trimmedName, nameEn?.trim() || null]
  );

  return result.rows[0].id;
};

// Helper: Get or create district
const getOrCreateDistrict = async (client, cityId, name, nameEn = null) => {
  if (!name || !name.trim() || !cityId) return null;

  const trimmedName = name.trim();

  // Try to find existing
  const existing = await client.query(
    `SELECT id FROM districts WHERE city_id = $1 AND LOWER(name) = LOWER($2)`,
    [cityId, trimmedName]
  );

  if (existing.rows.length > 0) {
    return existing.rows[0].id;
  }

  // Create new
  const result = await client.query(
    `INSERT INTO districts (city_id, name, name_en, position)
     VALUES ($1, $2, $3, (SELECT COALESCE(MAX(position), 0) + 1 FROM districts WHERE city_id = $1))
     RETURNING id`,
    [cityId, trimmedName, nameEn?.trim() || null]
  );

  return result.rows[0].id;
};

// Helper: Get or create category by name
const getOrCreateCategory = async (client, name) => {
  if (!name || !name.trim()) return null;

  const trimmedName = name.trim();

  // Try to find existing (active or inactive)
  const existing = await client.query(
    `SELECT id FROM categories WHERE LOWER(name) = LOWER($1)`,
    [trimmedName]
  );

  if (existing.rows.length > 0) {
    return existing.rows[0].id;
  }

  // Create new category
  const result = await client.query(
    `INSERT INTO categories (name, icon, color, position, is_active)
     VALUES ($1, '📍', '#6B7280', (SELECT COALESCE(MAX(position), 0) + 1 FROM categories), TRUE)
     RETURNING id`,
    [trimmedName]
  );

  return result.rows[0].id;
};

// Preview import (parse Excel without saving)
router.post('/preview', authMiddleware, adminMiddleware, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    if (data.length === 0) {
      return res.status(400).json({ error: 'Excel file is empty' });
    }

    // Get column headers
    const headers = Object.keys(data[0]);

    // Map expected columns (Russian and English variants)
    const columnMap = {
      country: ['Страна', 'Country', 'страна', 'country'],
      countryFlag: ['Флаг', 'Flag', 'флаг', 'flag', 'country_flag'],
      city: ['Город', 'City', 'город', 'city'],
      cityEn: ['Город EN', 'City EN', 'город en'],
      district: ['Район', 'District', 'район', 'district'],
      districtEn: ['Район EN', 'District EN', 'район en'],
      category: ['Категория', 'Category', 'категория', 'category'],
      name: ['Название', 'Name', 'название', 'name'],
      nameEn: ['Название EN', 'Name EN', 'название en'],
      nameLocal: ['Название местное', 'Name Local', 'название местное'],
      description: ['Описание', 'Description', 'описание', 'description'],
      address: ['Адрес', 'Address', 'адрес', 'address'],
      addressEn: ['Адрес EN', 'Address EN', 'адрес en'],
      addressLocal: ['Адрес местный', 'Address Local', 'адрес местный'],
      phone: ['Телефон', 'Phone', 'телефон', 'phone'],
      website: ['Сайт', 'Website', 'сайт', 'website'],
      coordinates: ['Координаты', 'Coordinates', 'координаты', 'coordinates'],
      priceRange: ['Цена', 'Price', 'цена', 'price'],
      workingHours: ['Часы работы', 'Working Hours', 'часы работы', 'working hours'],
      tips: ['Советы', 'Tips', 'советы', 'tips'],
      mediaUrls: ['Фото/Видео', 'Media', 'фото', 'видео', 'media', 'photos', 'videos', 'media_urls', 'cover_image']
    };

    // Find actual column names in the file
    const findColumn = (variants) => {
      for (const variant of variants) {
        if (headers.includes(variant)) return variant;
      }
      return null;
    };

    const columns = {};
    for (const [key, variants] of Object.entries(columnMap)) {
      columns[key] = findColumn(variants);
    }

    // Parse preview data
    const preview = data.slice(0, 10).map((row, index) => ({
      row: index + 2, // Excel row number (1-indexed + header)
      country: row[columns.country] || '',
      city: row[columns.city] || '',
      district: row[columns.district] || '',
      category: row[columns.category] || '',
      name: row[columns.name] || '',
      description: (row[columns.description] || '').substring(0, 100) + (row[columns.description]?.length > 100 ? '...' : ''),
    }));

    // Count unique entities
    const countries = new Set();
    const cities = new Set();
    const districts = new Set();

    data.forEach(row => {
      if (row[columns.country]) countries.add(row[columns.country]);
      if (row[columns.city]) cities.add(`${row[columns.country]}|${row[columns.city]}`);
      if (row[columns.district]) districts.add(`${row[columns.city]}|${row[columns.district]}`);
    });

    res.json({
      totalRows: data.length,
      columns: columns,
      foundColumns: headers,
      preview,
      summary: {
        countries: countries.size,
        cities: cities.size,
        districts: districts.size,
        places: data.length
      }
    });
  } catch (error) {
    console.error('Preview import error:', error);
    res.status(500).json({ error: 'Failed to parse Excel file: ' + error.message });
  }
});

// Execute import
router.post('/execute', authMiddleware, adminMiddleware, upload.single('file'), async (req, res) => {
  const client = await db.getClient();

  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    if (data.length === 0) {
      return res.status(400).json({ error: 'Excel file is empty' });
    }

    const headers = Object.keys(data[0]);

    // Column mapping
    const columnMap = {
      country: ['Страна', 'Country', 'страна', 'country'],
      countryFlag: ['Флаг', 'Flag', 'флаг', 'flag', 'country_flag'],
      city: ['Город', 'City', 'город', 'city'],
      cityEn: ['Город EN', 'City EN', 'город en'],
      district: ['Район', 'District', 'район', 'district'],
      districtEn: ['Район EN', 'District EN', 'район en'],
      category: ['Категория', 'Category', 'категория', 'category'],
      name: ['Название', 'Name', 'название', 'name'],
      nameEn: ['Название EN', 'Name EN', 'название en'],
      nameLocal: ['Название местное', 'Name Local', 'название местное'],
      description: ['Описание', 'Description', 'описание', 'description'],
      address: ['Адрес', 'Address', 'адрес', 'address'],
      addressEn: ['Адрес EN', 'Address EN', 'адрес en'],
      addressLocal: ['Адрес местный', 'Address Local', 'адрес местный'],
      phone: ['Телефон', 'Phone', 'телефон', 'phone'],
      website: ['Сайт', 'Website', 'сайт', 'website'],
      coordinates: ['Координаты', 'Coordinates', 'координаты', 'coordinates'],
      priceRange: ['Цена', 'Price', 'цена', 'price'],
      workingHours: ['Часы работы', 'Working Hours', 'часы работы', 'working hours'],
      tips: ['Советы', 'Tips', 'советы', 'tips'],
      mediaUrls: ['Фото/Видео', 'Media', 'фото', 'видео', 'media', 'photos', 'videos', 'media_urls', 'cover_image']
    };

    const findColumn = (variants) => {
      for (const variant of variants) {
        if (headers.includes(variant)) return variant;
      }
      return null;
    };

    const columns = {};
    for (const [key, variants] of Object.entries(columnMap)) {
      columns[key] = findColumn(variants);
    }

    await client.query('BEGIN');

    // Log detected columns for debugging
    console.log('[IMPORT] Detected columns:', JSON.stringify(columns));
    if (data.length > 0) {
      console.log('[IMPORT] First row keys:', Object.keys(data[0]));
      console.log('[IMPORT] First row district value:', JSON.stringify(data[0][columns.district]));
      console.log('[IMPORT] First row category value:', JSON.stringify(data[0][columns.category]));
    }

    const results = {
      created: { countries: 0, cities: 0, districts: 0, categories: 0, places: 0, media: 0 },
      skipped: 0,
      errors: []
    };

    // Cache for created/found entities
    const countryCache = new Map();
    const cityCache = new Map();
    const districtCache = new Map();
    const categoryCache = new Map();

    // Pre-load existing categories (all, not just active)
    const categoriesResult = await client.query('SELECT id, name FROM categories');
    categoriesResult.rows.forEach(cat => {
      categoryCache.set(cat.name.toLowerCase(), cat.id);
    });

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const rowNum = i + 2;

      try {
        const placeNameRu = row[columns.name]?.trim();
        const placeNameEn = row[columns.nameEn]?.trim();
        const placeName = placeNameEn || placeNameRu;
        if (!placeName) {
          results.errors.push({ row: rowNum, error: 'Missing place name (Название or Name EN required)' });
          results.skipped++;
          continue;
        }

        const countryName = row[columns.country]?.trim();
        const cityName = row[columns.city]?.trim();

        if (!countryName || !cityName) {
          results.errors.push({ row: rowNum, error: 'Missing country or city' });
          results.skipped++;
          continue;
        }

        // Savepoint per row — DB error in one row won't kill the entire transaction
        await client.query(`SAVEPOINT row_${i}`);

        // Get or create country
        let countryId = countryCache.get(countryName.toLowerCase());
        if (!countryId) {
          const existingCountry = await client.query(
            'SELECT id FROM countries WHERE LOWER(name) = LOWER($1)', [countryName]
          );
          if (existingCountry.rows.length > 0) {
            countryId = existingCountry.rows[0].id;
          } else {
            const newCountry = await client.query(
              `INSERT INTO countries (name, flag, position)
               VALUES ($1, $2, (SELECT COALESCE(MAX(position), 0) + 1 FROM countries))
               RETURNING id`,
              [countryName, row[columns.countryFlag]?.trim() || null]
            );
            countryId = newCountry.rows[0].id;
            results.created.countries++;
          }
          countryCache.set(countryName.toLowerCase(), countryId);
        }

        // Get or create city
        const cityKey = `${countryId}|${cityName.toLowerCase()}`;
        let cityId = cityCache.get(cityKey);
        if (!cityId) {
          const existingCity = await client.query(
            'SELECT id FROM cities WHERE country_id = $1 AND LOWER(name) = LOWER($2)',
            [countryId, cityName]
          );
          if (existingCity.rows.length > 0) {
            cityId = existingCity.rows[0].id;
          } else {
            const newCity = await client.query(
              `INSERT INTO cities (country_id, name, name_en, position)
               VALUES ($1, $2, $3, (SELECT COALESCE(MAX(position), 0) + 1 FROM cities WHERE country_id = $1))
               RETURNING id`,
              [countryId, cityName, row[columns.cityEn]?.trim() || null]
            );
            cityId = newCity.rows[0].id;
            results.created.cities++;
          }
          cityCache.set(cityKey, cityId);
        }

        // Get or create district (accept Russian OR English name)
        let districtId = null;
        const districtNameRu = row[columns.district]?.trim();
        const districtNameEn = row[columns.districtEn]?.trim();
        const districtName = districtNameEn || districtNameRu;
        if (districtName) {
          const districtKey = `${cityId}|${districtName.toLowerCase()}`;
          districtId = districtCache.get(districtKey);
          if (!districtId) {
            // Search by either name or name_en
            const existingDistrict = await client.query(
              'SELECT id FROM districts WHERE city_id = $1 AND (LOWER(name) = LOWER($2) OR LOWER(name_en) = LOWER($2))',
              [cityId, districtName]
            );
            if (existingDistrict.rows.length > 0) {
              districtId = existingDistrict.rows[0].id;
            } else {
              const newDistrict = await client.query(
                `INSERT INTO districts (city_id, name, name_en, position)
                 VALUES ($1, $2, $3, (SELECT COALESCE(MAX(position), 0) + 1 FROM districts WHERE city_id = $1))
                 RETURNING id`,
                [cityId, districtName, districtNameRu || null]
              );
              districtId = newDistrict.rows[0].id;
              results.created.districts++;
            }
            districtCache.set(districtKey, districtId);
          }
        }

        // Get or create category
        let categoryId = null;
        const categoryName = row[columns.category]?.trim();
        if (categoryName) {
          categoryId = categoryCache.get(categoryName.toLowerCase());
          if (!categoryId) {
            const existingCat = await client.query(
              'SELECT id FROM categories WHERE LOWER(name) = LOWER($1)',
              [categoryName]
            );
            if (existingCat.rows.length > 0) {
              categoryId = existingCat.rows[0].id;
            } else {
              const newCat = await client.query(
                `INSERT INTO categories (name, icon, color, position, is_active)
                 VALUES ($1, NULL, NULL, (SELECT COALESCE(MAX(position), 0) + 1 FROM categories), TRUE)
                 RETURNING id`,
                [categoryName]
              );
              categoryId = newCat.rows[0].id;
              results.created.categories = (results.created.categories || 0) + 1;
            }
            categoryCache.set(categoryName.toLowerCase(), categoryId);
          }
        }

        // Clean dash/placeholder values
        const cleanVal = (v) => {
          if (!v) return null;
          const s = typeof v === 'string' ? v.trim() : String(v).trim();
          if (!s || s === '-' || s === '—' || s === '–' || s === 'n/a' || s === 'N/A') return null;
          return s;
        };

        // Prepare all field values
        const finalName = cleanVal(placeNameRu) || cleanVal(placeNameEn);
        const rawNameEn = cleanVal(placeNameEn);
        const finalNameEn = (rawNameEn && rawNameEn !== finalName) ? rawNameEn : null;
        const finalNameLocal = cleanVal(row[columns.nameLocal]);
        const finalNameLocalClean = (finalNameLocal && finalNameLocal !== finalName) ? finalNameLocal : null;
        const finalDesc = cleanVal(row[columns.description]);
        const rawAddress = cleanVal(row[columns.address]);
        const rawAddressEn = cleanVal(row[columns.addressEn]);
        const rawAddressLocal = cleanVal(row[columns.addressLocal]);
        // Deduplicate addresses: don't store same value in multiple fields
        const finalAddress = rawAddress || null;
        const finalAddressEn = (rawAddressEn && rawAddressEn !== finalAddress) ? rawAddressEn : ((!finalAddress && rawAddressEn) ? rawAddressEn : null);
        // If no Russian address but EN exists, put EN into address_en only (not into address)
        const finalAddressLocal = (rawAddressLocal && rawAddressLocal !== finalAddress && rawAddressLocal !== rawAddressEn) ? rawAddressLocal : null;
        const finalPhone = cleanVal(row[columns.phone]?.toString());
        const finalWebsite = cleanVal(row[columns.website]);
        const finalCoordinates = cleanVal(row[columns.coordinates]);
        const finalPriceRange = cleanVal(row[columns.priceRange]);
        const finalWorkingHours = cleanVal(row[columns.workingHours]);
        const finalTips = cleanVal(row[columns.tips]);

        // Check if place already exists (same name in same city AND same district)
        const placeLookupName = placeNameEn || placeNameRu;
        let existingPlace;
        if (districtId) {
          // If district specified — duplicate only if same name + same district
          existingPlace = await client.query(
            'SELECT id FROM places WHERE city_id = $1 AND district_id = $2 AND (LOWER(name) = LOWER($3) OR LOWER(name_en) = LOWER($3))',
            [cityId, districtId, placeLookupName]
          );
        } else {
          // No district — check by name only (backwards compatible)
          existingPlace = await client.query(
            'SELECT id FROM places WHERE city_id = $1 AND (LOWER(name) = LOWER($2) OR LOWER(name_en) = LOWER($2))',
            [cityId, placeLookupName]
          );
        }

        let placeId;
        if (existingPlace.rows.length > 0) {
          // Update existing place — all fields
          placeId = existingPlace.rows[0].id;
          await client.query(
            `UPDATE places SET
              district_id = COALESCE($1, district_id),
              category_id = COALESCE($2, category_id),
              name = COALESCE($4, name),
              name_en = COALESCE($5, name_en),
              name_local = COALESCE($6, name_local),
              description = COALESCE($7, description),
              address = COALESCE($8, address),
              address_en = COALESCE($9, address_en),
              address_local = COALESCE($10, address_local),
              phone = COALESCE($11, phone),
              website = COALESCE($12, website),
              coordinates = COALESCE($13, coordinates),
              price_range = COALESCE($14, price_range),
              working_hours = COALESCE($15, working_hours),
              tips = COALESCE($16, tips),
              updated_at = NOW()
            WHERE id = $3`,
            [
              districtId, categoryId, placeId,
              finalName,
              finalNameEn,
              finalNameLocalClean,
              finalDesc,
              finalAddress,
              finalAddressEn,
              finalAddressLocal,
              finalPhone,
              finalWebsite,
              finalCoordinates,
              finalPriceRange,
              finalWorkingHours,
              finalTips
            ]
          );
          results.skipped++;
        } else {
          // Create new place
          const placeResult = await client.query(
            `INSERT INTO places (
              city_id, category_id, district_id,
              name, name_en, name_local, description,
              address, address_en, address_local,
              phone, website, coordinates,
              price_range, working_hours, tips,
              position
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
              (SELECT COALESCE(MAX(position), 0) + 1 FROM places WHERE city_id = $1))
            RETURNING id`,
            [
              cityId,
              categoryId,
              districtId,
              finalName,
              finalNameEn,
              finalNameLocalClean,
              finalDesc,
              finalAddress,
              finalAddressEn,
              finalAddressLocal,
              finalPhone,
              finalWebsite,
              finalCoordinates,
              finalPriceRange,
              finalWorkingHours,
              finalTips
            ]
          );
          placeId = placeResult.rows[0].id;
          results.created.places++;
        }

        // Handle media URLs (comma or newline separated)
        const mediaUrls = row[columns.mediaUrls]?.trim();
        if (mediaUrls) {
          const urls = mediaUrls.split(/[,\n]+/).map(u => u.trim()).filter(u => u);
          let mediaPosition = 1;

          for (const url of urls) {
            if (url.startsWith('http')) {
              const isVideo = url.includes('youtube.com') || url.includes('youtu.be') ||
                             url.includes('vimeo.com') || url.endsWith('.mp4');

              await client.query(
                `INSERT INTO place_media (place_id, type, url, position)
                 VALUES ($1, $2, $3, $4)`,
                [placeId, isVideo ? 'video' : 'image', url, mediaPosition++]
              );
              results.created.media++;
            }
          }
        }

      } catch (rowError) {
        // Rollback to savepoint so next rows can still proceed
        await client.query(`ROLLBACK TO SAVEPOINT row_${i}`).catch(() => {});
        results.errors.push({ row: rowNum, error: rowError.message });
        results.skipped++;
      }
    }

    await client.query('COMMIT');

    // Invalidate Redis cache after import
    try {
      const { delCache } = require("../config/redis");
      await delCache('places:*');
      await delCache('cities:*');
      await delCache('countries:*');
      await delCache('districts:*');
      await delCache('categories:*');
    } catch (e) {}

    res.json({
      success: true,
      results
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Import error:', error);
    res.status(500).json({ error: 'Import failed: ' + error.message });
  } finally {
    client.release();
  }
});

// Download template
router.get('/template', authMiddleware, adminMiddleware, (req, res) => {
  const wb = XLSX.utils.book_new();

  const templateData = [
    {
      'Страна': 'Китай',
      'Флаг': '🇨🇳',
      'Город': 'Пекин',
      'Город EN': 'Beijing',
      'Район': 'Дунчэн',
      'Район EN': 'Dongcheng',
      'Категория': 'Рестораны',
      'Название': 'Ресторан Пекинская утка',
      'Название EN': 'Peking Duck Restaurant',
      'Название местное': '北京烤鸭店',
      'Описание': 'Лучший ресторан пекинской утки в городе',
      'Адрес': 'ул. Ванфуцзин, 12',
      'Адрес EN': '12 Wangfujing Street',
      'Адрес местный': '王府井大街12号',
      'Телефон': '+86 10 1234 5678',
      'Сайт': 'https://example.com',
      'Координаты': '39.9042,116.4074',
      'Цена': '$$',
      'Часы работы': 'Пн-Вс: 10:00-22:00',
      'Советы': 'Бронируйте заранее',
      'Фото/Видео': 'https://example.com/photo1.jpg, https://example.com/photo2.jpg'
    }
  ];

  const ws = XLSX.utils.json_to_sheet(templateData);

  // Set column widths
  ws['!cols'] = [
    { width: 12 }, // Страна
    { width: 6 },  // Флаг
    { width: 12 }, // Город
    { width: 12 }, // Город EN
    { width: 12 }, // Район
    { width: 12 }, // Район EN
    { width: 12 }, // Категория
    { width: 25 }, // Название
    { width: 25 }, // Название EN
    { width: 20 }, // Название местное
    { width: 40 }, // Описание
    { width: 25 }, // Адрес
    { width: 25 }, // Адрес EN
    { width: 20 }, // Адрес местный
    { width: 15 }, // Телефон
    { width: 25 }, // Сайт
    { width: 20 }, // Координаты
    { width: 8 },  // Цена
    { width: 20 }, // Часы работы
    { width: 25 }, // Советы
    { width: 50 }, // Фото/Видео
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Места');

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Disposition', "attachment; filename=\"import_template.xlsx\"; filename*=UTF-8''import_template.xlsx");
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Length', buffer.length);
  res.end(buffer);
});

module.exports = router;
