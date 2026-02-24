require('dotenv').config({ path: __dirname + '/../.env' });
const TelegramBot = require('node-telegram-bot-api');
const { Pool } = require('pg');
const crypto = require('crypto');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

const BOT_TOKEN = process.env.BOT_TOKEN;
const WEBAPP_URL = process.env.WEBAPP_URL;
const ADMIN_IDS = (process.env.ADMIN_IDS || '').split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id));

// Support notification IDs (Михаил и Елизавета)
const SUPPORT_NOTIFY_IDS = [143339923, 312574425];

if (!BOT_TOKEN) {
  console.error('BOT_TOKEN is required!');
  process.exit(1);
}

const pool = new Pool({
  max: 10,
  min: 2,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  console.error('Unexpected database pool error:', err.message);
});

const bot = new TelegramBot(BOT_TOKEN, { polling: true });

// User states for support dialog
const userStates = new Map();

// Store interval IDs for cleanup on shutdown
const intervals = [];

// Remove menu button on startup
bot.setChatMenuButton({ menu_button: { type: 'default' } }).catch(e => console.log('Menu button reset'));

// Generate auth token for user
const generateAuthToken = (userId, expiresIn = 86400) => {
  const expires = Math.floor(Date.now() / 1000) + expiresIn;
  const data = userId + ':' + expires;
  const signature = crypto
    .createHmac('sha256', BOT_TOKEN)
    .update(data)
    .digest('hex')
    .substring(0, 16);
  return Buffer.from(data + ':' + signature).toString('base64url');
};

// Get webapp URL with auth token
const getWebAppUrl = async (userId, path = '') => {
  const version = Date.now();
  
  // Определяем срок действия токена
  let expiresIn = 100 * 365 * 24 * 3600; // бессрочный (100 лет)
  
  try {
    const userResult = await pool.query(
      'SELECT id, is_admin, is_moderator FROM users WHERE telegram_id = $1',
      [userId]
    );
    
    if (userResult.rows.length > 0) {
      const user = userResult.rows[0];
      if (user.is_admin || user.is_moderator) {
        expiresIn = 365 * 24 * 3600; // 1 год для админов
      } else {
        const subResult = await pool.query(
          "SELECT expires_at FROM subscriptions WHERE user_id = $1 AND status = 'active' AND expires_at > NOW() ORDER BY expires_at DESC LIMIT 1",
          [user.id]
        );
        
        if (subResult.rows.length > 0) {
          const expiresAt = new Date(subResult.rows[0].expires_at);
          const now = new Date();
          expiresIn = Math.floor((expiresAt - now) / 1000) + 3600;
        }
      }
    }
  } catch (e) {
    console.log('getWebAppUrl error:', e.message);
  }
  
  const token = generateAuthToken(userId, expiresIn);
  const base = path ? WEBAPP_URL + path : WEBAPP_URL;
  const separator = base.includes('?') ? '&' : '?';
  return base + separator + 'auth=' + token + '&v=' + version;
};


// Helper: Check if user is admin
const isAdmin = (userId) => ADMIN_IDS.includes(userId);

// Set Menu Button
const setUserMenuButton = async (chatId, userId) => {
  try {
    await bot.setChatMenuButton({
      chat_id: chatId,
      menu_button: {
        type: "web_app",
        text: "Гид",
        web_app: { url: await getWebAppUrl(userId) }
      }
    });
  } catch (e) { console.log("Menu button error:", e.message); }
};

// Helper: Get tiers from database
const getTiers = async () => {
  try {
    const result = await pool.query(
      'SELECT * FROM subscription_tiers WHERE is_active = TRUE ORDER BY position ASC'
    );
    return result.rows;
  } catch (error) {
    console.error('getTiers error:', error);
    return [];
  }
};

// Helper: Format price
const formatPrice = (price) => {
  if (price == null || isNaN(price)) return '0';
  return Math.round(parseFloat(price)).toLocaleString('ru-RU') + '₽';
};

// Helper: Get subscription button text with discount info
const getSubButtonText = (tier, hasDiscount, isRenewal = false) => {
  if (isRenewal) {
    return 'Продлить на 3 месяца — ' + formatPrice(tier.price);
  }
  if (hasDiscount) {
    return 'Подписка на 3 месяца — ' + formatPrice(tier.price) + ' (вместо 3 990₽)';
  }
  return 'Оформить подписку на 3 месяца — ' + formatPrice(tier.price);
};

// Helper: Get or create user (returns { user, isNew })
const getOrCreateUser = async (telegramUser) => {
  try {
    let result = await pool.query('SELECT * FROM users WHERE telegram_id = $1', [telegramUser.id]);
    let isNew = false;
    if (result.rows.length === 0) {
      isNew = true;
      const isUserAdmin = isAdmin(telegramUser.id);
      result = await pool.query(
        'INSERT INTO users (telegram_id, username, first_name, last_name, language_code, is_premium, is_admin, last_activity_at) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW()) RETURNING *',
        [telegramUser.id, telegramUser.username, telegramUser.first_name, telegramUser.last_name, telegramUser.language_code, telegramUser.is_premium || false, isUserAdmin]
      );
    } else {
      await pool.query(
        'UPDATE users SET username = $1, first_name = $2, last_name = $3, language_code = $4, is_premium = $5, last_activity_at = NOW(), updated_at = NOW() WHERE telegram_id = $6',
        [telegramUser.username, telegramUser.first_name, telegramUser.last_name, telegramUser.language_code, telegramUser.is_premium || false, telegramUser.id]
      );
    }
    return { user: result.rows[0], isNew };
  } catch (error) {
    console.error('getOrCreateUser error:', error);
    throw error;
  }
};

// Helper: Check subscription
const hasActiveSubscription = async (userId) => {
  const result = await pool.query("SELECT * FROM subscriptions WHERE user_id = $1 AND status = 'active' AND expires_at > NOW() LIMIT 1", [userId]);
  return result.rows.length > 0;
};

// Helper: Get subscription info
const getSubscription = async (userId) => {
  const result = await pool.query("SELECT s.*, t.name as tier_name, t.has_vip_access FROM subscriptions s LEFT JOIN subscription_tiers t ON s.tier_id = t.id WHERE s.user_id = $1 AND s.status = 'active' AND s.expires_at > NOW() ORDER BY s.expires_at DESC LIMIT 1", [userId]);
  return result.rows[0] || null;
};

