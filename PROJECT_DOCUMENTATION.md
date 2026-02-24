# Travel Book Bot — Техническая документация проекта

## Общая информация

| Параметр | Значение |
|----------|----------|
| **Название** | Travel Book Bot |
| **Тип** | Telegram Mini App + Telegram Bot |
| **Назначение** | Гид по городам и местам для путешественников |
| **Домен** | 24travel-book.ru |
| **Telegram Bot** | @travel24_book_bot |

---

## Объём проекта

### Кодовая база

| Метрика | Значение |
|---------|----------|
| **Общее количество строк кода** | ~18,000 строк |
| **Frontend компоненты (JSX)** | 18 файлов |
| **Frontend утилиты (JS)** | 2 файла |
| **Backend модули (JS)** | 20 файлов |
| **База данных (таблицы)** | 19 таблиц |

### Структура проекта

```
travel-book-bot/
├── frontend/                    # React приложение
│   ├── src/
│   │   ├── pages/              # 12 страниц
│   │   │   ├── HomePage.jsx
│   │   │   ├── CountryPage.jsx
│   │   │   ├── CityPage.jsx
│   │   │   ├── PlacePage.jsx
│   │   │   ├── SearchPage.jsx
│   │   │   ├── FavoritesPage.jsx
│   │   │   ├── ProfilePage.jsx
│   │   │   ├── NotificationsPage.jsx
│   │   │   ├── AdminPage.jsx
│   │   │   ├── PaymentPage.jsx
│   │   │   ├── OfertaPage.jsx
│   │   │   └── PrivacyPage.jsx
│   │   ├── components/         # Переиспользуемые компоненты
│   │   │   ├── SubscriptionWall.jsx
│   │   │   ├── AdBanner.jsx
│   │   │   └── ...
│   │   ├── hooks/              # Кастомные хуки
│   │   │   └── useTelegram.js
│   │   ├── api/                # API клиент
│   │   │   └── index.js
│   │   └── styles/             # Стили
│   │       └── index.css
│   ├── public/
│   └── package.json
│
├── backend/                     # Node.js сервер
│   ├── src/
│   │   ├── routes/             # API эндпоинты
│   │   │   ├── auth.js
│   │   │   ├── countries.js
│   │   │   ├── cities.js
│   │   │   ├── places.js
│   │   │   ├── categories.js
│   │   │   ├── admin.js
│   │   │   ├── payment.js
│   │   │   ├── notifications.js
│   │   │   ├── stats.js
│   │   │   └── import.js
│   │   ├── middlewares/        # Middleware
│   │   │   ├── auth.js
│   │   │   └── rateLimiter.js
│   │   ├── config/             # Конфигурация
│   │   │   ├── database.js
│   │   │   ├── logger.js
│   │   │   └── redis.js
│   │   └── index.js
│   ├── uploads/                # Загруженные медиафайлы
│   ├── migrations/             # SQL миграции
│   └── package.json
│
├── bot/                         # Telegram Bot
│   ├── src/
│   │   └── index.js
│   └── package.json
│
└── uploads/                     # Общие медиафайлы
```

---

## Технологический стек

### Frontend

| Технология | Версия | Назначение |
|------------|--------|------------|
| **React** | 18.x | UI фреймворк |
| **Vite** | 5.x | Сборщик |
| **Tailwind CSS** | 3.x | CSS фреймворк |
| **React Router** | 6.x | Маршрутизация |
| **Axios** | 1.x | HTTP клиент |
| **Swiper.js** | 11.x | Галерея/слайдер |
| **@dnd-kit** | 6.x | Drag-and-drop |
| **Lucide React** | - | Иконки |
| **Telegram WebApp SDK** | - | Интеграция с Telegram |

### Backend

| Технология | Версия | Назначение |
|------------|--------|------------|
| **Node.js** | 18.x | Runtime |
| **Express.js** | 4.x | Web фреймворк |
| **PostgreSQL** | 14.x | База данных |
| **node-postgres (pg)** | 8.x | PostgreSQL драйвер |
| **JWT** | - | Авторизация |
| **Multer** | 1.x | Загрузка файлов |
| **XLSX** | 0.18.x | Работа с Excel |
| **Helmet** | 7.x | Безопасность |
| **CORS** | 2.x | Cross-Origin |
| **express-rate-limit** | 7.x | Rate limiting |
| **Winston** | 3.x | Логирование |

