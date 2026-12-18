import React, { useState, useRef, useEffect } from 'react';
import Icon from './icons';
import { API_URL } from './config';

// ==================== FUNGSI FORMATTER TEKS AI ====================
const renderFormattedText = (text) => {
  if (!text) return null;
  const lines = text.split('\n');

  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*.*?\*\*)/g);

    return (
      <div key={lineIdx} style={{ minHeight: '1.2em', marginBottom: line.trim() === '' ? '6px' : '3px' }}>
        {parts.map((part, partIdx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={partIdx}>{part.slice(2, -2)}</strong>;
          }
          return part;
        })}
      </div>
    );
  });
};

// ==================== KOMPONEN CHATBOT ====================
function ChatbotK3({ token }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text: '"Halo! Saya Asisten K3. Silakan tanyakan hal terkait SOP APAR, penanganan kebakaran, atau prosedur inspeksi keselamatan."'
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const chatEndRef = useRef(null);

  const templateQuestions = [
    "SOP penggunaan APAR (PASS)",
    "Arti indikator manometer APAR",
    "APAR untuk korsleting listrik",
    "Jadwal rutin inspeksi APAR"
  ];

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, loading, isOpen]);

  const handleSend = async (customQuery) => {
    const queryText = typeof customQuery === 'string' ? customQuery : input;
    if (!queryText.trim() || loading) return;

    const userMessage = { sender: 'user', text: queryText };
    setMessages((prev) => [...prev, userMessage]);

    if (typeof customQuery !== 'string') {
      setInput('');
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/chatbot`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ message: queryText })
      });

      const data = await response.json();

      if (response.ok && (data.reply || data.answer)) {
        setMessages((prev) => [
          ...prev,
          { sender: 'bot', text: data.reply || data.answer }
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { sender: 'bot', text: data.message || 'Terjadi kendala saat memproses jawaban.' }
        ]);
      }
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { sender: 'bot', text: 'Gagal terhubung ke layanan chatbot.' }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="chat-root">

      {!isOpen && (
        <button className="chat-fab" onClick={() => setIsOpen(true)} aria-label="Buka Asisten Digital K3">
          <Icon name="bot" size={19} />
          <span>Asisten Digital K3</span>
        </button>
      )}

      {isOpen && (
        <div className="chat-panel" role="dialog" aria-label="Asisten K3">

          <div className="chat-head">
            <div className="chat-head-id">
              <span className="chat-head-mark"><Icon name="bot" size={18} /></span>
              <div>
                <div className="chat-head-title">Asisten K3</div>
                <div className="chat-head-sub">SOP &amp; manajemen inspeksi APAR</div>
              </div>
            </div>
            <button className="chat-close" onClick={() => setIsOpen(false)} aria-label="Tutup chat">
              <Icon name="x" size={16} />
            </button>
          </div>

          <div className="chat-messages">
            {messages.map((msg, idx) => (
              <div key={idx} className={`chat-bubble ${msg.sender === 'user' ? 'user' : 'bot'}`}>
                {msg.sender === 'bot' ? renderFormattedText(msg.text) : msg.text}
              </div>
            ))}

            {loading && <div className="chat-typing">Memproses jawaban...</div>}
            <div ref={chatEndRef} />
          </div>

          <div className="chat-chips">
            {templateQuestions.map((q, i) => (
              <button key={i} className="chip" disabled={loading} onClick={() => handleSend(q)}>
                {q}
              </button>
            ))}
          </div>

          <form
            className="chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
          >
            <input
              className="input"
              type="text"
              placeholder="Ketik pertanyaan K3 / APAR..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              aria-label="Pertanyaan untuk Asisten K3"
            />
            <button type="submit" className="chat-send" disabled={loading || !input.trim()} aria-label="Kirim pertanyaan">
              <Icon name="send" size={16} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default ChatbotK3;