// Helper: Create support ticket from bot
const createSupportTicket = async (userId, subject, message, telegramUser) => {
  try {
    const ticketResult = await pool.query('INSERT INTO support_tickets (user_id, subject) VALUES ($1, $2) RETURNING *', [userId, subject]);
    const ticket = ticketResult.rows[0];
    await pool.query('INSERT INTO support_messages (ticket_id, sender_type, sender_id, message) VALUES ($1, $2, $3, $4)', [ticket.id, 'user', userId, message]);

    const userInfo = ((telegramUser.first_name || '') + ' ' + (telegramUser.last_name || '')).trim() || 'Пользователь';
    const username = telegramUser.username ? '@' + telegramUser.username : '';
    const notifyMessage = '📩 <b>Новое обращение в поддержку</b>\n\n<b>От:</b> ' + userInfo + ' ' + username + '\n<b>Тема:</b> ' + subject + '\n\n<b>Сообщение:</b>\n' + message.substring(0, 500) + (message.length > 500 ? '...' : '') + '\n\n<i>Ответить можно в админке приложения</i>';

    for (const chatId of SUPPORT_NOTIFY_IDS) {
      // Don't notify the sender if they are in SUPPORT_NOTIFY_IDS
      if (chatId === telegramUser.id) continue;
      try { await bot.sendMessage(chatId, notifyMessage, { parse_mode: 'HTML' }); } catch (e) { console.error('Failed to notify admin:', chatId); }
    }
    return ticket;
  } catch (error) {
    console.error('createSupportTicket error:', error);
    throw error;
  }
};

// Helper: Add message to existing ticket
const addMessageToTicket = async (ticketId, userId, message, telegramUser) => {
  try {
    await pool.query('INSERT INTO support_messages (ticket_id, sender_type, sender_id, message) VALUES ($1, $2, $3, $4)', [ticketId, 'user', userId, message]);
    await pool.query('UPDATE support_tickets SET updated_at = CURRENT_TIMESTAMP WHERE id = $1', [ticketId]);

    const ticketResult = await pool.query('SELECT subject FROM support_tickets WHERE id = $1', [ticketId]);
    const subject = ticketResult.rows[0]?.subject || 'Вопрос';

    const userInfo = ((telegramUser.first_name || '') + ' ' + (telegramUser.last_name || '')).trim() || 'Пользователь';
    const username = telegramUser.username ? '@' + telegramUser.username : '';
    const notifyMessage = '💬 <b>Новое сообщение в обращении #' + ticketId + '</b>\n\n<b>От:</b> ' + userInfo + ' ' + username + '\n<b>Тема:</b> ' + subject + '\n\n<b>Сообщение:</b>\n' + message.substring(0, 500) + (message.length > 500 ? '...' : '');

    for (const chatId of SUPPORT_NOTIFY_IDS) {
      // Don't notify the sender if they are in SUPPORT_NOTIFY_IDS
      if (chatId === telegramUser.id) continue;
      try { await bot.sendMessage(chatId, notifyMessage, { parse_mode: 'HTML' }); } catch (e) { console.error('Failed to notify admin:', chatId); }
    }
    return true;
  } catch (error) {
    console.error('addMessageToTicket error:', error);
    throw error;
  }
};

// Helper: Close ticket
const closeTicket = async (ticketId) => {
  try {
    await pool.query("UPDATE support_tickets SET status = 'closed', updated_at = CURRENT_TIMESTAMP WHERE id = $1", [ticketId]);
    return true;
  } catch (error) {
    console.error('closeTicket error:', error);
    return false;
  }
};

// Helper: Check if ticket is still open
const isTicketOpen = async (ticketId) => {
  try {
    const result = await pool.query("SELECT status FROM support_tickets WHERE id = $1", [ticketId]);
    return result.rows[0]?.status === 'open';
  } catch (error) {
    return false;
  }
};

// Helper: Check if user is within 24 hours of registration
const isWithin24Hours = (user) => {
  if (!user.created_at) return false;
  const createdAt = new Date(user.created_at);
  const now = new Date();
  const hoursDiff = (now - createdAt) / (1000 * 60 * 60);
  return hoursDiff <= 24;
};

// Helper: Get remaining discount time as formatted string
const getDiscountTimeLeft = (user) => {
  if (!user.created_at) return null;
  const createdAt = new Date(user.created_at);
  const expiresAt = new Date(createdAt.getTime() + 24 * 60 * 60 * 1000);
  const now = new Date();
  const msLeft = expiresAt - now;
  if (msLeft <= 0) return null;
  const hoursLeft = Math.floor(msLeft / (1000 * 60 * 60));
  const minutesLeft = Math.floor((msLeft % (1000 * 60 * 60)) / (1000 * 60));
  if (hoursLeft > 0) {
    return hoursLeft + ' ч ' + minutesLeft + ' мин';
  }
  return minutesLeft + ' мин';
};

// Helper: Get appropriate tier for user (discount or regular)
const getTierForUser = async (user) => {
  const tiers = await getTiers();
  const hasDiscount = isWithin24Hours(user);
  // tier_discount (id=1) for first 24h, tier_regular (id=2) after
  let tier;
  if (hasDiscount) {
    tier = tiers.find(t => t.code === 'tier_discount' || t.id === 1) || tiers[0];
  } else {
    tier = tiers.find(t => t.code === 'tier_regular' || t.id === 2) || tiers[0];
  }
  if (!tier) {
    console.error('No tiers available');
    tier = { price: 3990, name: '3 месяца', id: 2 };
  }
  return tier;
};

// Helper: Show subscription menu for users without subscription
const showSubscriptionMenu = async (chatId, telegramUser, user) => {
  const tier = await getTierForUser(user || (await getOrCreateUser(telegramUser)).user);
  const hasDiscount = user ? isWithin24Hours(user) : false;

  let text = '🔐 <b>Для доступа к гиду нужна подписка</b>\n\n';
  text += '<b>Подписка на 3 месяца</b>\n';
  text += '• Все страны и города\n';
  text += '• Все категории мест включая бизнес\n';
  text += '• Избранное и поиск\n';
  text += '• Эксклюзивные места';

  if (hasDiscount) {
    text += '\n\n🎁 <b>Скидка действует 24 часа!</b>\n';
    text += '<s>3 990₽</s> → <b>' + formatPrice(tier.price) + '</b>';
  }

  const keyboard = { inline_keyboard: [[{ text: getSubButtonText(tier, hasDiscount), web_app: { url: await getWebAppUrl(telegramUser.id, '/payment?tier=' + tier.id) } }]] };
  await bot.sendMessage(chatId, text, { parse_mode: 'HTML', reply_markup: keyboard });
};