### Telegram Bot

| Технология | Версия | Назначение |
|------------|--------|------------|
| **node-telegram-bot-api** | 0.64.x | Telegram Bot API |
| **node-cron** | 3.x | Планировщик задач |

### Инфраструктура

| Компонент | Описание |
|-----------|----------|
| **Сервер** | VPS Linux (Ubuntu) |
| **PM2** | Process Manager (cluster mode) |
| **Nginx** | Reverse proxy + SSL termination |
| **Let's Encrypt** | SSL сертификаты |
| **PostgreSQL 14** | Основная БД |

---

## Функциональные модули

### 1. Авторизация и безопасность

- [x] Авторизация через Telegram WebApp
- [x] JWT токены с динамическим сроком действия
- [x] Роли: user, moderator, admin
- [x] Rate limiting (общий + строгий для auth/payment)
- [x] Helmet security headers
- [x] CORS настройки
- [x] Защита от SQL-инъекций (параметризованные запросы)
- [x] Фильтрация подозрительных запросов

### 2. Контент-менеджмент

#### Страны
- [x] CRUD операции
- [x] Загрузка обложки
- [x] Галерея медиа
- [x] Флаг (эмодзи)
- [x] Drag-and-drop сортировка

#### Города
- [x] CRUD операции
- [x] Привязка к стране
- [x] Загрузка обложки
- [x] Галерея медиа
- [x] Drag-and-drop сортировка

#### Районы (Districts)
- [x] Отдельная таблица districts
- [x] CRUD операции
- [x] Привязка к городу
- [x] Мультиязычность (name, name_en, name_local)
- [x] Фильтрация мест по району

#### Места (Places)
- [x] CRUD операции
- [x] Привязка к городу, району, категории
- [x] Мультиязычность названий и адресов
- [x] Галерея фото/видео
- [x] YouTube интеграция (thumbnail + iframe)
- [x] Внешние ссылки
- [x] Координаты для карт
- [x] Часы работы, телефон, сайт
- [x] Ценовая категория
- [x] Советы
- [x] Drag-and-drop сортировка

#### Категории
- [x] CRUD операции
- [x] Иконка (эмодзи)
- [x] Цвет
- [x] VIP категории
- [x] Drag-and-drop сортировка

### 3. Система подписок

- [x] 3 тарифных плана (1/3/6 месяцев)
- [x] Business тариф с VIP доступом
- [x] Интеграция T-Kassa (Tinkoff)
- [x] Интеграция Prodamus
- [x] Webhook обработка платежей
- [x] Автоматическое продление
- [x] Напоминания об истечении (за 3 дня, 1 день, в день)
- [x] Paywall для неоплаченных пользователей
- [x] Ручное управление подписками (admin)

### 4. Избранное

- [x] Добавление/удаление из избранного
- [x] Список избранных мест
- [x] Синхронизация с сервером

### 5. Поиск

- [x] Полнотекстовый поиск по местам
- [x] Поиск по названию, описанию, адресу, району
- [x] Фильтр по городу
- [x] Fuzzy search (нечёткий поиск)

### 6. Уведомления

- [x] Push уведомления в Telegram
- [x] Уведомления в приложении
- [x] Кастомные иконки уведомлений
- [x] Автоматические уведомления (новый контент)
- [x] История push-уведомлений
- [x] Управление уведомлениями (admin)

### 7. Админ-панель

#### Статистика
- [x] Общая статистика пользователей
- [x] Статистика подписок и выручки
- [x] Фильтр по периодам (день/неделя/месяц/год/всё)
- [x] Экспорт пользователей в Excel

#### Управление пользователями
- [x] Список пользователей с поиском
- [x] Выдача/отзыв подписки
- [x] Назначение admin/moderator
- [x] История действий пользователя

#### Управление контентом
- [x] Полный CRUD для всех сущностей
- [x] Drag-and-drop сортировка
- [x] Загрузка медиафайлов
- [x] Предпросмотр

#### Импорт данных
- [x] Импорт из Excel
- [x] Скачивание шаблона
- [x] Превью перед импортом
- [x] Автосоздание стран/городов/районов
- [x] Импорт медиа по URL

### 8. Telegram Bot

