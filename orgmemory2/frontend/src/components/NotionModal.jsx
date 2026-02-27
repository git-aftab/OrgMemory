import { useState, useEffect } from 'react';
import { useNotionStore } from '../store/index.js';
import api from '../lib/api.js';

export default function NotionModal({ onClose }) {
  const { connected, databases, searchResults, searching, setConnected, setDatabases, setSearchResults, setSearching } = useNotionStore();
  const [query, setQuery] = useState('');
  const [syncing, setSyncing] = useState({});
  const [toast, setToast] = useState('');

  useEffect(() => {
    api.get('/api/notion/status').then(({ data }) => setConnected(data.connected));
    if (connected) loadDatabases();
  }, [connected]);

  const loadDatabases = async () => {
    try {
      const { data } = await api.get('/api/notion/databases');
      setDatabases(data);
    } catch (e) {}
  };

  const search = async (q) => {
    if (!q.trim()) { setSearchResults([]); return; }
    setSearching(true);
    try {
      const { data } = await api.get(`/api/notion/search?q=${encodeURIComponent(q)}`);
      setSearchResults(data);
    } catch (e) {
      setSearchResults([]);
    } finally { setSearching(false); }
  };

  const syncPage = async (pageId, title) => {
    setSyncing(s => ({ ...s, [pageId]: true }));
    try {
      await api.post('/api/notion/sync/page', { pageId });
      showToast(`Syncing "${title}"...`);
    } catch (err) {
      showToast('Sync failed: ' + (err.response?.data?.error || err.message));
    } finally { setSyncing(s => ({ ...s, [pageId]: false })); }
  };

  const syncDB = async (dbId, title) => {
    setSyncing(s => ({ ...s, [dbId]: true }));
    try {
      await api.post('/api/notion/sync/database', { databaseId: dbId });
      showToast(`Syncing all pages from "${title}"...`);
    } catch (err) {
      showToast('Sync failed: ' + (err.response?.data?.error || err.message));
    } finally { setSyncing(s => ({ ...s, [dbId]: false })); }
  };

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={{ width: 520, maxHeight: '80vh', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 14, fontWeight: 500 }}>Notion Workspace</span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 16, fontFamily: 'inherit' }}>✕</button>
        </div>

        {!connected ? (
          <NotConnected />
        ) : (
          <>
            {/* Status */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 8, background: 'var(--accent-dim)', border: '1px solid var(--accent-border)' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent)', display: 'inline-block' }} />
              <span style={{ fontSize: 12, color: 'var(--accent)' }}>Connected via NOTION_TOKEN</span>
            </div>

            {/* Search */}
            <div>
              <Label>Search Pages</Label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && search(query)}
                  placeholder="Search your Notion workspace..."
                  style={{ flex: 1, padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border2)', background: 'var(--bg)', color: 'var(--text)', fontFamily: 'inherit', fontSize: 12, outline: 'none' }}
                />
                <button
                  onClick={() => search(query)}
                  disabled={searching}
                  style={{ padding: '9px 16px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#0d0e11', fontFamily: 'inherit', fontSize: 12, cursor: 'pointer', opacity: searching ? 0.5 : 1 }}>
                  {searching ? '...' : 'Search'}
                </button>
              </div>

              {searchResults.length > 0 && (
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 200, overflowY: 'auto' }}>
                  {searchResults.map(p => (
                    <ResultRow key={p.id} item={p} loading={syncing[p.id]} onSync={() => syncPage(p.id, p.title)} label="Sync Page" />
                  ))}
                </div>
              )}
            </div>

            {/* Databases */}
            {databases.length > 0 && (
              <div>
                <Label>Databases (sync all pages)</Label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {databases.map(db => (
                    <ResultRow key={db.id} item={db} loading={syncing[db.id]} onSync={() => syncDB(db.id, db.title)} label="Sync All" />
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {toast && (
          <div style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--surface2)', border: '1px solid var(--border2)', fontSize: 12, color: 'var(--text)', textAlign: 'center' }}>
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}

function NotConnected() {
  return (
    <div style={{ textAlign: 'center', padding: '20px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: 32 }}>🔗</div>
      <div style={{ fontSize: 14, color: 'var(--text)' }}>Add your Notion token</div>
      <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.7 }}>
        1. Go to <a href="https://www.notion.so/my-integrations" target="_blank" style={{ color: 'var(--accent)' }}>notion.so/my-integrations</a><br/>
        2. Create a new integration<br/>
        3. Copy the <strong style={{ color: 'var(--text)' }}>Internal Integration Token</strong><br/>
        4. Add it to your <code style={{ color: 'var(--accent)', background: 'var(--surface2)', padding: '1px 4px', borderRadius: 3 }}>backend/.env</code> as <code style={{ color: 'var(--accent)', background: 'var(--surface2)', padding: '1px 4px', borderRadius: 3 }}>NOTION_TOKEN</code><br/>
        5. Share your Notion pages/databases with the integration
      </p>
      <p style={{ fontSize: 11, color: 'var(--muted)' }}>Then restart the backend and reopen this modal.</p>
    </div>
  );
}

function ResultRow({ item, loading, onSync, label }) {
  const [hover, setHover] = useState(false);
  return (
    <div onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 6, background: hover ? 'var(--surface2)' : 'transparent' }}>
      <span style={{ flex: 1, fontSize: 12, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
      <button
        onClick={onSync}
        disabled={loading}
        style={{ padding: '4px 10px', borderRadius: 5, border: '1px solid var(--accent-border)', background: 'var(--accent-dim)', color: 'var(--accent)', fontFamily: 'inherit', fontSize: 11, cursor: loading ? 'wait' : 'pointer', opacity: loading ? 0.5 : 1 }}>
        {loading ? 'Syncing...' : label}
      </button>
    </div>
  );
}

function Label({ children }) {
  return <div style={{ fontSize: 10, letterSpacing: '1.5px', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>{children}</div>;
}