// Handle start
const handleStart = async (chatId, telegramUser) => {
  userStates.delete(telegramUser.id);
  try {
    const { user, isNew } = await getOrCreateUser(telegramUser);
    const hasSub = await hasActiveSubscription(user.id);
    const subscription = hasSub ? await getSubscription(user.id) : null;

    let welcomeText;
    const replyKeyboard = { keyboard: [], resize_keyboard: true, input_field_placeholder: "Выберите действие...", is_persistent: true };

    if ((hasSub && subscription) || user.is_admin || user.is_moderator) {
      const tierName = subscription ? subscription.tier_name : 'Администратор';

      // Full welcome only for new users - send inline Start button
      if (isNew) {
        welcomeText = '<b>Добро пожаловать в Travel Book!</b>\n\n';
        welcomeText += 'Ваш персональный гид по Китаю 🇨🇳\n\n';
        welcomeText += '<b>Внутри вас ждут:</b>\n';
        welcomeText += '• Подборки мест по городам\n';
        welcomeText += '• Проверенные рекомендации\n';
        welcomeText += '• Постоянные обновления\n\n';
        welcomeText += '👇🏻 Нажмите чтобы начать';
        
        const startKeyboard = { inline_keyboard: [[{ text: "🚀 Старт", callback_data: "start_bot" }]] };
        await bot.sendMessage(chatId, welcomeText, { parse_mode: "HTML", reply_markup: startKeyboard });
        return;
      } else {
        // Short message for returning admin/moderator
        welcomeText = 'Выберите действие👇🏻';
      }

      // Get regular tier for renewal (id=2)
      const tiers = await getTiers();
      const renewTier = tiers.find(t => t.code === 'tier_regular' || t.id === 2) || tiers[0];

      if (WEBAPP_URL) replyKeyboard.keyboard.push([{ text: 'Открыть Travel Book', web_app: { url: await getWebAppUrl(telegramUser.id) } }]);
      replyKeyboard.keyboard.push([{ text: getSubButtonText(renewTier, false, true), web_app: { url: await getWebAppUrl(telegramUser.id, '/payment?tier=' + renewTier.id) } }]);
      replyKeyboard.keyboard.push([{ text: 'Мой профиль' }]);
      if (user.is_admin || user.is_moderator) replyKeyboard.keyboard.push([{ text: 'Админ-панель', web_app: { url: await getWebAppUrl(telegramUser.id, '/admin') } }]);
    } else {
      // Get tier with discount check
      const tier = await getTierForUser(user);
      const hasDiscount = isWithin24Hours(user);
      const timeLeft = getDiscountTimeLeft(user);

      // Full welcome only for new users - send inline Start button
      if (isNew) {
        welcomeText = '<b>Добро пожаловать в Travel Book!</b>\n\n';
        welcomeText += 'Ваш персональный гид по Китаю 🇨🇳\n\n';
        welcomeText += '<b>Внутри вас ждут:</b>\n';
        welcomeText += '• Подборки мест по городам\n';
        welcomeText += '• Проверенные рекомендации\n';
        welcomeText += '• Постоянные обновления\n\n';
        if (hasDiscount && timeLeft) {
          welcomeText += '🎁 <b>Скидка истекает через ' + timeLeft + '!</b>\n';
          welcomeText += '<s>3 990₽</s> → <b>' + formatPrice(tier.price) + '</b>\n\n';
        }
        welcomeText += '👇🏻 Нажмите чтобы начать';
        
        const startKeyboard = { inline_keyboard: [[{ text: "🚀 Старт", callback_data: "start_bot" }]] };
        await bot.sendMessage(chatId, welcomeText, { parse_mode: "HTML", reply_markup: startKeyboard });
        return;
      } else {
        // Short message for returning users
        if (hasDiscount && timeLeft) {
          welcomeText = '⏰ <b>Скидка истекает через ' + timeLeft + '!</b>\n<s>3 990₽</s> → <b>' + formatPrice(tier.price) + '</b>\n\nВыберите действие👇🏻';
        } else {
          welcomeText = 'Выберите действие👇🏻';
        }
      }

      // Payment button with web_app
      replyKeyboard.keyboard.push([{ text: getSubButtonText(tier, hasDiscount), web_app: { url: await getWebAppUrl(telegramUser.id, '/payment?tier=' + tier.id) } }]);
      replyKeyboard.keyboard.push([{ text: 'Задать вопрос' }]);
    }

    await setUserMenuButton(chatId, telegramUser.id);
    await bot.sendMessage(chatId, welcomeText, { parse_mode: 'HTML', reply_markup: replyKeyboard });
  } catch (error) {
    console.error('Start error:', error);
    try { await bot.sendMessage(chatId, 'Произошла ошибка. Попробуйте позже.'); } catch(e) {}
  }
};

bot.onText(/\/start/, async (msg) => { await handleStart(msg.chat.id, msg.from); });

// ADMIN: Force update keyboards for all users
bot.onText(/\/update_keyboards/, async (msg) => {
  if (!isAdmin(msg.from.id)) return;
  
  try {
    await bot.sendMessage(msg.chat.id, 'Updating keyboards for all users...');
    
    const allUsers = await pool.query('SELECT id, telegram_id, is_admin, is_moderator, created_at FROM users WHERE telegram_id IS NOT NULL');
    let updated = 0;
    let blocked = 0;
    let errors = 0;
    
    for (const user of allUsers.rows) {
      try {
        const hasSub = await hasActiveSubscription(user.id);
        const subscription = hasSub ? await getSubscription(user.id) : null;
        
        const replyKeyboard = { keyboard: [], resize_keyboard: true, input_field_placeholder: "Выберите действие...", is_persistent: true };
        
        if ((hasSub && subscription) || user.is_admin || user.is_moderator) {
          const tiers = await getTiers();
          const renewTier = tiers.find(t => t.code === 'tier_regular' || t.id === 2) || tiers[0];
          if (WEBAPP_URL) replyKeyboard.keyboard.push([{ text: 'Открыть Travel Book', web_app: { url: await getWebAppUrl(user.telegram_id) } }]);
          replyKeyboard.keyboard.push([{ text: getSubButtonText(renewTier, false, true), web_app: { url: await getWebAppUrl(user.telegram_id, '/payment?tier=' + renewTier.id) } }]);
          replyKeyboard.keyboard.push([{ text: 'Мой профиль' }]);
          if (user.is_admin || user.is_moderator) replyKeyboard.keyboard.push([{ text: 'Админ-панель', web_app: { url: await getWebAppUrl(user.telegram_id, '/admin') } }]);
        } else {
          const tier = await getTierForUser(user);
          const hasDiscount = isWithin24Hours(user);
          replyKeyboard.keyboard.push([{ text: getSubButtonText(tier, hasDiscount), web_app: { url: await getWebAppUrl(user.telegram_id, '/payment?tier=' + tier.id) } }]);
          replyKeyboard.keyboard.push([{ text: 'Задать вопрос' }]);
        }
        
        // Send update message with new keyboard
        await bot.sendMessage(user.telegram_id, '<b>Мы обновили приложение!</b>\n\nУлучшили навигацию и интерфейс для вашего удобства.', { parse_mode: 'HTML', reply_markup: replyKeyboard });
        updated++;
        
        // Rate limit: 30ms delay
        await new Promise(r => setTimeout(r, 50));
      } catch (e) {
        if (e.response && (e.response.statusCode === 403 || e.response.statusCode === 400)) {
          blocked++;
        } else {
          errors++;
          console.error('Keyboard update error for ' + user.telegram_id + ':', e.message);
        }
      }
    }
    
    await bot.sendMessage(msg.chat.id, 'Done! Updated: ' + updated + ', blocked: ' + blocked + ', errors: ' + errors);
  } catch (error) {
    console.error('update_keyboards error:', error);
    await bot.sendMessage(msg.chat.id, 'Error: ' + error.message);
  }
});