- [x] Приветственное сообщение с HTML форматированием
- [x] Кнопка открытия Mini App
- [x] Напоминания об истечении подписки
- [x] Обработка платёжных webhook

### 9. UI/UX особенности

- [x] Полноэкранный просмотр галереи
- [x] Swipe навигация в галерее
- [x] Двойной тап для закрытия fullscreen
- [x] Haptic feedback (вибрация)
- [x] Skeleton загрузки
- [x] Lazy loading изображений
- [x] Pull-to-refresh стилизация
- [x] Адаптивный дизайн
- [x] Скрытие нативных элементов Telegram

---

## База данных

### Схема таблиц

```sql
-- Пользователи
users (
    id SERIAL PRIMARY KEY,
    telegram_id BIGINT UNIQUE,
    username VARCHAR(255),
    first_name VARCHAR(255),
    last_name VARCHAR(255),
    photo_url TEXT,
    is_admin BOOLEAN DEFAULT FALSE,
    is_moderator BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP,
    updated_at TIMESTAMP
)

-- Страны
countries (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255),
    name_en VARCHAR(255),
    flag VARCHAR(10),
    cover_image TEXT,
    description TEXT,
    position INTEGER,
    is_active BOOLEAN,
    created_at TIMESTAMP
)

-- Города
cities (
    id SERIAL PRIMARY KEY,
    country_id INTEGER REFERENCES countries(id),
    name VARCHAR(255),
    name_en VARCHAR(255),
    cover_image TEXT,
    description TEXT,
    position INTEGER,
    is_active BOOLEAN,
    created_at TIMESTAMP
)

-- Районы
districts (
    id SERIAL PRIMARY KEY,
    city_id INTEGER REFERENCES cities(id),
    name VARCHAR(255),
    name_en VARCHAR(255),
    name_local VARCHAR(255),
    position INTEGER,
    is_active BOOLEAN,
    created_at TIMESTAMP,
    UNIQUE(city_id, name)
)

-- Категории
categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255),
    icon VARCHAR(50),
    color VARCHAR(20),
    is_vip BOOLEAN,
    position INTEGER,
    is_active BOOLEAN
)

-- Места
places (
    id SERIAL PRIMARY KEY,
    city_id INTEGER REFERENCES cities(id),
    category_id INTEGER REFERENCES categories(id),
    district_id INTEGER REFERENCES districts(id),
    name VARCHAR(255),
    name_en VARCHAR(255),
    name_local VARCHAR(255),
    description TEXT,
    address TEXT,
    address_en TEXT,
    address_local TEXT,
    coordinates VARCHAR(100),
    phone VARCHAR(50),
    website TEXT,
    price_range VARCHAR(20),
    working_hours TEXT,
    tips TEXT,
    cover_image TEXT,
    position INTEGER,
    is_active BOOLEAN,
    created_at TIMESTAMP
)

-- Медиа мест
place_media (
    id SERIAL PRIMARY KEY,
    place_id INTEGER REFERENCES places(id),
    type VARCHAR(20), -- 'image' | 'video'
    url TEXT,
    thumbnail TEXT,
    position INTEGER
)

-- Ссылки мест
place_links (
    id SERIAL PRIMARY KEY,
    place_id INTEGER REFERENCES places(id),
    title VARCHAR(255),
    url TEXT,
    position INTEGER
)

-- Избранное
favorites (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    place_id INTEGER REFERENCES places(id),
    created_at TIMESTAMP,
    UNIQUE(user_id, place_id)
)

-- Тарифы подписок
subscription_tiers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255),
    code VARCHAR(50),
    price INTEGER,
    months INTEGER,
    has_vip_access BOOLEAN,
    position INTEGER,
    is_active BOOLEAN
)

-- Подписки пользователей
subscriptions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    tier_id INTEGER REFERENCES subscription_tiers(id),
    starts_at TIMESTAMP,
    ends_at TIMESTAMP,
    is_active BOOLEAN,
    payment_id VARCHAR(255),
    created_at TIMESTAMP
)

-- Напоминания о подписках
subscription_reminders (
    id SERIAL PRIMARY KEY,
    subscription_id INTEGER REFERENCES subscriptions(id),
    days_before INTEGER,
    sent_at TIMESTAMP,
    UNIQUE(subscription_id, days_before)
)

-- Платежи
payments (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    tier_id INTEGER REFERENCES subscription_tiers(id),
    amount INTEGER,
    currency VARCHAR(10),
    status VARCHAR(50),
    provider VARCHAR(50),
    provider_payment_id VARCHAR(255),
    created_at TIMESTAMP
)

-- Уведомления
notifications (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255),
    message TEXT,
    icon VARCHAR(50),
    link TEXT,
    is_global BOOLEAN,
    created_at TIMESTAMP
)

-- Уведомления пользователей
user_notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    notification_id INTEGER REFERENCES notifications(id),
    is_read BOOLEAN,
    created_at TIMESTAMP
)

-- История push-уведомлений
push_history (
    id SERIAL PRIMARY KEY,
    notification_id INTEGER REFERENCES notifications(id),
    sent_count INTEGER,
    sent_at TIMESTAMP
)

-- Настройки приложения
app_settings (
    id SERIAL PRIMARY KEY,
    key VARCHAR(255) UNIQUE,
    value JSONB
)
```

