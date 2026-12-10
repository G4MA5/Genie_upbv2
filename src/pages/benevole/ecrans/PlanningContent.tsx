import React from 'react';
import { Modele } from '../useBenevole';

export default function PlanningContent({ model }: { model: Modele }) {
  const p = model.planning;
  if (p.chargement) {
    return <p role="status" style={{ padding: '24px 18px', textAlign: 'center', fontSize: 15, fontWeight: 700, color: '#4a5578' }}>Chargement du planning...</p>;
  }
  if (p.vide) {
    return (
      <div style={{ padding: '16px 18px' }}>
        <div style={{ background: 'rgba(255,255,255,.78)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,.95)', borderRadius: 28, padding: 24, textAlign: 'center' }}>
          <i className="ph-fill ph-calendar-dots" style={{ fontSize: 30, color: '#1f5fd6' }} />
          <h2 style={{ margin: '8px 0 0', fontSize: 20, fontWeight: 900 }}>Aucun poste planifié</h2>
          <p style={{ margin: '6px 0 0', fontSize: 14, fontWeight: 700, color: '#4a5578' }}>{p.message ?? 'Tes prochains postes apparaîtront ici dès qu’ils te seront attribués.'}</p>
        </div>
      </div>
    );
  }
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div style={{ padding: '0 18px' }}>
        <div style={{ marginTop: 10, display: 'flex', gap: 6, background: 'rgba(255,255,255,.55)', backdropFilter: 'blur(14px)', border: '1px solid rgba(255,255,255,.9)', borderRadius: 999, padding: 4, overflowX: 'auto' }}>
          {p.tabs.map((d) => (
            <button key={d.key} type="button" onClick={d.onClick} style={{ flex: 1, minWidth: 120, height: 40, borderRadius: 999, border: 'none', background: d.bg, color: d.fg, fontSize: 14, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, textTransform: 'capitalize' }}>
              <i className="ph-bold ph-calendar-blank" />{d.label}
            </button>
          ))}
        </div>
        <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>
          {p.summary.map((k) => (
            <div key={k.label} style={{ background: 'rgba(255,255,255,.78)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,.95)', borderRadius: 22, padding: '10px 12px' }}>
              <div style={{ width: 30, height: 30, borderRadius: 15, background: k.soft, color: k.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}><i className={k.icon} /></div>
              <div style={{ fontSize: 21, fontWeight: 900, marginTop: 6, lineHeight: 1 }}>{k.value}</div>
              <div style={{ fontSize: 12, color: '#6b7593', fontWeight: 700, marginTop: 2 }}>{k.label}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: '12px 18px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {p.shifts.map((s) => (
          <div key={s.key} style={{ display: 'flex', gap: 10 }}>
            <div style={{ width: 44, flexShrink: 0, paddingTop: 14, fontSize: 13, fontWeight: 900, lineHeight: 1.4 }}>
              {s.start}<br /><span style={{ color: '#9aa2b8', fontWeight: 700 }}>{s.end}</span>
            </div>
            <div style={{ flex: 1, minWidth: 0, background: s.bg, border: `1px solid ${s.border}`, backdropFilter: 'blur(16px)', borderRadius: 24, padding: '12px 14px', boxShadow: s.shadow }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 16, fontWeight: 900, color: s.fg, display: 'flex', alignItems: 'center', gap: 6 }}><i className={s.icon} />{s.poste}</span>
                <span style={{ fontSize: 11, fontWeight: 900, padding: '4px 9px', borderRadius: 999, background: s.pillBg, color: s.pillFg, flexShrink: 0 }}>{s.status}</span>
              </div>
              {s.action && <div style={{ fontSize: 13, color: s.sub, marginTop: 2, fontWeight: 700 }}>{s.action}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
