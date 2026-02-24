module.exports = {
  apps: [
    {
      name: 'travel-backend',
      script: './backend/src/index.js',
      cwd: '/root/travel-book-bot',
      instances: 2,           // Кластер из 2 инстансов
      exec_mode: 'cluster',   // Кластерный режим для нагрузки
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
        PORT: 3001
      },
      // Автоматический перезапуск при падении
      autorestart: true,
      watch: false,
      max_restarts: 10,
      restart_delay: 1000,
      // Логирование
      error_file: '/root/.pm2/logs/travel-backend-error.log',
      out_file: '/root/.pm2/logs/travel-backend-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
    },
    {
      name: 'travel-bot',
      script: './bot/src/index.js',
      cwd: '/root/travel-book-bot',
      instances: 1,           // Только 1 инстанс для polling
      exec_mode: 'fork',      // Fork режим для бота
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production'
      },
      autorestart: true,
      watch: false,
      max_restarts: 10,
      restart_delay: 3000,    // 3 секунды между перезапусками бота
      // Логирование
      error_file: '/root/.pm2/logs/travel-bot-error.log',
      out_file: '/root/.pm2/logs/travel-bot-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    }
  ]
};