### Индексы

- `idx_places_city` — поиск мест по городу
- `idx_places_category` — фильтр по категории
- `idx_places_district` — фильтр по району
- `idx_favorites_user` — избранное пользователя
- `idx_subscriptions_user` — подписки пользователя
- `idx_districts_city` — районы города
- `idx_subscription_reminders_subscription` — напоминания

---

## API Endpoints

### Авторизация
```
POST /api/auth/telegram     — Авторизация через Telegram
GET  /api/auth/me           — Текущий пользователь
```

### Страны
```
GET  /api/countries         — Список стран
GET  /api/countries/:id     — Страна с городами
POST /api/countries         — Создать (admin)
PUT  /api/countries/:id     — Обновить (admin)
DELETE /api/countries/:id   — Удалить (admin)
POST /api/countries/reorder — Сортировка (admin)
POST /api/countries/:id/cover — Загрузить обложку (admin)
GET  /api/countries/:id/media — Медиа страны (admin)
POST /api/countries/:id/media — Добавить медиа (admin)
DELETE /api/countries/media/:id — Удалить медиа (admin)
```

### Города
```
GET  /api/cities/country/:id — Города страны
GET  /api/cities/:id        — Город с категориями и районами
POST /api/cities            — Создать (admin)
PUT  /api/cities/:id        — Обновить (admin)
DELETE /api/cities/:id      — Удалить (admin)
POST /api/cities/reorder    — Сортировка (admin)
GET  /api/cities/:id/districts — Районы города
POST /api/cities/:id/districts — Создать район (admin)
PUT  /api/cities/districts/:id — Обновить район (admin)
DELETE /api/cities/districts/:id — Удалить район (admin)
```

### Места
```
GET  /api/places/city/:id   — Места города (с фильтрами)
GET  /api/places/:id        — Место с медиа и ссылками
GET  /api/places/search     — Поиск
GET  /api/places/favorites  — Избранное
POST /api/places/:id/favorite — Добавить в избранное
DELETE /api/places/:id/favorite — Удалить из избранного
POST /api/places            — Создать (admin)
PUT  /api/places/:id        — Обновить (admin)
DELETE /api/places/:id      — Удалить (admin)
POST /api/places/reorder    — Сортировка (admin)
POST /api/places/:id/cover  — Загрузить обложку (admin)
POST /api/places/:id/media  — Добавить медиа (admin)
POST /api/places/:id/media-url — Добавить медиа по URL (admin)
DELETE /api/places/media/:id — Удалить медиа (admin)
POST /api/places/:id/links  — Добавить ссылку (admin)
DELETE /api/places/links/:id — Удалить ссылку (admin)
```

### Категории
```
GET  /api/categories        — Список категорий
POST /api/categories        — Создать (admin)
PUT  /api/categories/:id    — Обновить (admin)
DELETE /api/categories/:id  — Удалить (admin)
POST /api/categories/reorder — Сортировка (admin)
```

### Подписки и платежи
```
GET  /api/payment/tiers     — Тарифы
POST /api/payment/create    — Создать платёж
POST /api/payment/webhook/tinkoff — Webhook T-Kassa
POST /api/payment/webhook/prodamus — Webhook Prodamus
GET  /api/admin/subscriptions — Подписки (admin)
POST /api/admin/subscriptions/grant — Выдать подписку (admin)
POST /api/admin/subscriptions/revoke — Отозвать подписку (admin)
```

