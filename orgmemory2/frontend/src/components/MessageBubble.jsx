import { useState } from 'react';

export default function MessageBubble({ message }) {
  if (message.role === 'user') {
    return (
      <div className="fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
        <div style={{ fontSize: 10, letterSpacing: '1.5px', textTransform: 'uppercase', color: 'var(--muted)' }}>You</div>
        <div style={{ maxWidth: 680, padding: '14px 18px', borderRadius: '10px 10px 3px 10px', border: '1px solid var(--border2)', background: 'var(--surface2)', fontSize: 13, lineHeight: 1.7, color: 'var(--text)' }}>
          {message.content}
        </div>
      </div>
    );
  }

  const pct = Math.round((message.confidence || 0) * 100);
  const fillColor = message.confidenceLabel === 'high' ? 'var(--accent)' : message.confidenceLabel === 'medium' ? 'var(--warn)' : 'var(--danger)';

  return (
    <div className="fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
      <div style={{ fontSize: 10, letterSpacing: '1.5px', textTransform: 'uppercase', color: 'var(--muted)' }}>
        OrgMemory {message.latencyMs ? <span style={{ color: 'var(--border2)', marginLeft: 6 }}>{message.latencyMs}ms</span> : null}
      </div>
      <div style={{ maxWidth: 680, padding: '14px 18px', borderRadius: '10px 10px 10px 3px', border: '1px solid var(--border)', background: 'var(--surface)', fontSize: 13, lineHeight: 1.7, color: message.blocked ? 'var(--muted)' : 'var(--text)', fontStyle: message.blocked ? 'italic' : 'normal' }}>
        <div>{message.content}</div>
        {message.confidence !== undefined && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <span style={{ fontSize: 10, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--muted)', whiteSpace: 'nowrap' }}>Confidence</span>
            <div style={{ flex: 1, height: 4, borderRadius: 2, background: 'var(--border)', overflow: 'hidden' }}>
              <div className="conf-fill" style={{ height: '100%', width: `${pct}%`, background: fillColor, borderRadius: 2 }} />
            </div>
            <span style={{ fontSize: 11, fontWeight: 600, color: fillColor, whiteSpace: 'nowrap' }}>{pct}%</span>
          </div>
        )}
      </div>
      {message.sources?.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, maxWidth: 680 }}>
          {message.sources.map((s, i) => <SourceChip key={i} title={s.title} snippet={s.snippet} />)}
        </div>
      )}
    </div>
  );
}

function SourceChip({ title, snippet }) {
  const [hover, setHover] = useState(false);
  return (
    <div
      title={snippet}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        padding: '5px 10px', borderRadius: 4, fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, transition: 'all .15s',
        border: `1px solid ${hover ? 'var(--accent-border)' : 'var(--border2)'}`,
        color: hover ? 'var(--accent)' : 'var(--muted)',
        background: hover ? 'var(--accent-dim)' : 'transparent',
      }}
    >↗ {title}</div>
  );
}
