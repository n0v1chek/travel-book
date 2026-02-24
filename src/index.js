require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const { Pool } = require('pg');

const BOT_TOKEN = process.env.BOT_TOKEN;
const WEBAPP_URL = process.env.WEBAPP_URL;
const ADMIN_IDS = (process.env.ADMIN_IDS || '').split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id));
const SUBSCRIPTION_PRICE = process.env.SUBSCRIPTION_PRICE || '1990';
const SUBSCRIPTION_DAYS = process.env.SUBSCRIPTION_DAYS || '365';

if (!BOT_TOKEN) {
  console.error('BOT_TOKEN is required!');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const bot = new TelegramBot(BOT_TOKEN, { polling: true });

// Helper: Check if user is admin
const isAdmin = (userId) => ADMIN_IDS.includes(userId);

// Helper: Get or create user
const getOrCreateUser = async (telegramUser) => {
  try {
    let result = await pool.query(
      'SELECT * FROM users WHERE telegram_id = $1',
      [telegramUser.id]
    );

    if (result.rows.length === 0) {
      const isUserAdmin = isAdmin(telegramUser.id);
      result = await pool.query(
        `INSERT INTO users (telegram_id, username, first_name, last_name, language_code, is_premium, is_admin, last_activity_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
         RETURNING *`,
        [
          telegramUser.id,
          telegramUser.username,
          telegramUser.first_name,
          telegramUser.last_name,
          telegramUser.language_code,
          telegramUser.is_premium || false,
          isUserAdmin
        ]
      );
    } else {
      // Update user info if changed
      await pool.query(
        `UPDATE users SET
          username = $1,
          first_name = $2,
          last_name = $3,
          language_code = $4,
          is_premium = $5,
          last_activity_at = NOW(),
          updated_at = NOW()
         WHERE telegram_id = $6`,
        [
          telegramUser.username,
          telegramUser.first_name,
          telegramUser.last_name,
          telegramUser.language_code,
          telegramUser.is_premium || false,
          telegramUser.id
        ]
      );
    }

    return result.rows[0];
  } catch (error) {
    console.error('getOrCreateUser error:', error);
    throw error;
  }
};

// Helper: Check subscription
const hasActiveSubscription = async (userId) => {
  const result = await pool.query(
    `SELECT * FROM subscriptions
     WHERE user_id = $1 AND status = 'active' AND expires_at > NOW()
     LIMIT 1`,
    [userId]
  );
  return result.rows.length > 0;
};

// Helper: Get subscription info
const getSubscription = async (userId) => {
  const result = await pool.query(
    `SELECT * FROM subscriptions
     WHERE user_id = $1 AND status = 'active' AND expires_at > NOW()
     ORDER BY expires_at DESC LIMIT 1`,
    [userId]
  );
  return result.rows[0] || null;
};

// Handle start
const handleStart = async (chatId, telegramUser) => {
  try {
    const user = await getOrCreateUser(telegramUser);
    const hasSubscription = await hasActiveSubscription(user.id);

    const welcomeText = `
🌍 *Добро пожаловать в Travel Book!*

Ваш персональный гид по лучшим местам мира.

${hasSubscription
  ? '✅ У вас активная подписка!'
  : `📱 Оформите подписку на ${SUBSCRIPTION_DAYS} дней за ${SUBSCRIPTION_PRICE}₽ и получите доступ ко всем материалам.`}

*Что внутри:*
🏛 Достопримечательности
🍽 Рестораны и кафе
🏨 Отели
🛍 Шопинг
🎭 Развлечения
💆 SPA и wellness
...и многое другое!

Выберите действие:
    `.trim();

    const keyboard = {
      inline_keyboard: [],
    };

    // Кнопка Travel Book - только для тех у кого есть подписка или админов
    if (WEBAPP_URL && WEBAPP_URL !== 'https://your-domain.com') {
      if (hasSubscription || user.is_admin) {
        keyboard.inline_keyboard.push([
          { text: '📱 Открыть Travel Book', web_app: { url: WEBAPP_URL } }
        ]);
      } else {
        // Для тех без подписки - кнопка которая покажет info об оплате
        keyboard.inline_keyboard.push([
          { text: '📱 Открыть Travel Book', callback_data: 'need_subscription' }
        ]);
      }
    }

    // Кнопка оплаты всегда видна
    keyboard.inline_keyboard.push([
      { text: hasSubscription ? `💳 Продлить подписку (${SUBSCRIPTION_PRICE}₽)` : `💳 Оформить подписку (${SUBSCRIPTION_PRICE}₽)`, callback_data: 'subscribe' }
    ]);

    keyboard.inline_keyboard.push([
      { text: '📋 Мой профиль', callback_data: 'profile' }
    ]);

    keyboard.inline_keyboard.push([
      { text: '📄 Оферта', callback_data: 'show_offer' },
      { text: '🔒 Политика', callback_data: 'show_privacy' }
    ]);

    if (user.is_admin) {
      if (WEBAPP_URL && WEBAPP_URL !== 'https://your-domain.com') {
        keyboard.inline_keyboard.push([
          { text: '🔧 Админ-панель', web_app: { url: `${WEBAPP_URL}/admin` } }
        ]);
      }
    }

    await bot.sendMessage(chatId, welcomeText, {
      parse_mode: 'Markdown',
      reply_markup: keyboard,
    });

  } catch (error) {
    console.error('Start error:', error);
    await bot.sendMessage(chatId, 'Произошла ошибка. Попробуйте позже.');
  }
};

// Start command
bot.onText(/\/start/, async (msg) => {
  await handleStart(msg.chat.id, msg.from);
});

// Profile command
bot.onText(/\/profile/, async (msg) => {
  await handleProfile(msg.chat.id, msg.from);
});

// Handle profile
const handleProfile = async (chatId, telegramUser) => {
  try {
    const user = await getOrCreateUser(telegramUser);
    const subscription = await getSubscription(user.id);

    let profileText = `
👤 *Ваш профиль*

ID: \`${user.telegram_id}\`
Имя: ${user.first_name || ''} ${user.last_name || ''}
${user.username ? `Username: @${user.username}` : ''}
    `.trim();

    if (subscription) {
      const expiresDate = new Date(subscription.expires_at).toLocaleDateString('ru-RU');
      const daysLeft = Math.ceil((new Date(subscription.expires_at) - new Date()) / (1000 * 60 * 60 * 24));
      profileText += `\n\n✅ *Подписка активна*\nДействует до: ${expiresDate}\nОсталось дней: ${daysLeft}`;
    } else {
      profileText += `\n\n❌ *Подписка не активна*`;
    }

    if (user.is_admin) {
      profileText += `\n\n🔧 *Вы администратор*`;
    }

    const keyboard = {
      inline_keyboard: [],
    };

    if (!subscription) {
      keyboard.inline_keyboard.push([
        { text: `💳 Оформить подписку (${SUBSCRIPTION_PRICE}₽)`, callback_data: 'subscribe' }
      ]);
    }

    keyboard.inline_keyboard.push([
      { text: '« Назад', callback_data: 'back_to_main' }
    ]);

    await bot.sendMessage(chatId, profileText, {
      parse_mode: 'Markdown',
      reply_markup: keyboard,
    });

  } catch (error) {
    console.error('Profile error:', error);
    await bot.sendMessage(chatId, 'Произошла ошибка. Попробуйте позже.');
  }
};

// Callback queries
bot.on('callback_query', async (callbackQuery) => {
  const chatId = callbackQuery.message.chat.id;
  const messageId = callbackQuery.message.message_id;
  const data = callbackQuery.data;
  const telegramUser = callbackQuery.from;

  await bot.answerCallbackQuery(callbackQuery.id);

  try {
    if (data === 'profile') {
      try {
        await bot.deleteMessage(chatId, messageId);
      } catch (e) {}
      await handleProfile(chatId, telegramUser);

    } else if (data === 'need_subscription') {
      // Пользователь без подписки нажал "Открыть Travel Book"
      const needSubText = `
🔒 *Для доступа к Travel Book нужна подписка*

Travel Book — это ваш персональный гид с:
• 🏛 Достопримечательностями
• 🍽 Ресторанами и кафе
• 🏨 Отелями
• 🛍 Магазинами
• ...и многим другим!

💰 *Стоимость: ${SUBSCRIPTION_PRICE}₽ за ${SUBSCRIPTION_DAYS} дней*

Оформите подписку и получите доступ ко всем материалам!
      `.trim();

      const keyboard = {
        inline_keyboard: [
          [{ text: `💳 Оформить подписку (${SUBSCRIPTION_PRICE}₽)`, callback_data: 'subscribe' }],
          [{ text: '« Назад', callback_data: 'back_to_main' }],
        ],
      };

      await bot.sendMessage(chatId, needSubText, {
        parse_mode: 'Markdown',
        reply_markup: keyboard,
      });

    } else if (data === 'subscribe') {
      const user = await getOrCreateUser(telegramUser);
      const hasSubscription = await hasActiveSubscription(user.id);
      const subscription = hasSubscription ? await getSubscription(user.id) : null;

      let subscribeText;
      if (hasSubscription && subscription) {
        const expiresDate = new Date(subscription.expires_at).toLocaleDateString('ru-RU');
        subscribeText = `
💳 *Продление подписки*

✅ У вас активная подписка до ${expiresDate}

📦 *Travel Book - Полный доступ*
Срок: +${SUBSCRIPTION_DAYS} дней
Цена: ${SUBSCRIPTION_PRICE}₽

Дни будут добавлены к текущей подписке.

📄 Нажимая "Оплатить", вы принимаете условия оферты и политики конфиденциальности.
        `.trim();
      } else {
        subscribeText = `
💳 *Оформление подписки*

📦 *Travel Book - Полный доступ*
Срок: ${SUBSCRIPTION_DAYS} дней
Цена: ${SUBSCRIPTION_PRICE}₽

После оплаты вы получите доступ ко всем странам, городам и местам в нашем гиде.

📄 Нажимая "Оплатить", вы принимаете условия оферты и политики конфиденциальности.
        `.trim();
      }

      const keyboard = {
        inline_keyboard: [],
      };

      if (WEBAPP_URL && WEBAPP_URL !== 'https://your-domain.com') {
        keyboard.inline_keyboard.push([
          { text: '💳 Перейти к оплате', web_app: { url: `${WEBAPP_URL}/payment` } }
        ]);
      }

      keyboard.inline_keyboard.push([
        { text: '📋 Оферта', callback_data: 'show_offer' },
        { text: '🔒 Политика', callback_data: 'show_privacy' }
      ]);

      keyboard.inline_keyboard.push([
        { text: '« Назад', callback_data: 'back_to_main' }
      ]);

      await bot.sendMessage(chatId, subscribeText, {
        parse_mode: 'Markdown',
        reply_markup: keyboard,
      });

    } else if (data === 'show_offer') {
      const offerText = `
📋 *Публичная оферта*

*1. Общие положения*
1.1. Настоящий документ является публичной офертой и содержит условия предоставления доступа к информационному сервису Travel Book.
1.2. Акцептом оферты является оплата подписки на Сервис.

*2. Предмет договора*
2.1. Исполнитель предоставляет Заказчику доступ к информационным материалам Сервиса на срок ${SUBSCRIPTION_DAYS} дней.
2.2. Материалы включают: описания стран, городов, достопримечательностей, ресторанов и других мест, фото- и видеоконтент, рекомендации автора.

*3. Стоимость и порядок оплаты*
3.1. Стоимость подписки: ${SUBSCRIPTION_PRICE}₽
3.2. Оплата производится через платёжные системы.
3.3. Доступ предоставляется после подтверждения оплаты.

*4. Права и обязанности*
4.1. Материалы предназначены для личного некоммерческого использования.
4.2. Запрещено копирование и распространение без согласия.

*5. Возврат средств*
5.1. Возврат возможен в течение 14 дней, если услуга не использовалась.
5.2. Обращайтесь в поддержку через бота.

*6. Срок действия*
6.1. Договор действует с момента оплаты до окончания периода подписки.
      `.trim();

      await bot.sendMessage(chatId, offerText, {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [[{ text: '« Назад', callback_data: 'back_to_main' }]]
        }
      });

    } else if (data === 'show_privacy') {
      const privacyText = `
🔒 *Политика конфиденциальности*

*1. Общие положения*
Настоящая Политика описывает порядок обработки персональных данных пользователей сервиса Travel Book.

*2. Собираемые данные*
При использовании Сервиса мы получаем из Telegram:
• Telegram ID пользователя
• Имя и фамилия
• Username
• Язык интерфейса

Также собираются: избранные места, история платежей.

*3. Цели обработки*
Данные используются для:
• Предоставления доступа к Сервису
• Обработки платежей
• Персонализации контента
• Отправки уведомлений
• Улучшения Сервиса

*4. Хранение и защита*
4.1. Данные хранятся на защищённых серверах.
4.2. Доступ имеют только уполномоченные лица.
4.3. Данные не передаются третьим лицам.

*5. Права пользователя*
Вы можете:
• Запросить информацию о своих данных
• Потребовать удаления данных
• Отозвать согласие на обработку

Обращайтесь в поддержку через бота.
      `.trim();

      await bot.sendMessage(chatId, privacyText, {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [[{ text: '« Назад', callback_data: 'back_to_main' }]]
        }
      });

    } else if (data === 'back_to_main') {
      try {
        await bot.deleteMessage(chatId, messageId);
      } catch (e) {}
      await handleStart(chatId, telegramUser);

    } else if (data === 'admin_export_users') {
      if (!isAdmin(telegramUser.id)) {
        return;
      }

      await bot.sendMessage(chatId, `📥 Для экспорта откройте админ-панель и нажмите кнопку "Экспорт в Excel"`, {
        reply_markup: {
          inline_keyboard: [
            [{ text: '🔧 Открыть админ-панель', web_app: { url: `${WEBAPP_URL}/admin` } }],
          ],
        },
      });
    }

  } catch (error) {
    console.error('Callback error:', error);
    await bot.sendMessage(chatId, 'Произошла ошибка. Попробуйте /start');
  }
});

