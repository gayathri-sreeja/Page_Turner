import { useState, useRef, useEffect } from 'react';
import { api } from '../api/client';
import NextReadsButton from '../components/NextReadsButton';

const QUICK_REPLIES = [
  'Suggest something similar to what I have read',
  'I want something cozy and heartwarming',
  'Recommend a page-turner I cannot put down',
  'Something that will change how I think',
];

export default function SuggestPage() {
  const [messages, setMessages] = useState([]);
  const [input, setInput]       = useState('');
  const [loading, setLoading]   = useState(false);
  const bottomRef               = useRef(null);

  // Auto-scroll to the latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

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
    <main className="suggest-page">
      <div className="chat-container">
        <div className="chat-header">
          <h1>Book Suggestions</h1>
          <p>Ask me anything about your next read</p>
        </div>

        <div className="messages">
          {messages.length === 0 && (
            <p className="welcome-message">
              Hello! I know your reading taste well. What kind of book are you looking for?
            </p>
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

        <div className="chat-input-area">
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
      </div>
    </main>
  );
}
