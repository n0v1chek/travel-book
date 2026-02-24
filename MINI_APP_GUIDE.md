# Telegram Mini Apps - Полное руководство

## Что такое Mini App (Мини-приложение)?

**Telegram Mini App** (ранее известные как Web Apps) — это веб-приложения, которые работают прямо внутри Telegram без необходимости переключаться на браузер или устанавливать отдельное приложение.

По сути, это полноценные веб-сайты, встроенные в интерфейс Telegram. Пользователь нажимает кнопку в боте → открывается ваше приложение на весь экран → работает как обычное мобильное приложение.

---

## Как это работает?

### Архитектура

```
┌─────────────────────────────────────────┐
│           Telegram App                   │
│  ┌───────────────────────────────────┐  │
│  │         WebView (Mini App)         │  │
│  │  ┌─────────────────────────────┐  │  │
│  │  │    Ваше React/Vue/HTML      │  │  │
│  │  │      приложение             │  │  │
│  │  └─────────────────────────────┘  │  │
│  │              ↓ API                │  │
│  │     Ваш Backend сервер            │  │
│  └───────────────────────────────────┘  │
└─────────────────────────────────────────┘
```

### Технический процесс

1. **Пользователь нажимает кнопку** в Telegram боте
2. **Telegram открывает WebView** с вашим URL (HTTPS обязателен!)
3. **Telegram передаёт данные** о пользователе через `window.Telegram.WebApp.initData`
4. **Ваше приложение** отправляет эти данные на backend для авторизации
5. **Backend проверяет подпись** данных (защита от подделки)
6. **Пользователь работает** с полноценным веб-интерфейсом

### Передача данных пользователя

Когда Mini App открывается, Telegram автоматически передаёт:

```javascript
window.Telegram.WebApp.initDataUnsafe = {
  user: {
    id: 123456789,           // Telegram ID пользователя
    first_name: "Иван",
    last_name: "Петров",
    username: "ivanpetrov",
    language_code: "ru"
  },
  auth_date: 1705412345,     // Время авторизации
  hash: "abc123..."          // Подпись для проверки на сервере
}
```

Backend ОБЯЗАН проверять эту подпись, чтобы никто не мог подделать данные пользователя.

---

## Преимущества Mini Apps

### 1. Нативный опыт без установки

| Обычное приложение | Mini App |
|--------------------|----------|
| Скачать из App Store/Google Play | Нажать одну кнопку |
| Занимает место на телефоне | Ничего не устанавливается |
| Нужно регистрироваться | Авторизация автоматическая |
| Обновления через магазин | Всегда актуальная версия |

### 2. Автоматическая авторизация

Пользователю **НЕ НУЖНО**:
- Регистрироваться
- Вводить email/пароль
- Подтверждать телефон
- Запоминать логины

Telegram уже знает кто он — и передаёт эту информацию вашему приложению.

### 3. Встроенные платежи

- Интеграция с Telegram Payments (если подключено)
- Можно использовать внешние платёжные системы (ЮКасса, Stripe)
- Пользователь не покидает Telegram для оплаты

### 4. Нативные функции Telegram

Mini App может использовать:
- **MainButton** — главная кнопка внизу экрана
- **BackButton** — кнопка "Назад" в заголовке
- **HapticFeedback** — вибрация телефона
- **Темы** — автоматически подстраивается под тему Telegram
- **Alerts/Confirms** — нативные диалоги
- **Сканер QR** — встроенный сканер
- **Буфер обмена** — чтение/запись
- **Геолокация** — определение местоположения

### 5. Кроссплатформенность

Один код работает везде:
- iOS
- Android
- Windows
- macOS
- Linux
- Web-версия Telegram

### 6. Простота разработки

- Это обычный веб-сайт (HTML/CSS/JS)
- Можно использовать любой фреймворк (React, Vue, Angular, Svelte)
- Нет App Store Review / Google Play проверок
- Мгновенные обновления

### 7. Удобство для бизнеса

- **Маркетинг**: пользователи уже в Telegram
- **Retention**: бот может напоминать о себе
- **Виральность**: легко делиться ссылкой
- **Аналитика**: знаете всех пользователей по Telegram ID

---

## Сравнение с альтернативами

### Mini App vs Обычный бот

| Критерий | Обычный бот | Mini App |
|----------|-------------|----------|
| Интерфейс | Кнопки + текст | Полноценный UI |
| Медиа | Ограниченно | Любой контент |
| Навигация | Линейная | Свободная |
| Скорость | Ожидание ответа | Мгновенно |
| UX | Текстовый | Как приложение |

### Mini App vs Нативное приложение