// Admin commands
bot.onText(/\/admin/, async (msg) => {
  const chatId = msg.chat.id;
  const telegramUser = msg.from;

  if (!isAdmin(telegramUser.id)) {
    return await bot.sendMessage(chatId, '⛔ У вас нет доступа к админ-панели.');
  }

  try {
    // Get stats
    const usersResult = await pool.query('SELECT COUNT(*) as count FROM users');
    const activeSubsResult = await pool.query(
      `SELECT COUNT(DISTINCT user_id) as count FROM subscriptions
       WHERE status = 'active' AND expires_at > NOW()`
    );
    const placesResult = await pool.query('SELECT COUNT(*) as count FROM places WHERE is_active = TRUE');
    const countriesResult = await pool.query('SELECT COUNT(*) as count FROM countries WHERE is_active = TRUE');

    const adminText = `
🔧 *Админ-панель*

📊 *Статистика:*
👥 Всего пользователей: ${usersResult.rows[0].count}
✅ Активных подписок: ${activeSubsResult.rows[0].count}
🌍 Стран в базе: ${countriesResult.rows[0].count}
📍 Мест в базе: ${placesResult.rows[0].count}

Откройте полную админ-панель для управления контентом:
    `.trim();

    const keyboard = {
      inline_keyboard: [
        [{ text: '📥 Экспорт пользователей', callback_data: 'admin_export_users' }],
      ],
    };

    if (WEBAPP_URL && WEBAPP_URL !== 'https://your-domain.com') {
      keyboard.inline_keyboard.unshift([
        { text: '🔧 Открыть админ-панель', web_app: { url: `${WEBAPP_URL}/admin` } }
      ]);
    }

    await bot.sendMessage(chatId, adminText, {
      parse_mode: 'Markdown',
      reply_markup: keyboard,
    });

  } catch (error) {
    console.error('Admin error:', error);
    await bot.sendMessage(chatId, 'Произошла ошибка.');
  }
});

