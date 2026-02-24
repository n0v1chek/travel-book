const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, moderatorMiddleware } = require('../middlewares/auth');

// Telegram IDs для уведомлений о новых обращениях
const SUPPORT_NOTIFY_IDS = [143339923, 312574425]; // Михаил и Елизавета
const BOT_TOKEN = process.env.BOT_TOKEN;

// Функция отправки уведомления в Telegram
async function sendTelegramNotification(chatId, message) {
  if (!BOT_TOKEN) return;
  try {
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: 'HTML'
      })
    });
  } catch (error) {
    console.error('Failed to send Telegram notification:', error);
  }
}

// Получить количество непрочитанных сообщений для пользователя
router.get('/unread-count', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT COUNT(*) as count FROM support_messages sm
       JOIN support_tickets t ON sm.ticket_id = t.id
       WHERE t.user_id = $1
         AND sm.sender_type = 'admin'
         AND sm.is_read_by_user = false`,
      [req.user.id]
    );
    res.json({ count: parseInt(result.rows[0].count) || 0 });
  } catch (error) {
    console.error('Get unread count error:', error);
    res.json({ count: 0 });
  }
});

// Получить количество непрочитанных тикетов для админа
router.get('/admin/unread-count', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT COUNT(DISTINCT t.id) as count FROM support_tickets t
       JOIN support_messages sm ON sm.ticket_id = t.id
       WHERE sm.sender_type = 'user'
         AND sm.is_read_by_admin = false
         AND t.status != 'closed'`
    );
    res.json({ count: parseInt(result.rows[0].count) || 0 });
  } catch (error) {
    console.error('Get admin unread count error:', error);
    res.json({ count: 0 });
  }
});

// Получить тикеты пользователя
router.get('/tickets', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT t.*,
        (SELECT COUNT(*) FROM support_messages WHERE ticket_id = t.id AND sender_type = 'admin' AND is_read_by_user = false) as unread_count
       FROM support_tickets t
       WHERE t.user_id = $1
       ORDER BY t.updated_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Get tickets error:', error);
    res.status(500).json({ error: 'Ошибка загрузки обращений' });
  }
});

// Создать тикет
router.post('/tickets', authMiddleware, async (req, res) => {
  try {
    const { subject, message } = req.body;
    if (!subject || !message) {
      return res.status(400).json({ error: 'Заполните тему и сообщение' });
    }

    const ticketResult = await db.query(
      'INSERT INTO support_tickets (user_id, subject) VALUES ($1, $2) RETURNING *',
      [req.user.id, subject]
    );
    const ticket = ticketResult.rows[0];

    await db.query(
      'INSERT INTO support_messages (ticket_id, sender_type, sender_id, message) VALUES ($1, $2, $3, $4)',
      [ticket.id, 'user', req.user.id, message]
    );

    // Отправляем уведомления админам
    const userInfo = `${req.user.first_name || ''} ${req.user.last_name || ''}`.trim() || 'Пользователь';
    const username = req.user.username ? `@${req.user.username}` : '';

    const notifyMessage = `📩 <b>Новое обращение в поддержку</b>

<b>От:</b> ${userInfo} ${username}
<b>Тема:</b> ${subject}

<b>Сообщение:</b>
${message.substring(0, 500)}${message.length > 500 ? '...' : ''}`;

    for (const chatId of SUPPORT_NOTIFY_IDS) {
      sendTelegramNotification(chatId, notifyMessage);
    }

    res.json(ticket);
  } catch (error) {
    console.error('Create ticket error:', error);
    res.status(500).json({ error: 'Ошибка создания обращения' });
  }
});

// Получить сообщения тикета
router.get('/tickets/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const ticketResult = await db.query(
      'SELECT * FROM support_tickets WHERE id = $1',
      [id]
    );

    if (ticketResult.rows.length === 0) {
      return res.status(404).json({ error: 'Обращение не найдено' });
    }

    const ticket = ticketResult.rows[0];
    const isAdmin = req.user.is_admin || req.user.is_moderator;

    if (ticket.user_id !== req.user.id && !isAdmin) {
      return res.status(403).json({ error: 'Нет доступа' });
    }

    // Помечаем сообщения как прочитанные
    const isTicketOwner = ticket.user_id === req.user.id;

    if (isTicketOwner) {
      // Владелец тикета читает ответы от поддержки
      await db.query(
        'UPDATE support_messages SET is_read_by_user = true WHERE ticket_id = $1 AND sender_type = $2',
        [id, 'admin']
      );
    }
    if (isAdmin && !isTicketOwner) {
      // Админ читает чужой тикет
      await db.query(
        'UPDATE support_messages SET is_read_by_admin = true WHERE ticket_id = $1 AND sender_type = $2',
        [id, 'user']
      );
    }

    const messagesResult = await db.query(
      'SELECT * FROM support_messages WHERE ticket_id = $1 ORDER BY created_at ASC',
      [id]
    );

    res.json({ ticket, messages: messagesResult.rows });
  } catch (error) {
    console.error('Get ticket error:', error);
    res.status(500).json({ error: 'Ошибка загрузки обращения' });
  }
});

