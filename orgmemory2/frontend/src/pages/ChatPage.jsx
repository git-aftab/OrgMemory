import { useState, useRef, useEffect } from 'react';
import { useChatStore } from '../store/index.js';
import api from '../lib/api.js';
import Sidebar from '../components/Sidebar.jsx';
import MessageBubble from '../components/MessageBubble.jsx';
import DebugPanel from '../components/DebugPanel.jsx';
import UploadModal from '../components/UploadModal.jsx';
import NotionModal from '../components/NotionModal.jsx';

const STARTERS = [
  'Why did we use JWT refresh tokens instead of sessions?',
  'What is our API rate limiting policy?',
  'How do we handle multi-tenant data isolation?',
];

const DEBUG_PANEL_WIDTH = 380;

export default function ChatPage() {
  const { messages, isLoading, debugEnabled, debugData, addMessage, setLoading, toggleDebug, setDebugData } = useChatStore();
  const [input, setInput] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [notionOpen, setNotionOpen] = useState(false);
  const chatRef = useRef(null);
  const taRef = useRef(null);

  // Scroll to bottom whenever messages change
  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const send = async (query) => {
    const text = (query || input).trim();
    if (!text || isLoading) return;
    setInput('');
    if (taRef.current) taRef.current.style.height = 'auto';
    addMessage({ role: 'user', content: text });
    setLoading(true);
    try {
      const { data } = await api.post('/api/query', { query: text, debug: debugEnabled });
      addMessage({
        role: 'ai',
        content: data.answer,
        confidence: data.confidence,
        confidenceLabel: data.confidenceLabel,
        sources: data.sources || [],
        blocked: data.blocked,
        latencyMs: data.latencyMs,
      });
      if (data.debug) setDebugData(data.debug);
    } catch (err) {
      addMessage({
        role: 'ai',
        content: 'Request failed — check the server is running.',
        confidence: 0,
        confidenceLabel: 'low',
        sources: [],
        error: true,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg)' }}>
      <Sidebar
        onUpload={() => setUploadOpen(true)}
        onNotion={() => setNotionOpen(true)}
        debugEnabled={debugEnabled}
        onToggleDebug={toggleDebug}
      />

      {/* MAIN — shrinks when debug panel is open so nothing gets hidden */}
      <main
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          // Push content left to make room for debug panel
          marginRight: debugEnabled ? DEBUG_PANEL_WIDTH : 0,
          transition: 'margin-right 0.3s ease',
          minWidth: 0, // important — prevents flex overflow
        }}
      >
        {/* Topbar */}
        <div style={{
          height: 52,
          display: 'flex',
          alignItems: 'center',
          padding: '0 24px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface)',
          gap: 12,
          flexShrink: 0,
        }}>
          <span style={{ color: 'var(--muted)', fontSize: 13 }}>
            OrgMemory · <span style={{ color: 'var(--text)', fontWeight: 500 }}>Company Brain</span>
          </span>
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--muted)' }}>
            <span
              className="pulse-dot"
              style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)', display: 'inline-block' }}
            />
            hybrid RAG · pgvector active
          </div>
        </div>

        {/* Chat area — scrollable */}
        <div
          ref={chatRef}
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '32px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 24,
          }}
        >
          {messages.length === 0 && (
            <div style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              padding: '40px 0',
            }}>
              <div style={{ fontFamily: 'Fraunces, serif', fontSize: 48, color: 'var(--border2)', fontWeight: 300, fontStyle: 'italic' }}>∅</div>
              <div style={{ fontFamily: 'Fraunces, serif', fontSize: 22, fontWeight: 300, color: 'var(--text)', textAlign: 'center' }}>
                Ask your company anything
              </div>
              <p style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'center', maxWidth: 400, lineHeight: 1.7 }}>
                Answers come only from your verified internal docs. Confidence-gated — no hallucinations.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8, width: '100%', maxWidth: 500 }}>
                {STARTERS.map(q => (
                  <StarterBtn key={q} label={q} onClick={() => send(q)} />
                ))}
              </div>
            </div>
          )}

          {messages.map(m => <MessageBubble key={m.id} message={m} />)}

          {isLoading && (
            <div className="fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 10, letterSpacing: '1.5px', textTransform: 'uppercase', color: 'var(--muted)' }}>
                OrgMemory
              </div>
              <div style={{
                maxWidth: 680,
                padding: '12px 16px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--surface)',
              }}>
                <div style={{ display: 'flex', gap: 4 }}>
                  <span className="dot" /><span className="dot" /><span className="dot" />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <div style={{
          padding: '16px 24px',
          borderTop: '1px solid var(--border)',
          background: 'var(--surface)',
          flexShrink: 0,
        }}>
          <InputBox
            taRef={taRef}
            value={input}
            onChange={setInput}
            onSend={send}
            disabled={isLoading}
          />
          <p style={{ textAlign: 'center', marginTop: 8, fontSize: 10, color: 'var(--muted)' }}>
            Grounded in your docs only · Confidence-gated · No hallucinations
          </p>
        </div>
      </main>

      {/* Debug panel — fixed on right, doesn't overlap main */}
      <DebugPanel open={debugEnabled} data={debugData} onClose={toggleDebug} />

      {uploadOpen && <UploadModal onClose={() => setUploadOpen(false)} />}
      {notionOpen && <NotionModal onClose={() => setNotionOpen(false)} />}
    </div>
  );
}

function StarterBtn({ label, onClick }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        textAlign: 'left', padding: '10px 14px', borderRadius: 8, fontSize: 12,
        border: `1px solid ${hover ? 'var(--accent-border)' : 'var(--border)'}`,
        color: hover ? 'var(--text)' : 'var(--muted)',
        background: hover ? 'var(--accent-dim)' : 'none',
        fontFamily: 'inherit', cursor: 'pointer', transition: 'all .15s',
      }}
    >
      {label}
    </button>
  );
}

function InputBox({ taRef, value, onChange, onSend, disabled }) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{
      display: 'flex',
      alignItems: 'flex-end',
      gap: 10,
      background: 'var(--bg)',
      borderRadius: 12,
      padding: '12px 14px',
      border: `1px solid ${focused ? 'var(--accent-border)' : 'var(--border2)'}`,
      transition: 'border-color .2s',
    }}>
      <textarea
        ref={taRef}
        rows={1}
        value={value}
        onChange={e => {
          onChange(e.target.value);
          e.target.style.height = 'auto';
          e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
        }}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend(); }
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="Ask anything about your org's knowledge..."
        style={{
          flex: 1, background: 'none', border: 'none', outline: 'none',
          color: 'var(--text)', fontFamily: 'inherit', fontSize: 13,
          resize: 'none', lineHeight: 1.6, maxHeight: 120,
        }}
      />
      <button
        onClick={() => onSend()}
        disabled={disabled || !value.trim()}
        style={{
          width: 34, height: 34, borderRadius: 8, border: 'none',
          background: 'var(--accent)', color: '#0d0e11', fontSize: 16,
          cursor: disabled || !value.trim() ? 'not-allowed' : 'pointer',
          opacity: disabled || !value.trim() ? 0.35 : 1,
          transition: 'opacity .15s', flexShrink: 0,
        }}
      >↑</button>
    </div>
  );
}