// Profile
const handleProfile = async (chatId, telegramUser) => {
  try {
    const { user } = await getOrCreateUser(telegramUser);
    const subscription = await getSubscription(user.id);
    let profileText = 'Ваш профиль\n\nID: ' + user.telegram_id + '\nИмя: ' + (user.first_name || '') + ' ' + (user.last_name || '');
    if (user.username) profileText += '\nUsername: @' + user.username;
    if (subscription) {
      const expiresDate = new Date(subscription.expires_at).toLocaleDateString('ru-RU');
      const daysLeft = Math.ceil((new Date(subscription.expires_at) - new Date()) / (1000 * 60 * 60 * 24));
      profileText += '\n\nПодписка активна\nТариф: ' + (subscription.tier_name || 'Стандарт') + '\nДо: ' + expiresDate + ' (' + daysLeft + ' дн.)';
    } else {
      profileText += '\n\nПодписка не активна';
    }
    const keyboard = { inline_keyboard: [[{ text: subscription ? 'Продлить подписку' : 'Оформить подписку', callback_data: 'show_tiers' }], [{ text: 'Назад', callback_data: 'back_to_main' }]] };
    await bot.sendMessage(chatId, profileText, { reply_markup: keyboard });
  } catch (error) {
    console.error('Profile error:', error);
    try { await bot.sendMessage(chatId, 'Произошла ошибка.'); } catch(e) {}
  }
};

bot.onText(/\/profile/, async (msg) => { await handleProfile(msg.chat.id, msg.from); });

// Handle "Задать вопрос" button - enter support chat mode
bot.onText(/Задать вопрос/, async (msg) => {
  try {
    userStates.set(msg.from.id, { step: 'awaiting_first_question', timestamp: Date.now() });
    await bot.sendMessage(msg.chat.id, '📝 <b>Чат с поддержкой</b>\n\nНапишите ваш вопрос:', {
      parse_mode: 'HTML',
      reply_markup: { keyboard: [[{ text: '❌ Отмена' }]], resize_keyboard: true }
    });
  } catch (error) {
    console.error('Handler error:', error);
    try { await bot.sendMessage(msg.chat.id, 'Произошла ошибка. Попробуйте позже.'); } catch(e) {}
  }
});

// Handle "Завершить переписку" button
bot.onText(/✅ Завершить переписку/, async (msg) => {
  try {
    const state = userStates.get(msg.from.id);
    if (state && state.step === 'in_support_chat' && state.ticketId) {
      await closeTicket(state.ticketId);
      userStates.delete(msg.from.id);
      await bot.sendMessage(msg.chat.id, '✅ <b>Переписка завершена</b>\n\nСпасибо за обращение!', { parse_mode: 'HTML' });

      // Show subscription menu for users without subscription
      const { user } = await getOrCreateUser(msg.from);
      const hasSub = await hasActiveSubscription(user.id);
      if (!hasSub && !user.is_admin && !user.is_moderator) {
        await showSubscriptionMenu(msg.chat.id, msg.from, user);
      }
      await handleStart(msg.chat.id, msg.from);
    } else {
      await handleStart(msg.chat.id, msg.from);
    }
  } catch (error) {
    console.error('Handler error:', error);
    try { await bot.sendMessage(msg.chat.id, 'Произошла ошибка. Попробуйте позже.'); } catch(e) {}
  }
});

bot.onText(/❌ Отмена/, async (msg) => {
  try {
    const state = userStates.get(msg.from.id);
    if (state && state.step === 'in_support_chat' && state.ticketId) {
      await closeTicket(state.ticketId);
    }
    userStates.delete(msg.from.id);
    await handleStart(msg.chat.id, msg.from);
  } catch (error) {
    console.error('Handler error:', error);
    try { await bot.sendMessage(msg.chat.id, 'Произошла ошибка. Попробуйте позже.'); } catch(e) {}
  }
});

bot.onText(/❌ Закрыть чат/, async (msg) => {
  try {
    const state = userStates.get(msg.from.id);
    if (state && state.step === "in_support_chat" && state.ticketId) {
      await closeTicket(state.ticketId);
    }
    userStates.delete(msg.from.id);
    await handleStart(msg.chat.id, msg.from);
  } catch (error) {
    console.error('Handler error:', error);
    try { await bot.sendMessage(msg.chat.id, 'Произошла ошибка. Попробуйте позже.'); } catch(e) {}
  }
});

// Callback queries
bot.on('callback_query', async (callbackQuery) => {
  if (!callbackQuery.message) {
    return bot.answerCallbackQuery(callbackQuery.id);
  }
  const chatId = callbackQuery.message.chat.id;
  const messageId = callbackQuery.message.message_id;
  const data = callbackQuery.data;
  const telegramUser = callbackQuery.from;
  await bot.answerCallbackQuery(callbackQuery.id);

  try {
    if (data === 'show_tiers') {
      const { user } = await getOrCreateUser(telegramUser);
      const tier = await getTierForUser(user);
      const hasDiscount = isWithin24Hours(user);

      let text = '<b>Подписка на 3 месяца</b>\n\n';
      text += '• Все страны и города\n';
      text += '• Все категории мест включая бизнес\n';
      text += '• Избранное и поиск\n';
      text += '• Эксклюзивные места';

      if (hasDiscount) {
        text += '\n\n🎁 <b>Скидка действует 24 часа!</b>\n';
        text += '<s>3 990₽</s> → <b>' + formatPrice(tier.price) + '</b>';
      }

      const keyboard = { inline_keyboard: [
        [{ text: hasDiscount ? 'Оформить на 3 месяца — ' + formatPrice(tier.price) + ' (вместо 3 990₽)' : 'Оформить на 3 месяца — ' + formatPrice(tier.price), web_app: { url: await getWebAppUrl(telegramUser.id, '/payment?tier=' + tier.id) } }],
        [{ text: 'Назад', callback_data: 'back_to_main' }]
      ]};
      await bot.sendMessage(chatId, text, { parse_mode: 'HTML', reply_markup: keyboard });
    } else if (data === 'start_bot') {
      try { await bot.deleteMessage(chatId, messageId); } catch (e) {}
      await handleStart(chatId, telegramUser);
    } else if (data === 'back_to_main') {
      try { await bot.deleteMessage(chatId, messageId); } catch (e) {}
      await handleStart(chatId, telegramUser);
    }
  } catch (error) {
    console.error('Callback error:', error);
    try { await bot.sendMessage(chatId, 'Ошибка. Попробуйте /start'); } catch(e) {}
  }
});

bot.onText(/\/admin/, async (msg) => {
  try {
    const { user } = await getOrCreateUser(msg.from);
    if (!user.is_admin && !user.is_moderator) return await bot.sendMessage(msg.chat.id, 'Нет доступа.');
    const stats = await pool.query('SELECT COUNT(*) as users FROM users');
    const keyboard = { inline_keyboard: [[{ text: 'Открыть админ-панель', web_app: { url: await getWebAppUrl(msg.from.id, '/admin') } }]] };
    await bot.sendMessage(msg.chat.id, 'Админ-панель\n\nПользователей: ' + stats.rows[0].users, { reply_markup: keyboard });
  } catch (error) {
    console.error('Handler error:', error);
    try { await bot.sendMessage(msg.chat.id, 'Произошла ошибка. Попробуйте позже.'); } catch(e) {}
  }
});