// Help command
bot.onText(/\/help/, async (msg) => {
  const chatId = msg.chat.id;

  const helpText = `
📚 *Справка по Travel Book*

*Доступные команды:*
/start - Главное меню
/profile - Ваш профиль и подписка
/help - Эта справка

*Как пользоваться:*
1. Оформите подписку
2. Откройте Travel Book
3. Выберите страну и город
4. Изучайте лучшие места!

*Поддержка:*
Если у вас возникли вопросы, напишите нам.
  `.trim();

  await bot.sendMessage(chatId, helpText, { parse_mode: 'Markdown' });
});

// Error handling
bot.on('polling_error', (error) => {
  console.error('Polling error:', error.code, error.message);
});

bot.on('error', (error) => {
  console.error('Bot error:', error);
});

// Notification sender - polls for pending notifications and sends them
const processNotifications = async () => {
  try {
    const result = await pool.query(
      `SELECT * FROM notifications WHERE status = 'pending' ORDER BY created_at ASC LIMIT 1`
    );

    if (result.rows.length === 0) return;

    const notification = result.rows[0];
    const userIds = notification.user_ids || [];
    let sentCount = 0;
    let failedCount = 0;

    for (const telegramId of userIds) {
      try {
        await bot.sendMessage(telegramId, notification.message, { parse_mode: 'HTML' });
        sentCount++;
        // Small delay to avoid hitting rate limits
        await new Promise(resolve => setTimeout(resolve, 50));
      } catch (error) {
        console.error(`Failed to send notification to ${telegramId}:`, error.message);
        failedCount++;
      }
    }

    // Mark as sent
    await pool.query(
      `UPDATE notifications SET status = 'sent', sent_count = $1, failed_count = $2, sent_at = NOW() WHERE id = $3`,
      [sentCount, failedCount, notification.id]
    );

    console.log(`📬 Notification sent: ${sentCount} success, ${failedCount} failed`);
  } catch (error) {
    console.error('Process notifications error:', error);
  }
};

