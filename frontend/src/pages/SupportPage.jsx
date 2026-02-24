import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Send, Plus, MessageCircle, Clock, CheckCircle, X } from 'lucide-react';
import { getSupportTickets, createSupportTicket, getSupportTicket, sendSupportMessage, closeSupportTicket } from '../api';
import { useTelegram } from '../hooks/useTelegram';

const SupportPage = ({ user }) => {
  const navigate = useNavigate();
  const { ticketId } = useParams();
  const { hapticFeedback } = useTelegram();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [creating, setCreating] = useState(false);

  const handleBack = useCallback(() => {
    if (ticketId) {
      navigate('/support');
    } else {
      navigate('/profile');
    }
  }, [navigate, ticketId]);

  useEffect(() => {
    if (!ticketId) {
      fetchTickets();
    }
  }, [ticketId, handleBack]);

  const fetchTickets = async () => {
    try {
      const response = await getSupportTickets();
      setTickets(response.data);
    } catch (error) {
      console.error('Failed to fetch tickets:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTicket = async () => {
    if (!newSubject.trim() || !newMessage.trim()) return;
    
    hapticFeedback('medium');
    setCreating(true);
    
    try {
      await createSupportTicket(newSubject, newMessage);
      setNewSubject('');
      setNewMessage('');
      setShowNewTicket(false);
      fetchTickets();
    } catch (error) {
      console.error('Failed to create ticket:', error);
    } finally {
      setCreating(false);
    }
  };

  if (ticketId) {
    return <TicketChat ticketId={ticketId} user={user} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen p-4">
        <div className="h-12 skeleton rounded-xl mb-4" />
        <div className="space-y-3">
          {[1, 2, 3].map(i => <div key={i} className="h-20 skeleton rounded-xl" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 pb-24" style={{ paddingTop: "95px" }}>
      <h1 className="text-xl font-bold text-dark mb-4">Поддержка</h1>
      
      {!showNewTicket ? (
        <button
          onClick={() => { hapticFeedback('light'); setShowNewTicket(true); }}
          className="w-full card p-4 flex items-center justify-center gap-2 text-primary-500 border-2 border-dashed border-primary-200 mb-4"
        >
          <Plus className="w-5 h-5" />
          Новое обращение
        </button>
      ) : (
        <div className="card p-4 mb-4">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-semibold">Новое обращение</h3>
            <button onClick={() => setShowNewTicket(false)}>
              <X className="w-5 h-5 text-gray-400" />
            </button>
          </div>
          <input
            type="text"
            placeholder="Тема обращения"
            value={newSubject}
            onChange={(e) => setNewSubject(e.target.value)}
            className="w-full p-3 border border-gray-200 rounded-xl mb-3"
          />
          <textarea
            placeholder="Опишите вашу проблему или вопрос..."
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            className="w-full p-3 border border-gray-200 rounded-xl mb-3 h-24 resize-none"
          />
          <button
            onClick={handleCreateTicket}
            disabled={creating || !newSubject.trim() || !newMessage.trim()}
            className="w-full btn btn-primary disabled:opacity-50"
          >
            {creating ? 'Отправка...' : 'Отправить'}
          </button>
        </div>
      )}

      {tickets.length === 0 ? (
        <div className="text-center py-8">
          <MessageCircle className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">Нет обращений</p>
          <p className="text-sm text-gray-400">Создайте обращение, если у вас есть вопрос</p>
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map(ticket => (
            <button
              key={ticket.id}
              onClick={() => { hapticFeedback('light'); navigate(`/support/${ticket.id}`); }}
              className="w-full card p-4 text-left"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <h3 className="font-medium text-dark truncate">{ticket.subject}</h3>
                  <p className="text-sm text-gray-500 mt-1">
                    {new Date(ticket.updated_at).toLocaleDateString('ru-RU')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {ticket.unread_count > 0 && (
                    <span className="w-5 h-5 bg-primary-500 text-white text-xs rounded-full flex items-center justify-center">
                      {ticket.unread_count}
                    </span>
                  )}
                  {ticket.status === 'open' ? (
                    <Clock className="w-4 h-4 text-amber-500" />
                  ) : (
                    <CheckCircle className="w-4 h-4 text-green-500" />
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const TicketChat = ({ ticketId, user }) => {
  const navigate = useNavigate();
  const { hapticFeedback } = useTelegram();
  const [ticket, setTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetchTicket();
  }, [ticketId]);

  // Polling for real-time messages
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const response = await getSupportTicket(ticketId);
        setMessages(response.data.messages);
        if (response.data.ticket) {
          setTicket(response.data.ticket);
        }
      } catch (e) {}
    }, 3000);
    return () => clearInterval(interval);
  }, [ticketId]);

  const fetchTicket = async () => {
    try {
      const response = await getSupportTicket(ticketId);
      setTicket(response.data.ticket);
      setMessages(response.data.messages);
    } catch (error) {
      console.error('Failed to fetch ticket:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async () => {
    if (!newMessage.trim() || sending) return;
    
    hapticFeedback('light');
    setSending(true);
    
    try {
      await sendSupportMessage(ticketId, newMessage);
      setNewMessage('');
      fetchTicket();
    } catch (error) {
      console.error('Failed to send message:', error);
    } finally {
      setSending(false);
    }
  };

  const handleClose = async () => {
    hapticFeedback('medium');
    try {
      await closeSupportTicket(ticketId);
      navigate('/support');
    } catch (error) {
      console.error('Failed to close ticket:', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen p-4">
        <div className="h-8 skeleton w-48 mb-4" />
        <div className="space-y-3">
          {[1, 2, 3].map(i => <div key={i} className="h-16 skeleton rounded-xl" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ paddingTop: "95px" }}>
      <div className="p-4 border-b">
        <h1 className="font-semibold text-dark truncate">{ticket?.subject}</h1>
        <div className="flex items-center gap-2 mt-1">
          <span className={"text-xs px-2 py-0.5 rounded-full " + (ticket?.status === 'open' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700')}>
            {ticket?.status === 'open' ? 'Открыто' : 'Закрыто'}
          </span>
          {ticket?.status === 'open' && (
            <button onClick={handleClose} className="text-xs text-gray-500 underline">
              Закрыть обращение
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 p-4 overflow-y-auto space-y-3">
        {messages.map(msg => (
          <div key={msg.id} className={"max-w-[80%] " + (msg.sender_type === 'user' ? 'ml-auto' : '')}>
            <div className={(msg.sender_type === 'user' ? 'bg-primary-500 text-white' : 'bg-gray-100 text-dark') + ' p-3 rounded-2xl'}>
              <p className="text-sm whitespace-pre-wrap">{msg.message}</p>
            </div>
            <p className={"text-xs text-gray-400 mt-1 " + (msg.sender_type === 'user' ? 'text-right' : '')}>
              {msg.sender_type === 'admin' && <span className="text-primary-500">Поддержка • </span>}
              {new Date(msg.created_at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
        ))}
      </div>

      {ticket?.status === 'open' && (
        <div className="p-4 border-t bg-white">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Сообщение..."
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              className="flex-1 p-3 border border-gray-200 rounded-xl"
            />
            <button
              onClick={handleSend}
              disabled={sending || !newMessage.trim()}
              className="p-3 bg-primary-500 text-white rounded-xl disabled:opacity-50"
            >
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SupportPage;