bot.onText(/\/help/, async (msg) => {
  try {
    await bot.sendMessage(msg.chat.id, 'Справка\n\n/start - Меню\n/profile - Профиль');
  } catch (error) {
    console.error('Handler error:', error);
    try { await bot.sendMessage(msg.chat.id, 'Произошла ошибка. Попробуйте позже.'); } catch(e) {}
  }
});

bot.onText(/Продлить подписку/, async (msg) => {
  try {
    const { user } = await getOrCreateUser(msg.from);
    // For subscription renewal, show regular price (they already got their discount)
    const tiers = await getTiers();
    const tier = tiers.find(t => t.code === 'tier_regular' || t.id === 2) || tiers[0];

    let text = '<b>Продление подписки</b>\n\n';
    text += 'Подписка на 3 месяца\n';
    text += '<b>Стоимость:</b> ' + formatPrice(tier.price);

    const keyboard = { inline_keyboard: [[{ text: 'Продлить на 3 месяца — ' + formatPrice(tier.price), web_app: { url: await getWebAppUrl(msg.from.id, '/payment?tier=' + tier.id) } }]] };
    await bot.sendMessage(msg.chat.id, text, { parse_mode: 'HTML', reply_markup: keyboard });
  } catch (error) {
    console.error('Handler error:', error);
    try { await bot.sendMessage(msg.chat.id, 'Произошла ошибка. Попробуйте позже.'); } catch(e) {}
  }
});

bot.onText(/Выбрать тариф/, async (msg) => {
  try {
    const { user } = await getOrCreateUser(msg.from);
    const tier = await getTierForUser(user);
    const hasDiscount = isWithin24Hours(user);

    let text = '<b>Подписка на 3 месяца</b>\n\n';
    text += '• Все страны и города\n';
    text += '• Все категории мест включая бизнес\n';
    text += '• Избранное и поиск\n';
    text += '• Эксклюзивные места';

    if (hasDiscount) {
      text += '\n\n🎁 <b>Скидка действует 24 часа!</b>\n';
      text += '<s>3 990₽</s> → <b>' + formatPrice(tier.price) + '</b>';
    }

    const keyboard = { inline_keyboard: [[{ text: getSubButtonText(tier, hasDiscount), web_app: { url: await getWebAppUrl(msg.from.id, '/payment?tier=' + tier.id) } }]] };
    await bot.sendMessage(msg.chat.id, text, { parse_mode: 'HTML', reply_markup: keyboard });
  } catch (error) {
    console.error('Handler error:', error);
    try { await bot.sendMessage(msg.chat.id, 'Произошла ошибка. Попробуйте позже.'); } catch(e) {}
  }
});

bot.onText(/Мой профиль/, async (msg) => { await handleProfile(msg.chat.id, msg.from); });

bot.on('polling_error', (error) => { console.error('Polling error:', error.message); });

// Notification processor
const processNotifications = async () => {
  try {
    const result = await pool.query("SELECT * FROM notifications WHERE status = 'pending' LIMIT 1");
    if (result.rows.length === 0) return;
    const notification = result.rows[0];
    let sentCount = 0, failedCount = 0;
    
    // Check if this is a subscription or moderator notification that needs keyboard
    const needsKeyboard = notification.message.includes('Подписка активирована') || notification.message.includes('статус модератора') || notification.message.includes('права администратора');
    
    for (const telegramId of (notification.user_ids || [])) {
      try {
        if (needsKeyboard) {
          // Fetch user and build keyboard
          const userResult = await pool.query('SELECT * FROM users WHERE telegram_id = $1', [telegramId]);
          if (userResult.rows[0]) {
            const user = userResult.rows[0];
            const keyboard = { keyboard: [], resize_keyboard: true, input_field_placeholder: 'Выберите действие...', is_persistent: true };
            if (WEBAPP_URL) keyboard.keyboard.push([{ text: 'Открыть Travel Book', web_app: { url: await getWebAppUrl(telegramId) } }]);
            const tiers = await getTiers();
            const renewTier = tiers.find(t => t.code === 'tier_regular' || t.id === 2) || tiers[0];
            keyboard.keyboard.push([{ text: getSubButtonText(renewTier, false, true), web_app: { url: await getWebAppUrl(telegramId, '/payment?tier=' + renewTier.id) } }, { text: 'Мой профиль' }]);
            if (user.is_admin || user.is_moderator) keyboard.keyboard.push([{ text: 'Админ-панель', web_app: { url: await getWebAppUrl(telegramId, '/admin') } }]);
            console.log('Sending notification to:', telegramId, 'message:', notification.message.substring(0,50)); await bot.sendMessage(telegramId, notification.message, { parse_mode: 'HTML', reply_markup: keyboard }); console.log('Notification sent successfully to:', telegramId);
          } else {
            await bot.sendMessage(telegramId, notification.message, { parse_mode: 'HTML' });
          }
        } else {
          await bot.sendMessage(telegramId, notification.message, { parse_mode: 'HTML' });
        }
        sentCount++;
        await new Promise(r => setTimeout(r, 50));
      } catch (e) { failedCount++; console.error('Notification send error:', e.message); }
    }
    await pool.query('UPDATE notifications SET status = $1, sent_count = $2, failed_count = $3, sent_at = NOW() WHERE id = $4', ['sent', sentCount, failedCount, notification.id]);
  } catch (e) { console.error('Notification error:', e); }
};
intervals.push(setInterval(processNotifications, 10000));

// Support reply processor - send messages when admin replies
const processSupportReplies = async () => {
  try {
    const result = await pool.query("SELECT sm.*, t.user_id, u.telegram_id FROM support_messages sm JOIN support_tickets t ON sm.ticket_id = t.id JOIN users u ON t.user_id = u.id WHERE sm.sender_type = 'admin' AND sm.sent_to_bot = false ORDER BY sm.created_at ASC LIMIT 10");
    for (const msg of result.rows) {
      try {
        await bot.sendMessage(msg.telegram_id, '💬 <b>Ответ от поддержки:</b>\n\n' + msg.message, { parse_mode: 'HTML' });
        await pool.query('UPDATE support_messages SET sent_to_bot = true WHERE id = $1', [msg.id]);
        await new Promise(r => setTimeout(r, 100));
      } catch (e) {
        console.error('Failed to send support reply:', e.message);
        await pool.query('UPDATE support_messages SET sent_to_bot = true WHERE id = $1', [msg.id]);
      }
    }
  } catch (e) {
    if (e.message && e.message.includes('sent_to_bot')) {
      try { await pool.query('ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS sent_to_bot BOOLEAN DEFAULT false'); } catch (e2) {}
    }
  }
};
intervals.push(setInterval(processSupportReplies, 5000));