### Уведомления
```
GET  /api/notifications     — Уведомления пользователя
POST /api/notifications/:id/read — Отметить прочитанным
GET  /api/notifications/admin — Все уведомления (admin)
POST /api/notifications/admin — Создать (admin)
PUT  /api/notifications/admin/:id — Обновить (admin)
DELETE /api/notifications/admin/:id — Удалить (admin)
POST /api/notifications/admin/:id/push — Отправить push (admin)
GET  /api/notifications/admin/push-history — История push (admin)
GET  /api/notifications/admin/settings — Настройки (admin)
PUT  /api/notifications/admin/settings — Обновить настройки (admin)
```

### Статистика
```
GET  /api/stats             — Общая статистика (admin)
GET  /api/stats/export      — Экспорт в Excel (admin)
```

### Админка
```
GET  /api/admin/users       — Пользователи
GET  /api/admin/users/:id/history — История пользователя
POST /api/admin/users/:id/admin — Назначить админом
POST /api/admin/users/:id/moderator — Назначить модератором
GET  /api/admin/content     — Весь контент
GET  /api/admin/places/:id  — Место для редактирования
```

### Импорт
```
POST /api/import/preview    — Превью импорта
POST /api/import/execute    — Выполнить импорт
GET  /api/import/template   — Скачать шаблон Excel
```

---

## Безопасность

### Реализованные меры

1. **Авторизация**
   - JWT токены с подписью
   - Проверка Telegram initData
   - Динамический срок токена (по подписке)

2. **Rate Limiting**
   - Общий: 300 req/min
   - Строгий (auth/payment): 50 req/min

3. **Защита заголовков (Helmet)**
   - X-Content-Type-Options
   - X-Frame-Options
   - X-XSS-Protection
   - Content-Security-Policy

4. **Валидация данных**
   - Параметризованные SQL запросы
   - Санитизация входных данных
   - Проверка типов файлов

5. **Фильтрация запросов**
   - Блокировка подозрительных паттернов
   - Защита от сканеров уязвимостей

---

## Производительность

### Оптимизации

1. **Frontend**
   - Code splitting (Vite)
   - Lazy loading изображений
   - Skeleton загрузки
   - Кэширование API ответов

2. **Backend**
   - PM2 cluster mode (2 инстанса)
   - Connection pooling (PostgreSQL)
   - Индексы БД
   - Gzip сжатие (Nginx)

3. **Медиа**
   - Thumbnails для видео
   - Оптимизация изображений
   - CDN-ready структура

---

## Интеграции

### Telegram
- WebApp SDK для Mini App
- Bot API для уведомлений
- Webhook для событий

### Платёжные системы
- **T-Kassa (Tinkoff)**: создание платежей, webhook обработка
- **Prodamus**: создание платежей, webhook обработка

### Внешние сервисы
- YouTube (embed видео)
- Google Maps (координаты)

---

## Развёртывание

### Требования к серверу
- Ubuntu 20.04+
- Node.js 18+
- PostgreSQL 14+
- Nginx
- PM2
- 2GB RAM минимум
- 20GB SSD

### Процессы PM2
```
travel-backend (cluster x2) — API сервер
travel-bot (fork)           — Telegram бот
```

### SSL
- Let's Encrypt
- Auto-renewal через certbot

---

## Стоимость разработки

### Оценка трудозатрат

| Модуль | Часы |
|--------|------|
| Проектирование и архитектура | 40 |
| Frontend разработка | 180 |
| Backend разработка | 150 |
| Telegram Bot | 30 |
| Интеграция платежей | 40 |
| Админ-панель | 100 |
| Тестирование | 60 |
| DevOps и деплой | 30 |
| **Итого** | **630 часов** |

### Рыночная стоимость

| Исполнитель | Стоимость |
|-------------|-----------|
| Фрилансер (Middle) | 1,200,000 - 1,600,000 ₽ |
| Фрилансер (Senior) | 1,800,000 - 2,500,000 ₽ |
| Студия/Агентство | 2,500,000 - 4,000,000 ₽ |

---

## Лицензия и права

Все права на исходный код принадлежат заказчику.

---

*Документация составлена: 26 января 2026 г.*
