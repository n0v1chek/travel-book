require('dotenv').config({ path: __dirname + '/../.env' });
const logger = require('./config/logger');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const authRoutes = require('./routes/auth');
const countriesRoutes = require('./routes/countries');
const citiesRoutes = require('./routes/cities');
const categoriesRoutes = require('./routes/categories');
const placesRoutes = require('./routes/places');
const adminRoutes = require('./routes/admin');
const paymentRoutes = require('./routes/payment');
const statsRoutes = require('./routes/stats');
const notificationsRoutes = require('./routes/notifications');
const importRoutes = require('./routes/import');
const supportRoutes = require('./routes/support');

const app = express();
const PORT = process.env.PORT || 3001;

// Trust proxy (для корректной работы rate limit за nginx)
app.set('trust proxy', 1);

// Security: Helmet с настройками
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false, // Отключаем для Mini App
}));

// Security: CORS
const allowedOrigins = [
  process.env.WEBAPP_URL,
  'https://n8nnet.ru',
  'https://web.telegram.org',
  'https://telegram.org'
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Разрешаем запросы без origin (мобильные приложения, curl)
    if (!origin) return callback(null, true);
    // Разрешаем Telegram домены и наш домен
    if (allowedOrigins.some(allowed => origin.includes(allowed.replace('https://', '')) || origin.includes('telegram'))) {
      return callback(null, true);
    }
    callback(null, true); // Временно разрешаем все для отладки
  },
  credentials: true,
}));

// Security: Rate Limiting - общий лимит
const generalLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 минута
  max: 300, // 100 запросов в минуту
  message: { error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Пропускаем webhooks
    return req.path.includes('/webhook');
  },
});

// Security: Rate Limiting - строгий лимит для auth/payment
const strictLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 минута
  max: 50, // 20 запросов в минуту
  message: { error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Security: Защита от подозрительных запросов (phpunit, eval-stdin и т.д.)
const securityFilter = (req, res, next) => {
  const suspiciousPatterns = [
    /phpunit/i,
    /eval-stdin/i,
    /\.php$/i,
    /\.asp$/i,
    /\.aspx$/i,
    /\.jsp$/i,
    /wp-admin/i,
    /wp-login/i,
    /\.env$/i,
    /\.git/i,
    /\.htaccess/i,
  ];
  
  const fullPath = req.path + (req.originalUrl.includes('?') ? '?' + req.originalUrl.split('?')[1] : '');
  
  if (suspiciousPatterns.some(pattern => pattern.test(fullPath))) {
    logger.warn(`[SECURITY] Blocked suspicious request: ${req.ip} -> ${req.method} ${req.originalUrl}`);
    return res.status(404).json({ error: 'Not found' });
  }
  next();
};

app.use(securityFilter);
app.use(generalLimiter);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static files for uploads
app.use('/uploads', express.static(path.join(__dirname, '../uploads'), {
  maxAge: '7d', // Кэширование на 7 дней
}));

// Request logging (сокращённый для production)
if (process.env.NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    logger.info(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    next();
  });
} else {
  // В production логируем только ошибки
  app.use((req, res, next) => {
    res.on('finish', () => {
      if (res.statusCode >= 400) {
        logger.info(`[${new Date().toISOString()}] ${req.method} ${req.path} - ${res.statusCode}`);
      }
    });
    next();
  });
}

// Routes с rate limiting для чувствительных эндпоинтов
app.use('/api/auth', strictLimiter, authRoutes);
app.use('/api/countries', countriesRoutes);
app.use('/api/cities', citiesRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/places', placesRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/payment', strictLimiter, paymentRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/import', importRoutes);
app.use('/api/support', supportRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Error handler
app.use((err, req, res, next) => {
  logger.error(`[ERROR] ${err.stack}`);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
  logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
});
