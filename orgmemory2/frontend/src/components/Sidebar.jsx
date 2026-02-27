import { useEffect, useState } from 'react';
import { useDocStore } from '../store/index.js';
import api from '../lib/api.js';

export default function Sidebar({ onUpload, onNotion, debugEnabled, onToggleDebug }) {
  const { documents, setDocuments, removeDocument } = useDocStore();
  const [polling, setPolling] = useState(false);

  useEffect(() => { fetchDocs(); }, []);

  // Poll while any doc is processing
  useEffect(() => {
    const hasProcessing = documents.some(d => d.status === 'processing' || d.status === 'pending');
    if (hasProcessing && !polling) {
      setPolling(true);
      const id = setInterval(fetchDocs, 3000);
      return () => { clearInterval(id); setPolling(false); };
    }
  }, [documents]);

  const fetchDocs = async () => {
    try {
      const { data } = await api.get('/api/documents');
      setDocuments(data);
    } catch (e) { /* server not ready */ }
  };

  const deleteDoc = async (id, e) => {
    e.stopPropagation();
    if (!confirm('Delete this document?')) return;
    await api.delete(`/api/documents/${id}`);
    removeDocument(id);
  };

  const statusColor = { ready: 'var(--accent)', processing: 'var(--warn)', pending: 'var(--muted)', error: 'var(--danger)' };

  return (
    <aside style={{ width: 240, minWidth: 240, background: 'var(--surface)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', padding: '20px 0' }}>
      {/* Logo */}
      <div style={{ padding: '0 20px 20px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ fontFamily: 'Fraunces, serif', fontSize: 20, fontWeight: 600, color: 'var(--accent)', letterSpacing: '-0.5px' }}>OrgMemory</div>
        <div style={{ fontSize: 10, color: 'var(--muted)', letterSpacing: '2px', textTransform: 'uppercase', marginTop: 2 }}>Company Brain · v0.1</div>
      </div>

      {/* Knowledge sources */}
      <div style={{ padding: '16px 20px 8px' }}>
        <div style={{ fontSize: 9, letterSpacing: '2px', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 10 }}>Knowledge Sources</div>
        {documents.length === 0
          ? <p style={{ fontSize: 11, color: 'var(--muted)', fontStyle: 'italic' }}>No documents yet</p>
          : documents.map(doc => (
              <DocRow key={doc.id} doc={doc} statusColor={statusColor} onDelete={deleteDoc} />
            ))
        }
      </div>

      {/* Add buttons */}
      <div style={{ padding: '4px 20px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <AddBtn label="+ Upload PDF" onClick={onUpload} />
        <AddBtn label="+ Connect Notion" onClick={onNotion} />
      </div>

      {/* Footer */}
      <div style={{ marginTop: 'auto', padding: '16px 20px', borderTop: '1px solid var(--border)' }}>
        <div
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
          onClick={onToggleDebug}
        >
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Retrieval Debug</span>
          <Toggle on={debugEnabled} />
        </div>
      </div>
    </aside>
  );
}

function DocRow({ doc, statusColor, onDelete }) {
  const [hover, setHover] = useState(false);
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 6, background: hover ? 'var(--surface2)' : 'transparent', cursor: 'default', marginBottom: 2 }}
    >
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor[doc.status] || 'var(--muted)', flexShrink: 0, display: 'inline-block' }} />
      <span style={{ flex: 1, fontSize: 12, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={doc.title}>{doc.title}</span>
      <span style={{ fontSize: 10, color: 'var(--muted)' }}>{doc.chunk_count || 0}</span>
      {hover && (
        <button onClick={(e) => onDelete(doc.id, e)} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: 11, padding: 0, fontFamily: 'inherit' }}>✕</button>
      )}
    </div>
  );
}

function AddBtn({ label, onClick }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        textAlign: 'left', padding: '8px 12px', borderRadius: 6, fontSize: 11,
        border: `1px dashed ${hover ? 'var(--accent-border)' : 'var(--border2)'}`,
        color: hover ? 'var(--accent)' : 'var(--muted)',
        background: hover ? 'var(--accent-dim)' : 'none',
        fontFamily: 'inherit', cursor: 'pointer', transition: 'all .15s',
      }}
    >{label}</button>
  );
}

function Toggle({ on }) {
  return (
    <div style={{ width: 32, height: 18, borderRadius: 9, background: on ? 'var(--accent)' : 'var(--border2)', position: 'relative', transition: 'background .2s' }}>
      <span style={{ position: 'absolute', width: 12, height: 12, background: 'white', borderRadius: '50%', top: 3, left: 3, transition: 'transform .2s', transform: on ? 'translateX(14px)' : 'none' }} />
    </div>
  );
}
