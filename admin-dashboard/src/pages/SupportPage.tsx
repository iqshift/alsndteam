import React, { useState, useEffect, useRef } from 'react';
import { supportAPI, ordersAPI, BACKEND_BASE_URL } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import io from 'socket.io-client';
import { LockIcon, WhatsAppIcon, MessageIcon, PackageIcon, PhoneIcon, CameraIcon, UserIcon } from '../components/common/Icons';
import { formatWhatsAppUrl } from '../utils/formatters';

const socket = io(BACKEND_BASE_URL);

export default function SupportPage() {
  const { user } = useAuth();
  const canCancelOrders = user?.role === 'admin' || user?.permissions?.orders?.update === true;
  const [chats, setChats] = useState<any[]>([]);
  const [selectedChat, setSelectedChat] = useState<any | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [orderDetails, setOrderDetails] = useState<any | null>(null);
  const [orderDetailsOpen, setOrderDetailsOpen] = useState(false);
  const [orderDetailsLoading, setOrderDetailsLoading] = useState(false);
  const [orderDetailsError, setOrderDetailsError] = useState('');
  const [cancellingOrder, setCancellingOrder] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const orderRequestRef = useRef(0);
  // موبايل: تتحكم في عرض القائمة أو المحادثة
  const [mobileShowChat, setMobileShowChat] = useState(false);

  // Maintain a ref of selectedChat so WebSocket event handlers always access the latest selected chat without recreating listeners
  const selectedChatRef = useRef(selectedChat);
  useEffect(() => {
    selectedChatRef.current = selectedChat;
  }, [selectedChat]);

  // Load chat list on mount
  useEffect(() => {
    loadChats();

    // Listen for WebSocket support messages
    socket.on('new_support_message', (msg: any) => {
      // Refresh chat list to update previews/unread counts
      loadChats();

      // Play sound for incoming message from driver
      if (msg.sender === 'driver') {
        try {
          const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-500.wav');
          audio.volume = 0.4;
          audio.onerror = (err) => {
            console.log('Audio load failed (can be ignored):', err);
          };
          audio.play().catch((playErr) => {
            console.log('Audio play failed/blocked (can be ignored):', playErr);
          });
        } catch (e) {
          console.log('Audio constructor error:', e);
        }
      }

      // If this message belongs to the active chat, append it safely
      const activeChat = selectedChatRef.current;
      if (activeChat && activeChat.driver.id === msg.driverId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        // Call API to mark as read immediately since we are in the chat
        supportAPI.getChatMessages(msg.driverId).catch(console.error);
      }
    });

    socket.on('support_chat_read', (data: { driverId: string }) => {
      const activeChat = selectedChatRef.current;
      if (activeChat && activeChat.driver.id === data.driverId) {
        loadChats();
      }
    });

    // Listen for clear chat event
    socket.on('support_chat_cleared', (data: { driverId: string }) => {
      loadChats();
      const activeChat = selectedChatRef.current;
      if (activeChat && activeChat.driver.id === data.driverId) {
        setMessages([]);
        setSelectedChat(null);
      }
    });

    return () => {
      socket.off('new_support_message');
      socket.off('support_chat_read');
      socket.off('support_chat_cleared');
    };
  }, []);

  // Scroll to bottom when messages list changes
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const loadChats = async () => {
    try {
      const { data } = await supportAPI.getChats();
      setChats(data);
      setSelectedChat((previous: any) => {
        if (!previous) return previous;
        const updated = data.find((chat: any) => chat.driver.id === previous.driver.id);
        return updated ? { ...previous, activeOrder: updated.activeOrder } : previous;
      });
    } catch (err) {
      console.error('Failed to load chats', err);
    } finally {
      setLoadingChats(false);
    }
  };

  const handleSelectChat = async (chat: any) => {
    orderRequestRef.current += 1;
    setOrderDetailsOpen(false);
    setOrderDetails(null);
    setOrderDetailsError('');
    setOrderDetailsLoading(false);
    setSelectedChat(chat);
    setLoadingMessages(true);
    setMessages([]);
    try {
      const { data } = await supportAPI.getChatMessages(chat.driver.id);
      setMessages(data);
      loadChats();
    } catch (err) {
      console.error('Failed to load chat messages', err);
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() && !selectedImageFile) return;
    if (!selectedChat || sending || uploading) return;

    setSending(true);

    try {
      let activeMessages = [...messages];
      const imageToUpload = selectedImageFile;

      // Reset local preview state immediately to look responsive
      setSelectedImageFile(null);
      setImagePreviewUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = '';

      // 1. If there's an image, upload it first
      if (imageToUpload) {
        setUploading(true);
        const formData = new FormData();
        formData.append('file', imageToUpload);
        const { data: uploadRes } = await supportAPI.uploadImage(formData);
        if (uploadRes && uploadRes.url) {
          const { data: msgRes } = await supportAPI.sendAdminMessage(selectedChat.driver.id, uploadRes.url);
          activeMessages = [...activeMessages, msgRes];
          setMessages(activeMessages);
        }
        setUploading(false);
      }

      // 2. If there's text, send it next
      if (newMessage.trim()) {
        const content = newMessage.trim();
        setNewMessage('');
        const { data: msgRes } = await supportAPI.sendAdminMessage(selectedChat.driver.id, content);
        setMessages([...activeMessages, msgRes]);
      }

      loadChats();
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل إرسال الرسالة');
    } finally {
      setSending(false);
      setUploading(false);
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedImageFile(file);
      setImagePreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleClearChat = async () => {
    if (!selectedChat) return;
    const confirmed = window.confirm('تحذير: هل أنت متأكد من رغبتك في إغلاق المحادثة ومسح كافة الرسائل التي أرسلها السائق نهائياً؟');
    if (!confirmed) return;

    try {
      await supportAPI.clearChat(selectedChat.driver.id);
      setMessages([]);
      setSelectedChat(null);
      loadChats();
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل إغلاق وتصفير المحادثة');
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const translateOrderStatus = (status: string) => {
    const mapping: Record<string, string> = {
      searching_driver: 'جاري البحث عن سائق',
      assigned: 'قبله السائق',
      arrived_at_restaurant: 'وصل إلى المطعم',
      heading_to_customer: 'في الطريق إلى العميل',
      delivered: 'تم التوصيل بنجاح',
      cancelled: 'ملغي',
      no_drivers_available: 'لا يوجد سائقون متاحون',
    };
    return mapping[status] || status;
  };

  const openOrderDetails = async (orderId: string) => {
    const requestId = ++orderRequestRef.current;
    setOrderDetailsOpen(true);
    setOrderDetails(null);
    setOrderDetailsError('');
    setOrderDetailsLoading(true);
    try {
      const { data } = await ordersAPI.getOne(orderId);
      if (orderRequestRef.current === requestId) setOrderDetails(data);
    } catch (err: any) {
      if (orderRequestRef.current === requestId) {
        setOrderDetailsError(err.response?.data?.message || 'تعذر تحميل تفاصيل الطلب');
      }
    } finally {
      if (orderRequestRef.current === requestId) setOrderDetailsLoading(false);
    }
  };

  const closeOrderDetails = () => {
    orderRequestRef.current += 1;
    setOrderDetailsOpen(false);
    setOrderDetails(null);
    setOrderDetailsError('');
    setOrderDetailsLoading(false);
  };

  const cancelOrderFromSupport = async () => {
    if (!orderDetails || cancellingOrder || !canCancelOrders) return;
    if (!window.confirm(`هل تريد إلغاء الطلب #${orderDetails.orderNumber || orderDetails.id.slice(0, 8)}؟`)) return;
    setCancellingOrder(true);
    setOrderDetailsError('');
    try {
      await ordersAPI.cancelOrder(orderDetails.id);
      await Promise.all([openOrderDetails(orderDetails.id), loadChats()]);
    } catch (err: any) {
      setOrderDetailsError(err.response?.data?.message || 'تعذر إلغاء الطلب');
    } finally {
      setCancellingOrder(false);
    }
  };

  const formatOrderTime = (value?: string | null) => value
    ? new Date(value).toLocaleString('ar-IQ', { dateStyle: 'medium', timeStyle: 'short' })
    : 'لم يحدث بعد';

  return (
    <div style={{
      display: 'flex',
      height: 'calc(100vh - 110px)',
      margin: '-24px',
      background: 'var(--body-bg)',
      fontFamily: 'Cairo',
      position: 'relative',
      overflow: 'hidden',
    }}>

      {/* CSS Styles */}
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes pulseLive {
          0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7); }
          70% { transform: scale(1); box-shadow: 0 0 0 6px rgba(16, 185, 129, 0); }
          100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
        }
        .chat-list-container {
          width: 350px;
          border-left: 1px solid var(--border);
          background: var(--card-bg);
          display: flex;
          flex-direction: column;
        }
        .chat-list-header {
          padding: 16px;
          border-bottom: 1px solid var(--border);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .chat-list-body {
          flex: 1;
          overflow-y: auto;
        }
        .chat-item {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 14px 16px;
          cursor: pointer;
          border-bottom: 1px solid rgba(0, 0, 0, 0.02);
          transition: all 0.2s ease;
        }
        .chat-item:hover {
          background: rgba(0, 0, 0, 0.02);
        }
        .chat-item.active {
          background: var(--primary-bg);
          border-right: 4px solid var(--primary);
        }
        .chat-window {
          flex: 1;
          display: flex;
          flex-direction: column;
          background: #f8fafc;
        }
        .chat-window-header {
          padding: 14px 20px;
          background: var(--card-bg);
          border-bottom: 1px solid var(--border);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .messages-container {
          flex: 1;
          padding: 20px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .message-bubble {
          max-width: 60%;
          padding: 10px 14px;
          border-radius: 12px;
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
          line-height: 1.5;
          font-size: 13px;
        }
        .message-bubble.admin {
          align-self: flex-start;
          background: var(--primary);
          color: white;
          border-bottom-left-radius: 2px;
        }
        .message-bubble.driver {
          align-self: flex-end;
          background: var(--card-bg);
          color: var(--text);
          border-bottom-right-radius: 2px;
          border: 1px solid var(--border);
        }
        .chat-input-bar {
          padding: 14px 20px;
          background: var(--card-bg);
          border-top: 1px solid var(--border);
        }
        .badge-unread {
          background: #ef4444;
          color: white;
          border-radius: 50%;
          width: 18px;
          height: 18px;
          font-size: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
        }
      `}} />

      {/* 1. Sidebar Chat List */}
      <div className="chat-list-container" style={{ display: mobileShowChat ? 'none' : undefined } as any}>
        <div className="chat-list-header">
          <h2 style={{ fontSize: 16, fontWeight: 900, margin: 0, color: 'var(--text)' }}>محادثات الدعم الفني</h2>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            background: '#ecfdf5',
            color: '#10b981',
            padding: '3px 8px',
            borderRadius: 12,
            fontSize: 10,
            fontWeight: 800
          }}>
            <span style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: '#10b981',
              animation: 'pulseLive 1.5s infinite'
            }} />
            مباشر
          </span>
        </div>

        <div className="chat-list-body">
          {loadingChats ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#9ca3af', fontSize: 13 }}>جاري التحميل...</div>
          ) : chats.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#9ca3af' }}>
              <div style={{ color: 'var(--text-muted)', marginBottom: 12, display: 'flex', justifyContent: 'center' }}>
                <MessageIcon size={36} />
              </div>
              <p style={{ fontSize: 12, margin: 0 }}>لا توجد محادثات نشطة حالياً</p>
            </div>
          ) : (
            chats.map((chat) => {
              const isActive = selectedChat?.driver?.id === chat.driver.id;
              
              // Handle image message rendering in sidebar snippet
              const isImg = chat.lastMessage?.content?.startsWith('/uploads/support/');
              const messageText = isImg ? 'صورة' : (chat.lastMessage?.content || 'لا توجد رسائل');

              return (
                <div
                  key={chat.driver.id}
                  className={`chat-item ${isActive ? 'active' : ''}`}
                  onClick={() => { handleSelectChat(chat); setMobileShowChat(true); }}
                >
                  {/* Photo / Avatar */}
                  {chat.driver.photo ? (
                    <img
                      src={`${BACKEND_BASE_URL}${chat.driver.photo}`}
                      alt={chat.driver.name}
                      style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border)' }}
                    />
                  ) : (
                    <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--primary-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <UserIcon size={20} style={{ color: 'var(--primary)' }} />
                    </div>
                  )}

                  {/* Info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <span style={{ fontWeight: 800, fontSize: 13, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {chat.driver.name}
                      </span>
                      {chat.lastMessage && (
                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                          {new Date(chat.lastMessage.createdAt).toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <p style={{
                        fontSize: 12,
                        color: chat.unreadCount > 0 ? 'var(--text)' : 'var(--text-muted)',
                        fontWeight: chat.unreadCount > 0 ? 800 : 500,
                        margin: 0,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {chat.lastMessage?.sender === 'admin' ? 'أنت: ' : ''}
                        {isImg ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, verticalAlign: 'middle' }}>
                            <CameraIcon size={12} />
                            <span>صورة</span>
                          </span>
                        ) : (
                          chat.lastMessage?.content || 'لا توجد رسائل'
                        )}
                      </p>
                      {chat.unreadCount > 0 && (
                        <span className="badge-unread">{chat.unreadCount}</span>
                      )}
                    </div>
                    {chat.activeOrder && (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        marginTop: 5,
                        fontSize: 9,
                        fontWeight: 800,
                        color: '#ef4444',
                        background: 'rgba(239, 68, 68, 0.08)',
                        padding: '2px 8px',
                        borderRadius: 4
                      }}>
                        <PackageIcon size={10} />
                        <span>لديه طلب جاري</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 2. Chat Window */}
      <div className="chat-window" style={{ display: !mobileShowChat ? 'none' : undefined } as any}>
        {selectedChat ? (
          <>
            {/* Header info */}
            <div className="chat-window-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                {/* ─── زر الرجوع (mobile only) ─── */}
                <button
                  className="mobile-back-btn"
                  onClick={() => setMobileShowChat(false)}
                  aria-label="رجوع"
                  style={{
                    display: 'none',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '4px 8px 4px 0',
                    color: 'var(--primary)',
                    fontWeight: 700,
                    fontSize: 18,
                    lineHeight: 1,
                  }}
                >
                  ←
                </button>
                <div style={{ position: 'relative' }}>
                  {selectedChat.driver.photo ? (
                    <img
                      src={`${BACKEND_BASE_URL}${selectedChat.driver.photo}`}
                      alt={selectedChat.driver.name}
                      style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover' }}
                    />
                  ) : (
                    <div style={{ width: 42, height: 42, borderRadius: '50%', background: 'var(--primary-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <UserIcon size={18} style={{ color: 'var(--primary)' }} />
                    </div>
                  )}
                  <span style={{
                    position: 'absolute',
                    bottom: 0,
                    right: 0,
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    background: selectedChat.driver.status === 'active' ? '#10b981' : '#ef4444',
                    border: '2px solid white',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.1)'
                  }} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                    <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>{selectedChat.driver.name}</h3>
                    <span style={{
                      fontSize: 9,
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: 12,
                      background: selectedChat.driver.status === 'active' ? 'var(--success-bg)' : 'var(--danger-bg)',
                      color: selectedChat.driver.status === 'active' ? 'var(--success)' : 'var(--danger)'
                    }}>
                      {selectedChat.driver.status === 'active' ? 'حساب نشط' : 'معلق'}
                    </span>
                  </div>
                  <a
                    href={`tel:${selectedChat.driver.phone}`}
                    style={{
                      fontSize: 11,
                      color: 'var(--text-muted)',
                      direction: 'ltr',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      textDecoration: 'none'
                    }}
                  >
                    <PhoneIcon size={12} />
                    <span>{selectedChat.driver.phone}</span>
                  </a>
                </div>
              </div>

              {/* Status & Close Chat & WhatsApp */}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {/* Close Chat Button */}
                <button
                  className="btn btn-danger btn-sm"
                  onClick={handleClearChat}
                  style={{
                    fontSize: 12,
                    height: 36,
                    padding: '0 16px',
                    background: '#ef4444',
                    borderColor: '#ef4444',
                    color: '#ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    fontWeight: 700,
                    borderRadius: 'var(--radius-sm)',
                    cursor: 'pointer',
                    boxShadow: 'var(--shadow-sm)',
                    transition: 'all 0.2s'
                  }}
                >
                  <LockIcon size={14} />
                  <span>إغلاق وتصفير المحادثة</span>
                </button>

                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => window.open(formatWhatsAppUrl(selectedChat.driver.phone), '_blank')}
                  style={{
                    fontSize: 12,
                    height: 36,
                    padding: '0 16px',
                    border: '1.5px solid #25d366',
                    color: '#25d366',
                    background: 'transparent',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    fontWeight: 700,
                    borderRadius: 'var(--radius-sm)',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  <WhatsAppIcon size={14} />
                  <span>محادثة واتساب</span>
                </button>
              </div>
            </div>

            {/* Expandable Order Information banner if has active order */}
            {selectedChat.activeOrder && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.03)',
                borderBottom: '1px solid rgba(239, 68, 68, 0.1)',
                padding: '12px 20px',
                fontSize: 12,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 12
              }}>
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <PackageIcon size={14} />
                    <span>الطلب النشط:</span>
                  </span>{' '}
                  <button
                    type="button"
                    onClick={() => openOrderDetails(selectedChat.activeOrder.id)}
                    aria-label={`عرض تفاصيل الطلب ${selectedChat.activeOrder.orderNumber || selectedChat.activeOrder.id.slice(0, 8)}`}
                    style={{ border: 0, padding: 0, background: 'transparent', color: 'var(--primary)', font: 'inherit', fontWeight: 800, textDecoration: 'underline', cursor: 'pointer' }}
                  >
                    #{selectedChat.activeOrder.orderNumber || selectedChat.activeOrder.id.slice(0, 8)}
                  </button>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>حالة الطلب:</span>{' '}
                  <strong style={{ color: 'var(--primary)' }}>{translateOrderStatus(selectedChat.activeOrder.status)}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>هاتف العميل:</span>{' '}
                  <strong style={{ direction: 'ltr' }}>{selectedChat.activeOrder.customerPhone}</strong>
                </div>
                {selectedChat.activeOrder.nearestLandmark && (
                  <div>
                    <span style={{ color: 'var(--text-muted)' }}>نقطة دالة:</span>{' '}
                    <strong>{selectedChat.activeOrder.nearestLandmark}</strong>
                  </div>
                )}
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>أجرة التوصيل:</span>{' '}
                  <strong style={{ color: '#10b981' }}>{parseFloat(selectedChat.activeOrder.deliveryPrice).toLocaleString()} د.ع</strong>
                </div>
              </div>
            )}

            {/* Messages display */}
            <div className="messages-container">
              {loadingMessages ? (
                <div style={{ textAlign: 'center', padding: 40, color: '#9ca3af', fontSize: 13 }}>جاري تحميل الرسائل...</div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.sender === 'admin';
                  const isImg = msg.content.startsWith('/uploads/support/');

                  return (
                    <div
                      key={msg.id}
                      className={`message-bubble ${isMe ? 'admin' : 'driver'}`}
                    >
                      {isImg ? (
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <img
                            src={`${BACKEND_BASE_URL}${msg.content}`}
                            alt="support attachment"
                            style={{
                              maxWidth: '100%',
                              maxHeight: '260px',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              border: '1px solid rgba(0,0,0,0.06)'
                            }}
                            onClick={() => window.open(`${BACKEND_BASE_URL}${msg.content}`, '_blank')}
                          />
                        </div>
                      ) : (
                        <div style={{ wordBreak: 'break-word', fontWeight: 600 }}>{msg.content}</div>
                      )}
                      <div style={{
                        fontSize: 9,
                        marginTop: 4,
                        textAlign: 'left',
                        color: isMe ? 'rgba(255,255,255,0.7)' : 'var(--text-muted)',
                        fontWeight: 400
                      }}>
                        {new Date(msg.createdAt).toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Image Preview Container above Input Bar */}
            {imagePreviewUrl && (
              <div style={{
                padding: '10px 20px',
                background: 'white',
                borderTop: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                gap: 12
              }}>
                <div style={{ position: 'relative', width: 60, height: 60 }}>
                  <img
                    src={imagePreviewUrl}
                    alt="preview"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedImageFile(null);
                      setImagePreviewUrl(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    style={{
                      position: 'absolute',
                      top: -6,
                      left: -6,
                      background: '#ef4444',
                      color: 'white',
                      border: 'none',
                      borderRadius: '50%',
                      width: 18,
                      height: 18,
                      fontSize: 10,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
                    }}
                  >
                    اغلاق
                  </button>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 800 }}>صورة جاهزة للإرسال</div>
              </div>
            )}

            {/* Message input bar */}
            <div className="chat-input-bar">
              <form onSubmit={handleSendMessage} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                {/* Hidden File Input */}
                <input
                  type="file"
                  accept="image/*"
                  ref={fileInputRef}
                  onChange={handleImageSelect}
                  style={{ display: 'none' }}
                />

                {/* Upload Image Button */}
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    borderRadius: '50%',
                    width: 40,
                    height: 40,
                    padding: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid var(--border)',
                    background: 'var(--body-bg)',
                    fontSize: 18,
                    cursor: (sending || uploading) ? 'not-allowed' : 'pointer'
                  }}
                  title="إرسال صورة"
                  disabled={sending || uploading}
                >
                  {uploading ? '...' : 'إرفاق'}
                </button>

                <input
                  type="text"
                  className="form-input"
                  placeholder="اكتب ردك هنا..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  style={{ flex: 1, height: 40, borderRadius: 20, padding: '0 18px', border: '1px solid var(--border)', fontSize: 13 }}
                  disabled={sending || uploading}
                  required={!selectedImageFile}
                  autoFocus
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{
                    borderRadius: 20,
                    height: 40,
                    padding: '0 24px',
                    fontSize: 13,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'var(--primary)',
                    borderColor: 'var(--primary)',
                    cursor: (sending || uploading) ? 'not-allowed' : 'pointer'
                  }}
                  disabled={sending || uploading}
                >
                  {sending ? 'جاري الإرسال...' : 'إرسال الرد'}
                </button>
              </form>
            </div>
          </>
        ) : (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
            <div style={{
              color: 'var(--primary)',
              background: 'white',
              width: 100,
              height: 100,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)',
              marginBottom: 16
            }}>
              <MessageIcon size={44} />
            </div>
            <h3 style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)', margin: '0 0 6px 0' }}>مساعد السائقين المباشر</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>اختر سائقاً من القائمة الجانبية لبدء المحادثة ومساعدته فوراً.</p>
          </div>
        )}
      </div>

      {orderDetailsOpen && (
        <div className="modal-overlay" role="presentation" onClick={closeOrderDetails}>
          <div className="modal-content" role="dialog" aria-modal="true" aria-label="تفاصيل الطلب" dir="rtl" style={{ width: 620, maxWidth: '94vw', padding: 24 }} onClick={event => event.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div className="modal-title" style={{ margin: 0 }}>تفاصيل الطلب {orderDetails ? `#${orderDetails.orderNumber || orderDetails.id.slice(0, 8)}` : ''}</div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={closeOrderDetails} aria-label="إغلاق تفاصيل الطلب">إغلاق</button>
            </div>
            {orderDetailsLoading ? (
              <p style={{ color: 'var(--text-muted)' }}>جاري تحميل تفاصيل الطلب...</p>
            ) : orderDetails ? (
              <>
                {orderDetailsError && <p role="alert" style={{ color: 'var(--danger)', marginBottom: 8 }}>{orderDetailsError}</p>}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12, marginTop: 18 }}>
                  {[
                    ['المطعم', orderDetails.restaurant?.name || '—'],
                    ['هاتف المطعم', orderDetails.restaurant?.phone || '—'],
                    ['الحالة', translateOrderStatus(orderDetails.status)],
                    ['السائق', orderDetails.driver?.name || 'لم يُعيّن بعد'],
                    ['هاتف السائق', orderDetails.driver?.phone || '—'],
                    ['هاتف العميل', orderDetails.customerPhone || '—'],
                    ['عنوان العميل', orderDetails.customerAddress || '—'],
                    ['النقطة الدالة', orderDetails.nearestLandmark || '—'],
                    ['المنطقة', orderDetails.zone?.name || '—'],
                    ['أجرة التوصيل', `${Number(orderDetails.deliveryPrice).toLocaleString('ar-IQ')} د.ع`],
                    ['قيمة الطلب', `${Number(orderDetails.orderValue).toLocaleString('ar-IQ')} د.ع`],
                    ['خصم السائق', `${Number(orderDetails.driverDeduction).toLocaleString('ar-IQ')} د.ع`],
                    ['عمولة المطعم', `${Number(orderDetails.restaurantCommission).toLocaleString('ar-IQ')} د.ع`],
                    ['توصيل مجاني', orderDetails.isFreeDelivery ? 'نعم' : 'لا'],
                  ].map(([label, value]) => (
                    <div key={label} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px', minWidth: 0 }}>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</div>
                      {label === 'هاتف المطعم' && orderDetails.restaurant?.phone ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong style={{ color: 'var(--text)', overflowWrap: 'anywhere', fontSize: 13 }} dir="ltr">{value}</strong>
                          <a
                            href={formatWhatsAppUrl(orderDetails.restaurant.phone)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`مراسلة المطعم على واتساب ${orderDetails.restaurant.phone}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: '#25d366', color: '#fff', borderRadius: 7, padding: '4px 8px', fontSize: 11, fontWeight: 700, textDecoration: 'none' }}
                          >
                            <WhatsAppIcon size={14} /> واتساب
                          </a>
                        </div>
                      ) : (
                        <strong style={{ color: 'var(--text)', overflowWrap: 'anywhere', fontSize: 13 }}>{value}</strong>
                      )}
                    </div>
                  ))}
                </div>
                <h3 style={{ fontSize: 14, color: 'var(--text)', margin: '20px 0 10px' }}>التسلسل الزمني</h3>
                <div style={{ display: 'grid', gap: 8, color: 'var(--text)', fontSize: 13 }}>
                  {[
                    ['إنشاء الطلب', orderDetails.createdAt],
                    [orderDetails.assignedManually ? 'تعيين السائق يدويًا' : 'قبول السائق للطلب', orderDetails.assignedAt],
                    ['وصول السائق إلى المطعم', orderDetails.arrivedRestaurantAt],
                    ['استلام الطلب من المطعم', orderDetails.pickedUpAt],
                    ['تسليم الطلب', orderDetails.deliveredAt],
                    ['إلغاء الطلب', orderDetails.cancelledAt],
                  ].map(([label, value]) => (
                    <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
                      <span>{label}</span><strong>{formatOrderTime(value)}</strong>
                    </div>
                  ))}
                </div>
                {canCancelOrders && !['delivered', 'cancelled'].includes(orderDetails.status) && (
                  <div className="modal-actions" style={{ marginTop: 20 }}>
                    <button type="button" className="btn btn-danger" disabled={cancellingOrder} onClick={cancelOrderFromSupport}>
                      {cancellingOrder ? 'جاري إلغاء الطلب...' : 'إلغاء الطلب'}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div role="alert" style={{ marginTop: 16, color: 'var(--danger)' }}>
                {orderDetailsError || 'تعذر تحميل تفاصيل الطلب'}
                <button type="button" className="btn btn-ghost btn-sm" style={{ marginRight: 8 }} onClick={() => selectedChat?.activeOrder && openOrderDetails(selectedChat.activeOrder.id)}>إعادة المحاولة</button>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