// Check for notifications every 10 seconds
setInterval(processNotifications, 10000);

// Subscription expiration reminder
const checkExpiringSubscriptions = async () => {
  try {
    // Get subscriptions expiring in 7, 3, 1, 0 days
    const reminderDays = [7, 3, 1, 0];

    for (const days of reminderDays) {
      const dateFrom = new Date();
      dateFrom.setDate(dateFrom.getDate() + days);
      dateFrom.setHours(0, 0, 0, 0);

      const dateTo = new Date(dateFrom);
      dateTo.setHours(23, 59, 59, 999);

      const result = await pool.query(
        `SELECT s.*, u.telegram_id, u.first_name, t.name as tier_name, t.has_vip_access
         FROM subscriptions s
         JOIN users u ON s.user_id = u.id
         LEFT JOIN subscription_tiers t ON s.tier_id = t.id
         WHERE s.status = 'active'
         AND s.expires_at >= $1
         AND s.expires_at <= $2
         AND NOT EXISTS (
           SELECT 1 FROM notifications n
           WHERE n.user_ids::jsonb @> to_jsonb(u.telegram_id)
           AND n.message LIKE '%подписка%' || $3 || '%'
           AND n.created_at > NOW() - INTERVAL '23 hours'
         )`,
        [dateFrom, dateTo, days === 0 ? 'истекла' : `${days} дн`]
      );

      for (const sub of result.rows) {
        let message;
        const tierInfo = sub.tier_name ? `\n📦 Тариф: <b>${sub.tier_name}</b>` : '';
        const vipInfo = sub.has_vip_access ? ' (VIP)' : '';

        if (days === 0) {
          message = `⚠️ <b>Ваша подписка${vipInfo} истекла!</b>\n\nПривет, ${sub.first_name || 'друг'}!${tierInfo}\n\nВаша подписка на Travel Book закончилась сегодня.\n\nПродлите подписку, чтобы продолжить пользоваться гидом!`;
        } else if (days === 1) {
          message = `⏰ <b>Подписка${vipInfo} истекает завтра!</b>\n\nПривет, ${sub.first_name || 'друг'}!${tierInfo}\n\nВаша подписка на Travel Book истекает завтра.\n\nПродлите сейчас, чтобы не терять доступ к любимым местам!`;
        } else {
          message = `📅 <b>Напоминание о подписке${vipInfo}</b>\n\nПривет, ${sub.first_name || 'друг'}!${tierInfo}\n\nВаша подписка на Travel Book истекает через ${days} дн.\n\nДата окончания: ${new Date(sub.expires_at).toLocaleDateString('ru-RU')}`;
        }

        // Create notification
        await pool.query(
          `INSERT INTO notifications (message, user_ids, status) VALUES ($1, $2, 'pending')`,
          [message, JSON.stringify([sub.telegram_id])]
        );

        console.log(`📧 Subscription reminder created for user ${sub.telegram_id} (${days} days left, tier: ${sub.tier_name || 'legacy'})`);
      }
    }
  } catch (error) {
    console.error('Check expiring subscriptions error:', error);
  }
};

