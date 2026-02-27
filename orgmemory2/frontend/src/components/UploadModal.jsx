import { useState, useRef } from 'react';
import { useDocStore } from '../store/index.js';
import api from '../lib/api.js';

export default function UploadModal({ onClose }) {
  const [tab, setTab] = useState('pdf');
  const [file, setFile] = useState(null);
  const [drag, setDrag] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const fileRef = useRef(null);
  const { addDocument } = useDocStore();

  const uploadPDF = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await api.post('/api/ingest/pdf', fd);
      addDocument({ id: data.documentId, title: file.name.replace(/\.pdf$/i, ''), status: 'processing', source: 'pdf', chunk_count: 0 });
      setDone(true);
      setTimeout(onClose, 1400);
    } catch (err) {
      alert(err.response?.data?.error || 'Upload failed');
    } finally { setLoading(false); }
  };

  const uploadManual = async () => {
    if (!title.trim() || !content.trim()) return;
    setLoading(true);
    try {
      const { data } = await api.post('/api/ingest/manual', { title, content });
      addDocument({ id: data.documentId, title, status: 'ready', source: 'manual', chunk_count: data.chunkCount });
      setDone(true);
      setTimeout(onClose, 1400);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed');
    } finally { setLoading(false); }
  };

  return (
    <Modal onClose={onClose}>
      <ModalHeader title="Add Knowledge" onClose={onClose} />

      <Tabs tab={tab} tabs={['pdf', 'manual']} labels={{ pdf: 'PDF Upload', manual: 'Manual Text' }} onChange={setTab} />

      {done ? (
        <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--accent)', fontSize: 13 }}>✓ Added — processing in background...</div>
      ) : tab === 'pdf' ? (
        <>
          <DropZone file={file} drag={drag}
            onDrop={f => { setDrag(false); if (f?.type === 'application/pdf') setFile(f); }}
            onDragOver={() => setDrag(true)} onDragLeave={() => setDrag(false)}
            onClick={() => fileRef.current?.click()}
          />
          <input ref={fileRef} type="file" accept="application/pdf" onChange={e => setFile(e.target.files[0])} style={{ display: 'none' }} />
          <Btn label={loading ? 'Processing...' : 'Ingest PDF'} disabled={!file || loading} onClick={uploadPDF} />
        </>
      ) : (
        <>
          <input
            value={title} onChange={e => setTitle(e.target.value)}
            placeholder="Document title"
            style={{ width: '100%', padding: '10px 12px', marginBottom: 10, borderRadius: 8, border: '1px solid var(--border2)', background: 'var(--bg)', color: 'var(--text)', fontFamily: 'inherit', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
          />
          <textarea
            value={content} onChange={e => setContent(e.target.value)}
            placeholder="Paste your document content here..."
            rows={8}
            style={{ width: '100%', padding: '10px 12px', marginBottom: 16, borderRadius: 8, border: '1px solid var(--border2)', background: 'var(--bg)', color: 'var(--text)', fontFamily: 'inherit', fontSize: 13, outline: 'none', resize: 'none', lineHeight: 1.6, boxSizing: 'border-box' }}
          />
          <Btn label={loading ? 'Processing...' : 'Ingest Text'} disabled={!title.trim() || !content.trim() || loading} onClick={uploadManual} />
        </>
      )}
    </Modal>
  );
}

function DropZone({ file, drag, onDrop, onDragOver, onDragLeave, onClick }) {
  return (
    <div
      onClick={onClick}
      onDragOver={e => { e.preventDefault(); onDragOver(); }}
      onDragLeave={onDragLeave}
      onDrop={e => { e.preventDefault(); onDrop(e.dataTransfer.files[0]); }}
      style={{
        borderRadius: 10, padding: '36px 20px', marginBottom: 16, textAlign: 'center', cursor: 'pointer',
        border: `2px dashed ${drag ? 'var(--accent)' : file ? 'rgba(74,222,128,0.4)' : 'var(--border2)'}`,
        background: drag ? 'var(--accent-dim)' : 'var(--bg)',
      }}
    >
      <div style={{ fontSize: 28, marginBottom: 8 }}>📄</div>
      <div style={{ fontSize: 13, color: file ? 'var(--accent)' : 'var(--muted)' }}>
        {file ? file.name : 'Drop PDF here or click to browse'}
      </div>
      {file && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>{(file.size / 1024 / 1024).toFixed(1)} MB</div>}
    </div>
  );
}

function Modal({ children, onClose }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={{ width: 480, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24 }}>
        {children}
      </div>
    </div>
  );
}

function ModalHeader({ title, onClose }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
      <span style={{ fontSize: 14, fontWeight: 500 }}>{title}</span>
      <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 16, fontFamily: 'inherit' }}>✕</button>
    </div>
  );
}

function Tabs({ tab, tabs, labels, onChange }) {
  return (
    <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)', marginBottom: 16 }}>
      {tabs.map(t => (
        <button key={t} onClick={() => onChange(t)} style={{
          flex: 1, padding: '8px 0', borderRadius: 6, fontSize: 12, fontFamily: 'inherit', cursor: 'pointer', transition: 'all .15s',
          background: tab === t ? 'var(--surface2)' : 'transparent',
          color: tab === t ? 'var(--text)' : 'var(--muted)',
          border: tab === t ? '1px solid var(--border2)' : '1px solid transparent',
        }}>{labels[t]}</button>
      ))}
    </div>
  );
}

function Btn({ label, disabled, onClick }) {
  return (
    <button onClick={onClick} disabled={disabled}
      style={{ width: '100%', padding: '11px 0', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#0d0e11', fontFamily: 'inherit', fontSize: 13, fontWeight: 500, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.4 : 1 }}>
      {label}
    </button>
  );
}
