require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const addModerator = async () => {
  try {
    // Add is_moderator column if not exists
    await pool.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_moderator BOOLEAN DEFAULT FALSE;
    `);
    console.log('Added is_moderator column to users table');
    
    // Create index for faster queries
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_users_is_moderator ON users(is_moderator);
    `);
    console.log('Created index for is_moderator');
    
  } catch (error) {
    console.error('Migration failed:', error);
  } finally {
    await pool.end();
  }
};

addModerator();