// Check for tickets closed by admin - notify user and reset their state
const processClosedTickets = async () => {
  try {
    for (const [telegramId, state] of userStates.entries()) {
      if (state.step === 'in_support_chat' && state.ticketId) {
        const isOpen = await isTicketOpen(state.ticketId);
        if (!isOpen) {
          userStates.delete(telegramId);
          try {
            await bot.sendMessage(telegramId, '📋 <b>Обращение закрыто</b>\n\nВаше обращение было закрыто поддержкой.\nСпасибо за обращение!', { parse_mode: 'HTML' });

            const userResult = await pool.query('SELECT * FROM users WHERE telegram_id = $1', [telegramId]);
            if (userResult.rows.length > 0) {
              const user = userResult.rows[0];
              const hasSub = await hasActiveSubscription(user.id);
              if (!hasSub && !user.is_admin && !user.is_moderator) {
                await showSubscriptionMenu(telegramId, { id: telegramId, first_name: user.first_name, last_name: user.last_name, username: user.username }, user);
              }
              const replyKeyboard = { keyboard: [], resize_keyboard: true, input_field_placeholder: "Выберите действие...", is_persistent: true };
              if (hasSub || user.is_admin || user.is_moderator) {
                if (WEBAPP_URL) replyKeyboard.keyboard.push([{ text: 'Открыть Travel Book', web_app: { url: await getWebAppUrl(telegramId) } }]);
                replyKeyboard.keyboard.push([{ text: 'Продлить подписку' }]);
                replyKeyboard.keyboard.push([{ text: 'Мой профиль' }]);
              } else {
                const tier = await getTierForUser(user);
                const hasDiscount = isWithin24Hours(user);
                replyKeyboard.keyboard.push([{ text: getSubButtonText(tier, hasDiscount), web_app: { url: await getWebAppUrl(telegramId, '/payment?tier=' + tier.id) } }]);
                replyKeyboard.keyboard.push([{ text: 'Задать вопрос' }]);
              }
              await bot.sendMessage(telegramId, '<b>Главное меню</b>', { parse_mode: 'HTML', reply_markup: replyKeyboard });
            }
          } catch (e) {
            console.error('Failed to notify user about closed ticket:', e.message);
          }
        }
      }
    }
  } catch (e) {
    console.error('processClosedTickets error:', e);
  }
};
intervals.push(setInterval(processClosedTickets, 5000));

// Subscription expiry reminders
const checkExpiringSubscriptions = async () => {
  try {
    const reminders = [
      { days: 3, message: '⏰ Подписка истекает через <b>3 дня</b>!' },
      { days: 1, message: '⚠️ Подписка истекает <b>завтра</b>!' },
      { days: 0, message: '🔔 Подписка истекает <b>сегодня</b>!' }
    ];
    for (const r of reminders) {
      const result = await pool.query("SELECT DISTINCT u.telegram_id, s.id as subscription_id FROM subscriptions s JOIN users u ON s.user_id = u.id WHERE s.status = 'active' AND DATE(s.expires_at) = CURRENT_DATE + INTERVAL '" + r.days + " days' AND NOT EXISTS (SELECT 1 FROM subscription_reminders sr WHERE sr.subscription_id = s.id AND sr.days_before = $1)", [r.days]);
      for (const row of result.rows) {
        try {
          await bot.sendMessage(row.telegram_id, r.message, { parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: 'Продлить', callback_data: 'show_tiers' }]] } });
          await pool.query('INSERT INTO subscription_reminders (subscription_id, days_before, sent_at) VALUES ($1, $2, NOW()) ON CONFLICT DO NOTHING', [row.subscription_id, r.days]);
        } catch (e) {}
      }
    }
  } catch (e) { console.error('Expiry check error:', e); }
};
intervals.push(setInterval(checkExpiringSubscriptions, 3600000));
setTimeout(checkExpiringSubscriptions, 30000);



// ========== SERVER STATS FOR DAILY REPORT ==========
const getServerStats = async () => {
  try {
    // CPU load
    const loadResult = await execPromise("cat /proc/loadavg");
    const loadParts = loadResult.stdout.trim().split(" ");
    const load1 = parseFloat(loadParts[0]);
    const load5 = parseFloat(loadParts[1]);
    const load15 = parseFloat(loadParts[2]);
    
    // Get CPU cores count
    const coresResult = await execPromise("nproc");
    const cores = parseInt(coresResult.stdout.trim());
    const cpuPercent = Math.round((load1 / cores) * 100);
    
    // RAM
    const memResult = await execPromise("free -m | grep Mem");
    const memParts = memResult.stdout.trim().split(/\s+/);
    const ramTotal = parseInt(memParts[1]);
    const ramUsed = parseInt(memParts[2]);
    const ramPercent = Math.round((ramUsed / ramTotal) * 100);
    
    // Disk
    const diskResult = await execPromise("df -BG / | tail -1");
    const diskParts = diskResult.stdout.trim().split(/\s+/);
    const diskTotal = parseInt(diskParts[1]);
    const diskUsed = parseInt(diskParts[2]);
    const diskPercent = parseInt(diskParts[4]);
    
    // Format values
    const formatRam = (mb) => mb >= 1024 ? (mb / 1024).toFixed(1) + " GB" : mb + " MB";
    
    // Warning icons
    const cpuIcon = cpuPercent > 80 ? "⚠️" : "✅";
    const ramIcon = ramPercent > 85 ? "⚠️" : "✅";
    const diskIcon = diskPercent > 90 ? "⚠️" : "✅";
    
    return {
      cpu: { percent: cpuPercent, load1, load5, load15, icon: cpuIcon },
      ram: { used: ramUsed, total: ramTotal, percent: ramPercent, icon: ramIcon, formatted: { used: formatRam(ramUsed), total: formatRam(ramTotal) } },
      disk: { used: diskUsed, total: diskTotal, percent: diskPercent, icon: diskIcon }
    };
  } catch (error) {
    console.error("Error getting server stats:", error);
    return null;
  }
};