// Отправить сообщение в тикет
router.post('/tickets/:id/messages', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { message } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Введите сообщение' });
    }

    const ticketResult = await db.query(
      'SELECT t.*, u.first_name, u.last_name, u.username, u.telegram_id FROM support_tickets t LEFT JOIN users u ON t.user_id = u.id WHERE t.id = $1',
      [id]
    );

    if (ticketResult.rows.length === 0) {
      return res.status(404).json({ error: 'Обращение не найдено' });
    }

    const ticket = ticketResult.rows[0];
    const isAdmin = req.user.is_admin || req.user.is_moderator;

    if (ticket.user_id !== req.user.id && !isAdmin) {
      return res.status(403).json({ error: 'Нет доступа' });
    }

    const senderType = isAdmin ? 'admin' : 'user';

    await db.query(
      'INSERT INTO support_messages (ticket_id, sender_type, sender_id, message) VALUES ($1, $2, $3, $4)',
      [id, senderType, req.user.id, message]
    );

    await db.query(
      'UPDATE support_tickets SET updated_at = CURRENT_TIMESTAMP WHERE id = $1',
      [id]
    );

    // Если пользователь пишет - уведомляем админов
    if (!isAdmin) {
      const userInfo = `${req.user.first_name || ''} ${req.user.last_name || ''}`.trim() || 'Пользователь';
      const username = req.user.username ? `@${req.user.username}` : '';

      const notifyMessage = `💬 <b>Новое сообщение в обращении #${id}</b>

<b>От:</b> ${userInfo} ${username}
<b>Тема:</b> ${ticket.subject}

<b>Сообщение:</b>
${message.substring(0, 500)}${message.length > 500 ? '...' : ''}`;

      for (const chatId of SUPPORT_NOTIFY_IDS) {
        sendTelegramNotification(chatId, notifyMessage);
      }
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Ошибка отправки сообщения' });
  }
});

// Закрыть тикет
router.post('/tickets/:id/close', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const ticketResult = await db.query(
      'SELECT * FROM support_tickets WHERE id = $1',
      [id]
    );

    if (ticketResult.rows.length === 0) {
      return res.status(404).json({ error: 'Обращение не найдено' });
    }

    const ticket = ticketResult.rows[0];
    const isAdmin = req.user.is_admin || req.user.is_moderator;

    if (ticket.user_id !== req.user.id && !isAdmin) {
      return res.status(403).json({ error: 'Нет доступа' });
    }

    await db.query(
      'UPDATE support_tickets SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      ['closed', id]
    );

    res.json({ success: true });
  } catch (error) {
    console.error('Close ticket error:', error);
    res.status(500).json({ error: 'Ошибка закрытия обращения' });
  }
});

// ADMIN: Все тикеты
router.get('/admin/tickets', authMiddleware, moderatorMiddleware, async (req, res) => {
  try {
    const { status } = req.query;
    let query = `
      SELECT t.*, u.first_name, u.last_name, u.username, u.telegram_id,
        (SELECT message FROM support_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) as last_message,
        (SELECT sender_type FROM support_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) as last_sender,
        (SELECT COUNT(*) FROM support_messages WHERE ticket_id = t.id AND sender_type = 'user' AND is_read_by_admin = false) as unread_count
      FROM support_tickets t
      LEFT JOIN users u ON t.user_id = u.id
    `;

    const params = [];
    if (status && status !== 'all') {
      query += ' WHERE t.status = $1';
      params.push(status);
    }

    query += ' ORDER BY t.updated_at DESC';

    const result = await db.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Get admin tickets error:', error);
    res.status(500).json({ error: 'Ошибка загрузки обращений' });
  }
});

module.exports = router;
