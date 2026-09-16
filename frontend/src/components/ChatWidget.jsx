import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../api/client';
import NextReadsButton from './NextReadsButton';

const QUICK_REPLIES = [
  'Suggest something similar to what I have read',
  'I want something cozy and heartwarming',
  'Recommend a page-turner I cannot put down',
  'Something that will change how I think',
];

// The conversational way into the recommendation system — a small floating
// assistant, not a page of its own. Same POST /suggest (free-text) path
// MoodRead's mood chips use, just with a typed message instead of a mood id.
export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, open]);

  async function sendMessage(text) {
    if (!text.trim() || loading) return;

    setMessages((prev) => [...prev, { type: 'user', text }]);
    setInput('');
    setLoading(true);

    try {
      const data = await api.post('/suggest', { message: text });
      setMessages((prev) => [
        ...prev,
        { type: 'ai', text: data.message, suggestions: data.suggestions },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { type: 'ai', text: 'Sorry, something went wrong. Please try again.', suggestions: [] },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    sendMessage(input);
  }

  return (
    <>
      <button
        className={`chat-fab${open ? ' is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close recommendation assistant' : 'Ask PageTurner for a recommendation'}
      >
        {open ? '✕' : '✦'}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="chat-panel"
            role="dialog"
            aria-label="Recommendation assistant"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          >
            <div className="chat-panel-header">
              <p className="chat-panel-title">Ask PageTurner</p>
              <p className="chat-panel-subtitle">A conversational way into your recommendations</p>
            </div>

            <div className="chat-panel-messages">
              {messages.length === 0 && (
                <p className="welcome-message">What kind of book are you looking for?</p>
              )}

              {messages.map((msg, i) => (
                <div key={i} className={`message-wrapper ${msg.type}`}>
                  <div className="message-bubble">{msg.text}</div>

                  {msg.suggestions?.length > 0 && (
                    <div className="suggestion-cards">
                      {msg.suggestions.map((s, j) => (
                        <div key={j} className="suggestion-card">
                          <h4 className="suggestion-title">{s.title}</h4>
                          <p className="suggestion-author">by {s.author}</p>
                          <p className="suggestion-reason">{s.reason}</p>
                          <NextReadsButton book={s} source="chat" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="message-wrapper ai">
                  <div className="message-bubble loading">Thinking…</div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            <div className="chat-panel-input-area">
              <div className="quick-replies">
                {QUICK_REPLIES.map((reply) => (
                  <button
                    key={reply}
                    className="quick-reply-chip"
                    onClick={() => sendMessage(reply)}
                    disabled={loading}
                  >
                    {reply}
                  </button>
                ))}
              </div>

              <form className="chat-form" onSubmit={handleSubmit}>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask for a recommendation…"
                  disabled={loading}
                />
                <button className="btn-primary" type="submit" disabled={!input.trim() || loading}>
                  Send
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