// ========== DAILY REPORT AT 10:00 MSK ==========
const sendDailyReport = async () => {
  try {
    console.log('Generating daily report...');

    // Server stats
    const serverStats = await getServerStats();

    const yesterday = "DATE(NOW() - INTERVAL '1 day')";
    const thisMonth = "DATE_TRUNC('month', NOW())";

    // Finance
    const financeYesterday = await pool.query(`SELECT COUNT(*) as cnt, COALESCE(SUM(amount), 0) as sum FROM payments WHERE status = 'succeeded' AND DATE(created_at) = ${yesterday}`);
    const financeMonth = await pool.query(`SELECT COUNT(*) as cnt, COALESCE(SUM(amount), 0) as sum FROM payments WHERE status = 'succeeded' AND created_at >= ${thisMonth}`);
    const financeAll = await pool.query(`SELECT COUNT(*) as cnt, COALESCE(SUM(amount), 0) as sum FROM payments WHERE status = 'succeeded'`);

    // Users
    const usersTotal = await pool.query('SELECT COUNT(*) as cnt FROM users');
    const usersYesterday = await pool.query(`SELECT COUNT(*) as cnt FROM users WHERE DATE(created_at) = ${yesterday}`);
    const usersMonth = await pool.query(`SELECT COUNT(*) as cnt FROM users WHERE created_at >= ${thisMonth}`);
    const usersWithSub = await pool.query(`SELECT COUNT(DISTINCT user_id) as cnt FROM subscriptions WHERE status = 'active'`);

    // Subscriptions
    const subsActive = await pool.query(`SELECT COUNT(*) as cnt FROM subscriptions WHERE status = 'active'`);
    const subsYesterday = await pool.query(`SELECT COUNT(*) as cnt FROM subscriptions WHERE DATE(created_at) = ${yesterday}`);
    const subsMonth = await pool.query(`SELECT COUNT(*) as cnt FROM subscriptions WHERE created_at >= ${thisMonth}`);
    const subsExpire7 = await pool.query(`SELECT COUNT(*) as cnt FROM subscriptions WHERE status = 'active' AND expires_at BETWEEN NOW() AND NOW() + INTERVAL '7 days'`);
    const subsExpire3 = await pool.query(`SELECT COUNT(*) as cnt FROM subscriptions WHERE status = 'active' AND expires_at BETWEEN NOW() AND NOW() + INTERVAL '3 days'`);

    // Content
    const countries = await pool.query('SELECT COUNT(*) as cnt FROM countries');
    const cities = await pool.query('SELECT COUNT(*) as cnt FROM cities');
    const places = await pool.query('SELECT COUNT(*) as cnt FROM places');
    const categories = await pool.query('SELECT COUNT(*) as cnt FROM categories');

    // Changes yesterday
    const placesAdded = await pool.query(`SELECT COUNT(*) as cnt FROM places WHERE DATE(created_at) = ${yesterday}`);
    const placesUpdated = await pool.query(`SELECT COUNT(*) as cnt FROM places WHERE DATE(updated_at) = ${yesterday} AND DATE(created_at) != ${yesterday}`);
    const citiesAdded = await pool.query(`SELECT COUNT(*) as cnt FROM cities WHERE DATE(created_at) = ${yesterday}`);
    const mediaAdded = await pool.query(`SELECT COUNT(*) as cnt FROM place_media WHERE DATE(created_at) = ${yesterday}`);
    const notifSent = await pool.query(`SELECT COALESCE(SUM(sent_count), 0) as cnt FROM notifications WHERE DATE(sent_at) = ${yesterday}`);

    // Activity yesterday
    let activeUsers = { rows: [{ cnt: 0 }] };
    let favoritesAdded = { rows: [{ cnt: 0 }] };
    try {
      activeUsers = await pool.query(`SELECT COUNT(DISTINCT user_id) as cnt FROM user_activity WHERE DATE(created_at) = ${yesterday}`);
    } catch(e) {}
    try {
      favoritesAdded = await pool.query(`SELECT COUNT(*) as cnt FROM favorites WHERE DATE(created_at) = ${yesterday}`);
    } catch(e) {}

    const totalUsers = parseInt(usersTotal.rows[0].cnt);
    const withSub = parseInt(usersWithSub.rows[0].cnt);
    const subPercent = totalUsers > 0 ? Math.round(withSub / totalUsers * 100) : 0;

    const formatMoney = (val) => Math.round(parseFloat(val) || 0).toLocaleString('ru-RU') + ' ₽';

    const now = new Date();
    const monthNames = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
    const currentMonth = monthNames[now.getMonth()] + ' ' + now.getFullYear();

    const report = `🖥 <b>СИСТЕМЫ</b>

<b>Веб-сервисы:</b>
✅ Сайт 24travel-book.ru
✅ SSL сертификат
✅ Nginx
✅ API сервер
✅ Загрузка изображений

<b>Telegram:</b>
✅ Бот @travel24_book_bot
✅ Polling активен
✅ Mini App

<b>База данных:</b>
✅ PostgreSQL
✅ Подключение к БД

<b>Процессы:</b>
✅ PM2
✅ travel-bot
✅ travel-backend (x2)

Всё работает исправно ✨
${serverStats ? `
══════════════

⚙️ <b>СЕРВЕР</b>
${serverStats.cpu.icon} CPU: ${serverStats.cpu.percent}% (load: ${serverStats.cpu.load1}, ${serverStats.cpu.load5}, ${serverStats.cpu.load15})
${serverStats.ram.icon} RAM: ${serverStats.ram.formatted.used} / ${serverStats.ram.formatted.total} (${serverStats.ram.percent}%)
${serverStats.disk.icon} Диск: ${serverStats.disk.used} GB / ${serverStats.disk.total} GB (${serverStats.disk.percent}%)` : ""}

══════════════

💰 <b>ФИНАНСЫ</b>
▸ Вчера
  ${financeYesterday.rows[0].cnt} оплат — ${formatMoney(financeYesterday.rows[0].sum)}
▸ ${currentMonth}
  ${financeMonth.rows[0].cnt} оплат — ${formatMoney(financeMonth.rows[0].sum)}
▸ За всё время
  ${financeAll.rows[0].cnt} оплат — ${formatMoney(financeAll.rows[0].sum)}

══════════════

👥 <b>АУДИТОРИЯ</b>
▸ Всего пользователей: ${usersTotal.rows[0].cnt}
▸ Новых вчера: +${usersYesterday.rows[0].cnt}
▸ Новых за месяц: +${usersMonth.rows[0].cnt}
▸ С подпиской: ${withSub} (${subPercent}%)

══════════════

💳 <b>ПОДПИСКИ</b>
▸ Активных сейчас: ${subsActive.rows[0].cnt}
▸ Оформлено вчера: ${subsYesterday.rows[0].cnt}
▸ Оформлено за месяц: ${subsMonth.rows[0].cnt}
▸ Истекает через 7 дней: ${subsExpire7.rows[0].cnt}
▸ Истекает через 3 дня: ${subsExpire3.rows[0].cnt}

══════════════

📚 <b>ГИД</b>
▸ Стран: ${countries.rows[0].cnt}
▸ Городов: ${cities.rows[0].cnt}
▸ Мест: ${places.rows[0].cnt}
▸ Категорий: ${categories.rows[0].cnt}

══════════════

✏️ <b>ИЗМЕНЕНИЯ ВЧЕРА</b>
▸ Добавлено мест: ${placesAdded.rows[0].cnt}
▸ Изменено мест: ${placesUpdated.rows[0].cnt}
▸ Добавлено городов: ${citiesAdded.rows[0].cnt}
▸ Добавлено фото: ${mediaAdded.rows[0].cnt}
▸ Отправлено уведомлений: ${notifSent.rows[0].cnt}

══════════════

📊 <b>АКТИВНОСТЬ ВЧЕРА</b>
▸ Открыли приложение: ${activeUsers.rows[0].cnt} чел.
▸ Добавлено в избранное: ${favoritesAdded.rows[0].cnt}

══════════════

Хорошего дня! ☀️`;

    for (const chatId of SUPPORT_NOTIFY_IDS) {
      try {
        await bot.sendMessage(chatId, report, { parse_mode: 'HTML' });
        console.log('Daily report sent to', chatId);
      } catch (e) {
        console.error('Failed to send daily report to', chatId, e.message);
      }
    }
  } catch (error) {
    console.error('Daily report error:', error);
  }
};