| Критерий | Нативное | Mini App |
|----------|----------|----------|
| Установка | Нужна | Не нужна |
| Размер | 50-200 MB | 0 MB |
| Разработка | iOS + Android | Один код |
| Публикация | App Store review | Мгновенно |
| Обновления | Через магазин | Автоматически |
| Авторизация | С нуля | Готова |

### Mini App vs Веб-сайт

| Критерий | Веб-сайт | Mini App |
|----------|----------|----------|
| Авторизация | Нужна | Автоматическая |
| Push-уведомления | Сложно | Через бота |
| Платежи | Отдельная интеграция | Telegram Payments |
| UX на мобильном | Зависит | Оптимизирован |
| Удержание | Сложнее | Бот всегда с пользователем |

---

## Примеры успешных Mini Apps

1. **@wallet** — криптокошелёк Telegram
2. **@DurgerKingBot** — игра с заработком
3. **@tonraffles** — лотереи на TON
4. **@xrocket** — криптообменник
5. **@notcoin_bot** — игра с 35M+ пользователей

---

## Технические требования

### Для запуска Mini App нужно:

1. **HTTPS** — обязательно! HTTP не работает
2. **Домен** — localhost не подходит для продакшена
3. **Telegram Bot** — точка входа для пользователей
4. **Backend** — для проверки авторизации и бизнес-логики

### Минимальный стек:

```
Frontend:  HTML + CSS + JavaScript (или React/Vue)
Backend:   Node.js / Python / PHP / любой
Database:  PostgreSQL / MySQL / MongoDB
Hosting:   VPS / Vercel / Railway / любой с HTTPS
```

---

## Структура проекта Travel Book

```
travel-book-bot/
├── backend/          # API сервер (Express.js)
│   └── src/
│       ├── routes/   # API endpoints
│       └── middlewares/auth.js  # Проверка Telegram подписи
├── bot/              # Telegram бот (точка входа)
│   └── src/index.js  # Команды /start, /profile, кнопки
├── frontend/         # Mini App (React + Vite)
│   └── src/
│       ├── pages/    # Страницы приложения
│       ├── hooks/useTelegram.js  # Работа с Telegram API
│       └── api/index.js  # Запросы к backend
└── docker-compose.yml  # Для деплоя
```

### Как работает авторизация в Travel Book:

1. Пользователь нажимает "Открыть Travel Book" в боте
2. Telegram открывает `WEBAPP_URL` и передаёт `initData`
3. Frontend отправляет `initData` в заголовке `X-Telegram-Init-Data`
4. Backend проверяет подпись через HMAC-SHA256
5. Если подпись верна — пользователь авторизован

```javascript
// Frontend: отправка initData
api.interceptors.request.use((config) => {
  config.headers['X-Telegram-Init-Data'] = window.Telegram.WebApp.initData;
  return config;
});

// Backend: проверка подписи
const isValid = crypto.timingSafeEqual(
  Buffer.from(hash, 'hex'),
  Buffer.from(calculatedHash, 'hex')
);
```

---

## Ограничения Mini Apps

1. **Нет фоновой работы** — приложение "спит" когда закрыто
2. **Нет Push** — только через бота
3. **Нет доступа к контактам** — только к текущему пользователю
4. **Размер данных** — localStorage ограничен
5. **Нет камеры** — только встроенный QR-сканер

---

## Полезные ссылки

- [Официальная документация](https://core.telegram.org/bots/webapps)
- [Telegram Bot API](https://core.telegram.org/bots/api)
- [WebApp JavaScript API](https://core.telegram.org/bots/webapps#initializing-mini-apps)
- [Примеры от Telegram](https://github.com/ArdaGnsrn/telegram-mini-apps-example)

---

## Запуск Travel Book локально

### 1. Подготовка

```bash
# Установить PostgreSQL (если не установлен)
brew install postgresql@15
brew services start postgresql@15

# Создать базу данных
createdb travel_book
```

### 2. Backend

```bash
cd ~/Projects/travel-book-bot/backend
npm install
npm start
# Сервер на http://localhost:3001
```

### 3. Bot

```bash
cd ~/Projects/travel-book-bot/bot
npm install
node src/index.js
# Бот запущен в polling mode
```

### 4. Frontend

```bash
cd ~/Projects/travel-book-bot/frontend
npm install
npm run dev
# Приложение на http://localhost:3000
```

### 5. HTTPS туннель (для тестирования Mini App)

```bash
# Вариант 1: ngrok (нужна регистрация)
ngrok http 3000

# Вариант 2: cloudflared
cloudflared tunnel --url http://localhost:3000
```

После получения HTTPS URL:
1. Обновить `WEBAPP_URL` в `bot/.env`
2. Перезапустить бота
3. Открыть бота в Telegram и нажать кнопку Mini App

---

*Документ создан: 16 января 2026*
*Проект: Travel Book (@trchblog_bot)*