// Check for expiring subscriptions every hour
setInterval(checkExpiringSubscriptions, 60 * 60 * 1000);
// Also run on startup after 30 seconds
setTimeout(checkExpiringSubscriptions, 30000);

// Check for recently expired subscriptions (1-3 days after expiration)
const checkExpiredSubscriptions = async () => {
  try {
    const expiredDays = [1, 2, 3];

    for (const daysAgo of expiredDays) {
      const dateFrom = new Date();
      dateFrom.setDate(dateFrom.getDate() - daysAgo);
      dateFrom.setHours(0, 0, 0, 0);

      const dateTo = new Date(dateFrom);
      dateTo.setHours(23, 59, 59, 999);

      const result = await pool.query(
        `SELECT s.*, u.telegram_id, u.first_name, t.name as tier_name, t.has_vip_access
         FROM subscriptions s
         JOIN users u ON s.user_id = u.id
         LEFT JOIN subscription_tiers t ON s.tier_id = t.id
         WHERE s.expires_at >= $1
         AND s.expires_at <= $2
         AND NOT EXISTS (
           SELECT 1 FROM subscriptions s2
           WHERE s2.user_id = s.user_id
           AND s2.expires_at > NOW()
           AND s2.status = 'active'
         )
         AND NOT EXISTS (
           SELECT 1 FROM notifications n
           WHERE n.user_ids::jsonb @> to_jsonb(u.telegram_id)
           AND n.message LIKE '%истекла%' || $3 || '%'
           AND n.created_at > NOW() - INTERVAL '23 hours'
         )`,
        [dateFrom, dateTo, `${daysAgo} д`]
      );

      for (const sub of result.rows) {
        const tierInfo = sub.tier_name ? `\n📦 Ваш тариф был: <b>${sub.tier_name}</b>` : '';
        let message;

        if (daysAgo === 1) {
          message = `💔 <b>Мы скучаем!</b>\n\nПривет, ${sub.first_name || 'друг'}!${tierInfo}\n\nВаша подписка истекла вчера. Не теряйте доступ к любимым местам!\n\n🎁 Продлите сейчас и продолжите путешествовать с Travel Book!`;
        } else if (daysAgo === 2) {
          message = `📚 <b>Travel Book ждёт вас!</b>\n\nПривет, ${sub.first_name || 'друг'}!${tierInfo}\n\nПрошло уже 2 дня без подписки. Новые места и обновления ждут вас!\n\nВернитесь к путешествиям! ✈️`;
        } else {
          message = `🌍 <b>Последнее напоминание</b>\n\nПривет, ${sub.first_name || 'друг'}!${tierInfo}\n\nВаша подписка истекла 3 дня назад.\n\nМы готовы снова показать вам лучшие места мира. Продлите подписку в любой момент!`;
        }

        await pool.query(
          `INSERT INTO notifications (message, user_ids, status) VALUES ($1, $2, 'pending')`,
          [message, JSON.stringify([sub.telegram_id])]
        );

        console.log(`📧 Expired subscription reminder created for user ${sub.telegram_id} (${daysAgo} days after expiry)`);
      }
    }
  } catch (error) {
    console.error('Check expired subscriptions error:', error);
  }
};

