const { Pool } = require('pg');

// Оптимизированный пул соединений
// При cluster mode (2 инстанса) = 30 соединений max, плюс бот ~10 = 40 из 100
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 15,                      // Максимум соединений на инстанс
  min: 2,                       // Минимум соединений в пуле (для быстрого старта)
  idleTimeoutMillis: 30000,     // 30 секунд idle timeout
  connectionTimeoutMillis: 5000, // 5 секунд на подключение
  allowExitOnIdle: false,
});

pool.on('error', (err) => {
  console.error('Database pool error:', err);
});

// Логируем только при первом подключении
let connected = false;
pool.on('connect', () => {
  if (!connected) {
    console.log('Database pool initialized');
    connected = true;
  }
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  getClient: () => pool.connect(),
  pool,
};
