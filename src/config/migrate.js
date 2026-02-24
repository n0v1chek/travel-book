require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const migrate = async () => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Users table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        telegram_id BIGINT UNIQUE NOT NULL,
        username VARCHAR(255),
        first_name VARCHAR(255),
        last_name VARCHAR(255),
        language_code VARCHAR(10),
        is_premium BOOLEAN DEFAULT FALSE,
        allows_write_to_pm BOOLEAN DEFAULT TRUE,
        photo_url VARCHAR(500),
        is_admin BOOLEAN DEFAULT FALSE,
        last_activity_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Add new columns to existing users table (if they don't exist)
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE users ADD COLUMN IF NOT EXISTS language_code VARCHAR(10);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS is_premium BOOLEAN DEFAULT FALSE;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS allows_write_to_pm BOOLEAN DEFAULT TRUE;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_url VARCHAR(500);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
      EXCEPTION WHEN others THEN NULL;
      END $$;
    `);

    // Subscription tiers table
    await client.query(`
      CREATE TABLE IF NOT EXISTS subscription_tiers (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        code VARCHAR(50) UNIQUE NOT NULL,
        price DECIMAL(10,2) NOT NULL,
        days INTEGER NOT NULL,
        has_vip_access BOOLEAN DEFAULT FALSE,
        description TEXT,
        features JSONB,
        is_active BOOLEAN DEFAULT TRUE,
        position INTEGER DEFAULT 0
      );
    `);

    // Insert default tiers if not exist
    await client.query(`
      INSERT INTO subscription_tiers (name, code, price, days, has_vip_access, position, description) VALUES
        ('3 месяца', 'tier_1', 1990, 90, FALSE, 1, 'Базовый доступ на 3 месяца'),
        ('1 год', 'tier_2', 2990, 365, FALSE, 2, 'Полный доступ на год'),
        ('1 год + VIP', 'tier_3', 3990, 365, TRUE, 3, 'Полный доступ + VIP категории')
      ON CONFLICT (code) DO NOTHING;
    `);

    // Subscriptions table
    await client.query(`
      CREATE TABLE IF NOT EXISTS subscriptions (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        tier_id INTEGER REFERENCES subscription_tiers(id),
        starts_at TIMESTAMP NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        payment_id VARCHAR(255),
        amount DECIMAL(10, 2),
        status VARCHAR(50) DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Add tier_id to existing subscriptions table if column doesn't exist
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS tier_id INTEGER REFERENCES subscription_tiers(id);
      EXCEPTION WHEN others THEN NULL;
      END $$;
    `);

    // Countries table
    await client.query(`
      CREATE TABLE IF NOT EXISTS countries (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        name_en VARCHAR(255),
        flag VARCHAR(10),
        cover_image VARCHAR(500),
        description TEXT,
        position INTEGER DEFAULT 0,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Cities table
    await client.query(`
      CREATE TABLE IF NOT EXISTS cities (
        id SERIAL PRIMARY KEY,
        country_id INTEGER REFERENCES countries(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        name_en VARCHAR(255),
        cover_image VARCHAR(500),
        description TEXT,
        position INTEGER DEFAULT 0,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Categories table
    await client.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        icon VARCHAR(50),
        color VARCHAR(20),
        position INTEGER DEFAULT 0,
        is_active BOOLEAN DEFAULT TRUE,
        is_vip BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Add is_vip to existing categories table if column doesn't exist
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE categories ADD COLUMN IF NOT EXISTS is_vip BOOLEAN DEFAULT FALSE;
      EXCEPTION WHEN others THEN NULL;
      END $$;
    `);

    // Places table
    await client.query(`
      CREATE TABLE IF NOT EXISTS places (
        id SERIAL PRIMARY KEY,
        city_id INTEGER REFERENCES cities(id) ON DELETE CASCADE,
        category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        address VARCHAR(500),
        coordinates VARCHAR(100),
        website VARCHAR(500),
        phone VARCHAR(100),
        price_range VARCHAR(50),
        working_hours TEXT,
        tips TEXT,
        position INTEGER DEFAULT 0,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Place media (photos, videos)
    await client.query(`
      CREATE TABLE IF NOT EXISTS place_media (
        id SERIAL PRIMARY KEY,
        place_id INTEGER REFERENCES places(id) ON DELETE CASCADE,
        type VARCHAR(20) NOT NULL,
        url VARCHAR(500) NOT NULL,
        thumbnail VARCHAR(500),
        position INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Place links
    await client.query(`
      CREATE TABLE IF NOT EXISTS place_links (
        id SERIAL PRIMARY KEY,
        place_id INTEGER REFERENCES places(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        url VARCHAR(500) NOT NULL,
        icon VARCHAR(50),
        position INTEGER DEFAULT 0
      );
    `);

    // Payments log
    await client.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        payment_id VARCHAR(255) UNIQUE,
        amount DECIMAL(10, 2),
        currency VARCHAR(10) DEFAULT 'RUB',
        status VARCHAR(50),
        payment_method VARCHAR(100),
        metadata JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // User favorites
    await client.query(`
      CREATE TABLE IF NOT EXISTS favorites (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        place_id INTEGER REFERENCES places(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, place_id)
      );
    `);

    // Notifications table
    await client.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        message TEXT NOT NULL,
        user_ids JSONB,
        status VARCHAR(50) DEFAULT 'pending',
        sent_count INTEGER DEFAULT 0,
        failed_count INTEGER DEFAULT 0,
        sent_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create indexes
    await client.query(`CREATE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_subscriptions_expires ON subscriptions(expires_at);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_places_city ON places(city_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_places_category ON places(category_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_place_media_place ON place_media(place_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_notifications_status ON notifications(status);`);

    // Insert default categories
    await client.query(`
      INSERT INTO categories (name, icon, color, position) VALUES
        ('Инфо', '📋', '#3B82F6', 1),
        ('Еда', '🍽️', '#EF4444', 2),
        ('Отели', '🏨', '#8B5CF6', 3),
        ('Достопримечательности', '🏛️', '#F59E0B', 4),
        ('Музеи и выставки', '🎨', '#EC4899', 5),
        ('Развлечения', '🎭', '#10B981', 6),
        ('Покупки', '🛍️', '#6366F1', 7),
        ('SPA', '💆', '#14B8A6', 8),
        ('Транспорт', '🚇', '#64748B', 9),
        ('Ночная жизнь', '🌙', '#7C3AED', 10)
      ON CONFLICT DO NOTHING;
    `);

    await client.query('COMMIT');
    console.log('Migration completed successfully!');

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
};

migrate();