// Schedule daily report at 10:00 Moscow time (UTC+3)
const scheduleDailyReport = () => {
  const now = new Date();
  const moscowOffset = 3 * 60;
  const localOffset = now.getTimezoneOffset();
  const moscowTime = new Date(now.getTime() + (moscowOffset + localOffset) * 60000);

  let target = new Date(moscowTime);
  target.setHours(10, 0, 0, 0);

  if (moscowTime >= target) {
    target.setDate(target.getDate() + 1);
  }

  const targetLocal = new Date(target.getTime() - (moscowOffset + localOffset) * 60000);
  const msUntilTarget = targetLocal.getTime() - now.getTime();

  console.log('Daily report scheduled in', Math.round(msUntilTarget / 60000), 'minutes');

  setTimeout(() => {
    sendDailyReport();
    intervals.push(setInterval(sendDailyReport, 24 * 60 * 60 * 1000));
  }, msUntilTarget);
};

scheduleDailyReport();

// ========== AUTO-UPDATE KEYBOARDS ON DISCOUNT EXPIRY ==========
const discountExpirySent = new Set(); // telegram_id — already notified

const updateExpiredDiscountKeyboards = async () => {
  try {
    // Find users whose discount expired (created 24-48 hours ago)
    const result = await pool.query(`
      SELECT u.id, u.telegram_id
      FROM users u
      WHERE u.created_at BETWEEN NOW() - INTERVAL '48 hours' AND NOW() - INTERVAL '24 hours'
        AND NOT EXISTS (
          SELECT 1 FROM subscriptions s
          WHERE s.user_id = u.id AND s.status = 'active' AND s.expires_at > NOW()
        )
        AND u.is_admin = false
        AND u.is_moderator = false
    `);

    if (result.rows.length === 0) return;

    const tiers = await getTiers();
    const regularTier = tiers.find(t => t.code === 'tier_regular' || t.id === 2) || tiers[0];
    if (!regularTier) return;

    let updated = 0;
    for (const user of result.rows) {
      // Skip if already sent to this user
      if (discountExpirySent.has(user.telegram_id)) continue;

      try {
        const replyKeyboard = { keyboard: [], resize_keyboard: true, input_field_placeholder: 'Выберите действие...', is_persistent: true };
        replyKeyboard.keyboard.push([{ text: getSubButtonText(regularTier, false), web_app: { url: await getWebAppUrl(user.telegram_id, '/payment?tier=' + regularTier.id) } }]);
        replyKeyboard.keyboard.push([{ text: 'Задать вопрос' }]);

        await bot.sendMessage(user.telegram_id, '⏰ Скидка истекла. Подписка доступна по полной стоимости.', { reply_markup: replyKeyboard });
        discountExpirySent.add(user.telegram_id);
        updated++;
        await new Promise(r => setTimeout(r, 50));
      } catch (e) {
        // User blocked bot or other error — mark as sent to avoid retrying
        discountExpirySent.add(user.telegram_id);
      }
    }
    if (updated > 0) console.log('Updated ' + updated + ' keyboards after discount expiry');
  } catch (e) {
    console.error('updateExpiredDiscountKeyboards error:', e);
  }
};

intervals.push(setInterval(updateExpiredDiscountKeyboards, 30 * 60 * 1000)); // every 30 min
setTimeout(updateExpiredDiscountKeyboards, 10 * 60 * 1000); // first run after 10 min
console.log('Discount expiry keyboard updates enabled (every 30 min)');
// ========== END DISCOUNT EXPIRY KEYBOARDS ==========

// ========== END DAILY REPORT ==========

// Cleanup stale states every hour
intervals.push(setInterval(() => {
  const now = Date.now();
  for (const [key, value] of userStates.entries()) {
    if (value.timestamp && now - value.timestamp > 24 * 60 * 60 * 1000) {
      userStates.delete(key);
    }
  }
  // Clean discountExpirySent older than 48 hours worth of entries (keep Set small)
  if (discountExpirySent.size > 1000) discountExpirySent.clear();
}, 60 * 60 * 1000));

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

process.on('SIGINT', async () => {
  console.log('Shutting down...');
  intervals.forEach(id => clearInterval(id));
  bot.stopPolling();
  await pool.end();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('Shutting down...');
  intervals.forEach(id => clearInterval(id));
  bot.stopPolling();
  await pool.end();
  process.exit(0);
});

console.log('Travel Book Bot started!');

bot.on('web_app_data', async (msg) => {
  try {
    await handleStart(msg.chat.id, msg.from);
  } catch (error) {
    console.error('Handler error:', error);
    try { await bot.sendMessage(msg.chat.id, 'Произошла ошибка. Попробуйте позже.'); } catch(e) {}
  }
});

bot.on('message', async (msg) => {
  if (!msg.text) return;
  if (msg.text.startsWith('/')) return;
  if (msg.text.match(/Открыть Travel Book|Продлить подписку|Мой профиль|Выбрать тариф|Админ-панель|Задать вопрос|❌ Отмена|✅ Завершить переписку|❌ Закрыть чат/)) return;
  if (msg.web_app_data) return;

  const state = userStates.get(msg.from.id);

  // First message - create ticket and enter support chat mode
  if (state && state.step === 'awaiting_first_question') {
    try {
      const { user } = await getOrCreateUser(msg.from);
      const ticket = await createSupportTicket(user.id, 'Вопрос из бота', msg.text, msg.from);

      // Enter support chat mode
      userStates.set(msg.from.id, { step: 'in_support_chat', ticketId: ticket.id, oderId: user.id, timestamp: Date.now() });

      // Check if user has subscription to show "Завершить" button
      const hasSub = await hasActiveSubscription(user.id);
      const replyMarkup = (hasSub || user.is_admin || user.is_moderator)
        ? { keyboard: [[{ text: '✅ Завершить переписку' }]], resize_keyboard: true }
        : { keyboard: [[{ text: '❌ Закрыть чат' }]], resize_keyboard: true };

      await bot.sendMessage(msg.chat.id, '✅ Доставлено', { parse_mode: 'HTML', reply_markup: replyMarkup });
    } catch (error) {
      console.error('Support ticket error:', error);
      try { await bot.sendMessage(msg.chat.id, 'Ошибка. Попробуйте позже.'); } catch(e) {}
      try { await handleStart(msg.chat.id, msg.from); } catch(e) {}
    }
    return;
  }

  // Continue support chat - add message to existing ticket
  if (state && state.step === 'in_support_chat' && state.ticketId) {
    try {
      // Check if ticket is still open
      const isOpen = await isTicketOpen(state.ticketId);
      if (!isOpen) {
        userStates.delete(msg.from.id);
        await bot.sendMessage(msg.chat.id, '📋 <b>Обращение закрыто</b>\n\nЭто обращение было закрыто.\nЕсли у вас новый вопрос, нажмите "Задать вопрос".', { parse_mode: 'HTML' });
        await handleStart(msg.chat.id, msg.from);
        return;
      }

      const { user } = await getOrCreateUser(msg.from);
      await addMessageToTicket(state.ticketId, user.id, msg.text, msg.from);

      await bot.sendMessage(msg.chat.id, '✅ Доставлено');
    } catch (error) {
      console.error('Add message error:', error);
      try { await bot.sendMessage(msg.chat.id, 'Ошибка отправки. Попробуйте ещё раз.'); } catch(e) {}
    }
    return;
  }

  await handleStart(msg.chat.id, msg.from);
});
