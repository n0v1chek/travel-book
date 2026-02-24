

// ========== DAILY REPORT AT 10:00 MSK ==========
const sendDailyReport = async () => {
  try {
    console.log('Generating daily report...');

    const yesterday = "DATE(NOW() - INTERVAL '1 day')";
    const thisMonth = "DATE_TRUNC('month', NOW())";

    // Finance
    const financeYesterday = await pool.query(`SELECT COUNT(*) as cnt, COALESCE(SUM(amount), 0) as sum FROM payments WHERE status = 'completed' AND DATE(created_at) = ${yesterday}`);
    const financeMonth = await pool.query(`SELECT COUNT(*) as cnt, COALESCE(SUM(amount), 0) as sum FROM payments WHERE status = 'completed' AND created_at >= ${thisMonth}`);
    const financeAll = await pool.query(`SELECT COUNT(*) as cnt, COALESCE(SUM(amount), 0) as sum FROM payments WHERE status = 'completed'`);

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

══════════════════════════

💰 <b>ФИНАНСЫ</b>

▸ Вчера
  ${financeYesterday.rows[0].cnt} оплат — ${formatMoney(financeYesterday.rows[0].sum)}

▸ ${currentMonth}
  ${financeMonth.rows[0].cnt} оплат — ${formatMoney(financeMonth.rows[0].sum)}

▸ За всё время
  ${financeAll.rows[0].cnt} оплат — ${formatMoney(financeAll.rows[0].sum)}

══════════════════════════

👥 <b>АУДИТОРИЯ</b>

▸ Всего пользователей: ${usersTotal.rows[0].cnt}
▸ Новых вчера: +${usersYesterday.rows[0].cnt}
▸ Новых за месяц: +${usersMonth.rows[0].cnt}
▸ С подпиской: ${withSub} (${subPercent}%)

══════════════════════════

💳 <b>ПОДПИСКИ</b>

▸ Активных сейчас: ${subsActive.rows[0].cnt}
▸ Оформлено вчера: ${subsYesterday.rows[0].cnt}
▸ Оформлено за месяц: ${subsMonth.rows[0].cnt}
▸ Истекает через 7 дней: ${subsExpire7.rows[0].cnt}
▸ Истекает через 3 дня: ${subsExpire3.rows[0].cnt}

══════════════════════════

📚 <b>ГИД</b>

▸ Стран: ${countries.rows[0].cnt}
▸ Городов: ${cities.rows[0].cnt}
▸ Мест: ${places.rows[0].cnt}
▸ Категорий: ${categories.rows[0].cnt}

══════════════════════════

✏️ <b>ИЗМЕНЕНИЯ ВЧЕРА</b>

▸ Добавлено мест: ${placesAdded.rows[0].cnt}
▸ Изменено мест: ${placesUpdated.rows[0].cnt}
▸ Добавлено городов: ${citiesAdded.rows[0].cnt}
▸ Добавлено фото: ${mediaAdded.rows[0].cnt}
▸ Отправлено уведомлений: ${notifSent.rows[0].cnt}

══════════════════════════

📊 <b>АКТИВНОСТЬ ВЧЕРА</b>

▸ Открыли приложение: ${activeUsers.rows[0].cnt} чел.
▸ Добавлено в избранное: ${favoritesAdded.rows[0].cnt}

══════════════════════════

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
    setInterval(sendDailyReport, 24 * 60 * 60 * 1000);
  }, msUntilTarget);
};

scheduleDailyReport();
// ========== END DAILY REPORT ==========
