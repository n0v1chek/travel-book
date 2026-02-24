# Travel Book

Telegram Mini App for travelers. Browse cities, discover places, filter by category and district, save favorites, and plan trips — all inside Telegram's native interface.

Comes with a full admin panel for managing content: add countries, cities, places with photos and descriptions. Supports subscriptions for premium access through YooKassa payment integration.

## What it does

**For travelers** — open the bot in Telegram, pick a country and city, browse places by category (restaurants, sights, hotels, etc.) or by district. Each place has photos, description, address, working hours, and a map link. Save favorites, search by name, get notifications about new places.

**For content managers** — admin panel with full CRUD for countries, cities, districts, categories, and places. Upload photos, reorder items with drag-and-drop, bulk import from Excel. User management and subscription tracking.

**Subscriptions** — free tier with limited access, paid annual subscription unlocks everything. Payment through YooKassa with automatic status tracking.

## Tech stack

**Backend:** Node.js, Express 4, PostgreSQL 15, Redis, JWT auth

**Frontend:** React 18, Vite, Tailwind CSS, Framer Motion, Swiper.js, @dnd-kit, Telegram Mini App SDK

**Bot:** node-telegram-bot-api

**Payments:** YooKassa integration

**Infrastructure:** Docker Compose, PM2, Nginx

## Project structure

```
├── backend/
│   ├── src/
│   │   ├── routes/          # API endpoints
│   │   ├── middlewares/     # Auth, rate limiting
│   │   ├── config/          # Database, Redis, migrations
│   │   └── index.js         # Express server
│   └── uploads/             # User-uploaded media
│
├── frontend/
│   ├── src/
│   │   ├── pages/           # App screens
│   │   ├── components/      # Shared UI
│   │   └── api/             # API client
│   └── index.html
│
├── bot/                     # Telegram bot
├── admin/                   # Admin panel
└── docker-compose.yml
```

## Running locally

```bash
# Start databases
docker-compose up -d

# Backend
cd backend
cp .env.example .env
npm install
node src/config/migrate.js
node src/config/seed.js
npm run dev

# Frontend
cd frontend
npm install
npm run dev
```

## Environment variables

See `.env.example` for the full list. You'll need:
- PostgreSQL credentials
- Telegram bot token (from @BotFather)
- YooKassa shop ID and secret key (for payments)

## Data import

Places can be imported from Excel files. See `import_example.md` for the expected format. The import endpoint handles countries, cities, districts, categories, and places with photo URLs.

## License

MIT