// Check for expired subscriptions every hour
setInterval(checkExpiredSubscriptions, 60 * 60 * 1000);
// Also run on startup after 45 seconds
setTimeout(checkExpiredSubscriptions, 45000);

// Reminder for users who registered but didn't pay (after 3 hours)
const checkUnpaidUsers = async () => {
  try {
    // Find users who:
    // - Registered more than 3 hours ago
    // - Don't have any subscription (active or not)
    // - Haven't received this reminder yet today
    const result = await pool.query(
      `SELECT u.id, u.telegram_id, u.first_name
       FROM users u
       WHERE u.created_at < NOW() - INTERVAL '3 hours'
       AND u.created_at > NOW() - INTERVAL '48 hours'
       AND NOT EXISTS (
         SELECT 1 FROM subscriptions s WHERE s.user_id = u.id
       )
       AND NOT EXISTS (
         SELECT 1 FROM notifications n
         WHERE n.user_ids::jsonb @> to_jsonb(u.telegram_id)
         AND n.message LIKE '%не завершили оформление%'
         AND n.created_at > NOW() - INTERVAL '24 hours'
       )`
    );

    for (const user of result.rows) {
      const message = `👋 <b>Привет, ${user.first_name || 'друг'}!</b>

Вы заглянули в Travel Book, но не завершили оформление подписки.

🎁 <b>Что вас ждёт:</b>
• Подробные гиды по лучшим местам
• Личные рекомендации автора
• Фото и видео контент
• Постоянные обновления

💰 Всего <b>${SUBSCRIPTION_PRICE}₽</b> за год доступа!

Нажмите /start чтобы оформить подписку ✨`;

      // Create notification
      await pool.query(
        `INSERT INTO notifications (message, user_ids, status) VALUES ($1, $2, 'pending')`,
        [message, JSON.stringify([user.telegram_id])]
      );

      console.log(`📧 Unpaid reminder created for user ${user.telegram_id}`);
    }
  } catch (error) {
    console.error('Check unpaid users error:', error);
  }
};

// Check for unpaid users every hour
setInterval(checkUnpaidUsers, 60 * 60 * 1000);
// Also run on startup after 1 minute
setTimeout(checkUnpaidUsers, 60000);

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('Shutting down bot...');
  bot.stopPolling();
  pool.end();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('Shutting down bot...');
  bot.stopPolling();
  pool.end();
  process.exit(0);
});

console.log('🤖 Travel Book Bot started!');
console.log(`   Admin IDs: ${ADMIN_IDS.join(', ') || 'none'}`);
console.log(`   WebApp URL: ${WEBAPP_URL || 'not set'}`);
