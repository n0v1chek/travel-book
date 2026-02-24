const redis = require('redis');

const client = redis.createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379'
});

client.on('error', (err) => console.error('Redis error:', err));
client.on('connect', () => console.log('Redis connected'));

// Подключаемся при старте
client.connect().catch(console.error);

// Кэширование с TTL
const cache = {
  async get(key) {
    try {
      const data = await client.get(key);
      return data ? JSON.parse(data) : null;
    } catch (e) {
      console.error('Redis get error:', e);
      return null;
    }
  },
  
  async set(key, value, ttlSeconds = 300) {
    try {
      await client.setEx(key, ttlSeconds, JSON.stringify(value));
    } catch (e) {
      console.error('Redis set error:', e);
    }
  },
  
  async del(pattern) {
    try {
      const keys = await client.keys(pattern);
      if (keys.length > 0) {
        await client.del(keys);
      }
    } catch (e) {
      console.error('Redis del error:', e);
    }
  },
  
  async flush() {
    try {
      await client.flushDb();
    } catch (e) {
      console.error('Redis flush error:', e);
    }
  }
};

module.exports = { client, cache };
