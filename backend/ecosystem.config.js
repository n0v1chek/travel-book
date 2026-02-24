module.exports = {
  apps: [
    {
      name: 'travel-backend',
      script: 'src/index.js',
      instances: 'max',  // Использовать все CPU
      exec_mode: 'cluster',
      watch: false,
      max_memory_restart: '300M',  // Перезапуск при утечке памяти
      env: {
        NODE_ENV: 'production',
        PORT: 3001
      },
      // Автоматический перезапуск при падении
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      // Логирование
      error_file: '/var/log/travel-backend-error.log',
      out_file: '/var/log/travel-backend-out.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      // Graceful shutdown
      kill_timeout: 5000,
      wait_ready: true,
      listen_timeout: 10000,
    },
    {
      name: 'travel-bot',
      script: 'bot/src/index.js',
      cwd: '/root/travel-book-bot',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '200M',
      env: {
        NODE_ENV: 'production'
      },
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      error_file: '/var/log/travel-bot-error.log',
      out_file: '/var/log/travel-bot-out.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    }
  ]
};
