export default function DebugPanel({ open, data, onClose }) {
  return (
    <div style={{
      position: 'fixed', right: 0, top: 0, bottom: 0, width: 380,
      background: 'var(--surface)', borderLeft: '1px solid var(--border)',
      display: 'flex', flexDirection: 'column', zIndex: 100,
      transform: open ? 'translateX(0)' : 'translateX(100%)',
      transition: 'transform .3s ease',
    }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 11, letterSpacing: '2px', textTransform: 'uppercase', color: 'var(--accent)' }}>Retrieval Debug</span>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 16, fontFamily: 'inherit' }}>✕</button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {!data
          ? <p style={{ color: 'var(--muted)', fontSize: 12, textAlign: 'center', marginTop: 20 }}>Ask a question to see retrieval data</p>
          : <>
              {/* Query Analysis */}
              <Section title="Query Analysis">
                <Row k="Language"       v={data.queryAnalysis?.language} />
                <Row k="Tags"           v={`[${(data.queryAnalysis?.tags || []).join(', ')}]`} />
                <Row k="Candidates"     v={data.totalCandidates} />
                <Row k="Used for LLM"   v={data.chunksUsed} />
                <Row k="Threshold"      v={data.confidenceThreshold} />
                <Row k="Retrieval"      v={`${data.retrievalMs}ms`} />
              </Section>

              {/* Expanded queries — the key accuracy feature */}
              {data.expandedQueries?.length > 1 && (
                <div>
                  <Label>Query Expansion ({data.expandedQueries.length} variants)</Label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {data.expandedQueries.map((q, i) => (
                      <div key={i} style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, padding: '8px 10px', fontSize: 11, color: i === 0 ? 'var(--text)' : 'var(--muted)', display: 'flex', gap: 8 }}>
                        <span style={{ color: i === 0 ? 'var(--accent)' : 'var(--border2)', flexShrink: 0 }}>
                          {i === 0 ? '◆ original' : `◇ variant ${i}`}
                        </span>
                        <span style={{ fontStyle: i === 0 ? 'normal' : 'italic' }}>{q}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Top chunks */}
              <div>
                <Label>Top Candidates ({(data.topCandidates || []).length})</Label>
                {(data.topCandidates || []).map((c, i) => (
                  <ChunkCard key={i} chunk={c} threshold={data.confidenceThreshold} />
                ))}
              </div>
            </>
        }
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div>
      <Label>{title}</Label>
      <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {children}
      </div>
    </div>
  );
}

function Label({ children }) {
  return <div style={{ fontSize: 10, letterSpacing: '1.5px', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>{children}</div>;
}

function Row({ k, v }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '2px 0' }}>
      <span style={{ color: 'var(--muted)' }}>{k}</span>
      <span style={{ color: 'var(--text)', fontWeight: 500 }}>{v ?? '—'}</span>
    </div>
  );
}

function ChunkCard({ chunk, threshold }) {
  const passed = chunk.finalScore >= threshold;
  const color  = chunk.finalScore >= 0.80 ? 'var(--accent)' : chunk.finalScore >= 0.68 ? 'var(--warn)' : 'var(--danger)';

  return (
    <div style={{ background: 'var(--bg)', border: `1px solid ${passed ? 'var(--border)' : 'rgba(248,113,113,0.2)'}`, borderRadius: 6, padding: 12, marginBottom: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 11, color: 'var(--accent)' }}>{chunk.docTitle}</span>
        <span style={{ fontSize: 12, fontWeight: 600, color }}>{chunk.finalScore}</span>
      </div>

      {chunk.sectionName && (
        <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 4 }}>§ {chunk.sectionName}</div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginBottom: 6 }}>
        {(chunk.tags || []).map(t => (
          <span key={t} style={{ padding: '1px 5px', background: 'var(--surface2)', border: '1px solid var(--border2)', borderRadius: 3, fontSize: 10, color: 'var(--muted)' }}>{t}</span>
        ))}
        {chunk.variantHits > 1 && (
          <span style={{ padding: '1px 5px', background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.3)', borderRadius: 3, fontSize: 10, color: 'var(--accent)' }}>
            matched {chunk.variantHits} variants
          </span>
        )}
      </div>

      <div style={{ fontSize: 11, color: 'var(--muted)', fontStyle: 'italic', lineHeight: 1.6, marginBottom: 8 }}>"{chunk.snippet}"</div>

      {/* Score breakdown */}
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 4, padding: 8 }}>
        <SRow k="semantic similarity" v={chunk.semanticScore} />
        <SRow k="tag match bonus"     v={`+${(chunk.tagMatches * 0.1).toFixed(2)}`} />
        <SRow k="keyword bonus"       v={`+${Math.min(chunk.kwHits * 0.02, 0.08).toFixed(2)}`} />
        {chunk.variantHits > 1 && <SRow k="multi-variant bonus" v={`+${((chunk.variantHits - 1) * 0.05).toFixed(2)}`} />}
        <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
        <SRow k="final score" v={chunk.finalScore} highlight={color} />
      </div>

      {!passed && (
        <div style={{ fontSize: 10, color: 'var(--danger)', marginTop: 5 }}>✕ Below threshold — not used</div>
      )}
    </div>
  );
}

function SRow({ k, v, highlight }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, padding: '2px 0' }}>
      <span style={{ color: 'var(--muted)' }}>{k}</span>
      <span style={{ color: highlight || 'var(--text)', fontWeight: highlight ? 600 : 500 }}>{v}</span>
    </div>
  );
}