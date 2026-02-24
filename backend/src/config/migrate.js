require('dotenv').config({ path: __dirname + '/../../.env' });
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const migrate = async () => {
  const client = await pool.connect();

  try {
    console.log('Starting migration...');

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
        is_admin BOOLEAN DEFAULT FALSE,
        is_moderator BOOLEAN DEFAULT FALSE,
        allows_write_to_pm BOOLEAN DEFAULT TRUE,
        last_activity_at TIMESTAMP DEFAULT NOW(),
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('✓ Users table');

    // Subscriptions table
    await client.query(`
      CREATE TABLE IF NOT EXISTS subscriptions (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        tier_id INTEGER,
        starts_at TIMESTAMP NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        payment_id VARCHAR(255),
        amount DECIMAL(10, 2),
        status VARCHAR(50) DEFAULT 'active',
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('✓ Subscriptions table');

    // Add tier_id column if not exists
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS tier_id INTEGER;
      EXCEPTION WHEN duplicate_column THEN NULL;
      END $$;
    `);
    console.log('✓ Subscriptions tier_id column');

    // Payments table
    await client.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        payment_id VARCHAR(255) UNIQUE NOT NULL,
        amount DECIMAL(10, 2) NOT NULL,
        currency VARCHAR(10) DEFAULT 'RUB',
        status VARCHAR(50) NOT NULL,
        payment_method VARCHAR(50),
        provider VARCHAR(50),
        tier_id INTEGER,
        metadata JSONB,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('✓ Payments table');

    // Add tier_id column to payments if not exists
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS tier_id INTEGER;
      EXCEPTION WHEN duplicate_column THEN NULL;
      END $$;
    `);
    console.log('✓ Payments tier_id column');

    // Countries table
    await client.query(`
      CREATE TABLE IF NOT EXISTS countries (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        name_en VARCHAR(255),
        flag VARCHAR(10),
        code VARCHAR(10),
        description TEXT,
        cover_image VARCHAR(500),
        is_active BOOLEAN DEFAULT TRUE,
        position INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('✓ Countries table');

    // Cities table
    await client.query(`
      CREATE TABLE IF NOT EXISTS cities (
        id SERIAL PRIMARY KEY,
        country_id INTEGER REFERENCES countries(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        name_en VARCHAR(255),
        description TEXT,
        cover_image VARCHAR(500),
        is_active BOOLEAN DEFAULT TRUE,
        position INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('✓ Cities table');

    // Categories table
    await client.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        icon VARCHAR(50),
        color VARCHAR(20),
        is_vip BOOLEAN DEFAULT FALSE,
        is_active BOOLEAN DEFAULT TRUE,
        position INTEGER DEFAULT 0
      )
    `);
    console.log('✓ Categories table');

    // Add is_vip column to categories if not exists
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE categories ADD COLUMN IF NOT EXISTS is_vip BOOLEAN DEFAULT FALSE;
      EXCEPTION WHEN duplicate_column THEN NULL;
      END $$;
    `);
    console.log('✓ Categories is_vip column');

    // Places table
    await client.query(`
      CREATE TABLE IF NOT EXISTS places (
        id SERIAL PRIMARY KEY,
        city_id INTEGER REFERENCES cities(id) ON DELETE CASCADE,
        category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
        name VARCHAR(255) NOT NULL,
        name_en VARCHAR(255),
        description TEXT,
        address VARCHAR(500),
        latitude DECIMAL(10, 8),
        longitude DECIMAL(11, 8),
        phone VARCHAR(50),
        website VARCHAR(500),
        price_range VARCHAR(50),
        rating DECIMAL(2, 1),
        is_active BOOLEAN DEFAULT TRUE,
        position INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('✓ Places table');

    // Place media table
    await client.query(`
      CREATE TABLE IF NOT EXISTS place_media (
        id SERIAL PRIMARY KEY,
        place_id INTEGER REFERENCES places(id) ON DELETE CASCADE,
        type VARCHAR(50) NOT NULL,
        url VARCHAR(500) NOT NULL,
        thumbnail VARCHAR(500),
        position INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('✓ Place media table');

    // Place links table
    await client.query(`
      CREATE TABLE IF NOT EXISTS place_links (
        id SERIAL PRIMARY KEY,
        place_id INTEGER REFERENCES places(id) ON DELETE CASCADE,
        type VARCHAR(50) NOT NULL,
        title VARCHAR(255),
        url VARCHAR(500) NOT NULL,
        position INTEGER DEFAULT 0
      )
    `);
    console.log('✓ Place links table');

    // Favorites table
    await client.query(`
      CREATE TABLE IF NOT EXISTS favorites (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        place_id INTEGER REFERENCES places(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, place_id)
      )
    `);
    console.log('✓ Favorites table');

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
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('✓ Notifications table');

    // Subscription tiers table
    await client.query(`
      CREATE TABLE IF NOT EXISTS subscription_tiers (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        code VARCHAR(50) UNIQUE NOT NULL,
        price DECIMAL(10, 2) NOT NULL,
        days INTEGER NOT NULL,
        has_vip_access BOOLEAN DEFAULT FALSE,
        description TEXT,
        features JSONB,
        is_active BOOLEAN DEFAULT TRUE,
        position INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    console.log('✓ Subscription tiers table');

    // Insert default tiers if not exist
    const tiersExist = await client.query('SELECT COUNT(*) FROM subscription_tiers');
    if (parseInt(tiersExist.rows[0].count) === 0) {
      await client.query(`
        INSERT INTO subscription_tiers (name, code, price, days, has_vip_access, position, features) VALUES
        ('3 месяца', 'tier_1', 1990, 90, FALSE, 1, '{features: [Все страны и города, Все категории мест, Избранное]}'::jsonb),
        ('1 год', 'tier_2', 2990, 365, FALSE, 2, '{features: [Все страны и города, Все категории мест, Избранное, Приоритетная поддержка]}'::jsonb),
        ('1 год + VIP', 'tier_3', 3990, 365, TRUE, 3, '{features: [Все страны и города, ВСЕ категории включая VIP, Избранное, Приоритетная поддержка, Эксклюзивные места]}'::jsonb)
      `);
      console.log('✓ Default tiers inserted');
    } else {
      console.log('✓ Tiers already exist');
    }

    // Add foreign key constraint for tier_id in subscriptions
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE subscriptions
        ADD CONSTRAINT fk_subscriptions_tier
        FOREIGN KEY (tier_id) REFERENCES subscription_tiers(id);
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `);
    console.log('✓ Subscriptions tier FK');

    // Create indexes
    await client.query(`CREATE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_subscriptions_expires ON subscriptions(expires_at)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_places_city_id ON places(city_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_places_category_id ON places(category_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_favorites_user_id ON favorites(user_id)`);
    console.log('✓ Indexes created');

    console.log('\n✅ Migration completed successfully!');

  } catch (error) {
    console.error('Migration error:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
};

migrate().catch(console.error);
