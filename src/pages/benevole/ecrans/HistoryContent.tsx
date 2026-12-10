import React from 'react';
import { Modele } from '../useBenevole';

export default function HistoryContent({ model }: { model: Modele }) {
  const h = model.historique;
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div style={{ padding: '0 18px' }}>
        <div style={{ fontSize: 14, color: '#4a5578', fontWeight: 700, marginTop: 2 }}>Mes scans · {h.date}</div>
        <div style={{ marginTop: 14, display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
          {h.chips.map((f) => (
            <button key={f.key} type="button" onClick={f.onClick} style={{ flexShrink: 0, height: 40, padding: '0 14px', borderRadius: 999, border: `1px solid ${f.border}`, background: f.bg, color: f.fg, fontSize: 14, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, backdropFilter: 'blur(14px)' }}>
              <i className={f.icon} style={{ color: f.iconColor, fontSize: 16 }} />{f.label}
              {f.count !== null && <span style={{ opacity: 0.55 }}>{f.count}</span>}
            </button>
          ))}
        </div>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: '12px 18px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {h.erreur && <p role="alert" style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#c41a3d' }}>{h.erreur}</p>}
        {!h.erreur && h.chargement && <p style={{ margin: 0, textAlign: 'center', fontSize: 14, fontWeight: 700, color: '#6b7593' }}>Chargement...</p>}
        {!h.erreur && !h.chargement && h.rows.length === 0 && <p style={{ margin: '16px 0 0', textAlign: 'center', fontSize: 14, fontWeight: 700, color: '#6b7593' }}>Aucun scan pour le moment.</p>}
        {h.rows.map((r) => (
          <div key={r.key} style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'rgba(255,255,255,.78)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,.95)', borderRadius: 24, padding: '12px 14px', boxShadow: '0 6px 16px rgba(31,95,214,.06)' }}>
            <div style={{ width: 44, height: 44, borderRadius: 22, background: r.soft, color: r.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}><i className={r.icon} /></div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.name}</div>
              <div style={{ fontSize: 13, color: '#6b7593', marginTop: 1, fontWeight: 600 }}>{r.detail}</div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 900, color: r.textColor }}>{r.label}</div>
              <div style={{ fontSize: 13, color: '#4a5578', marginTop: 2, fontFamily: "'JetBrains Mono',monospace" }}>{r.time}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
