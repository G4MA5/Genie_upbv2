import React from 'react';
import { Modele } from '../useBenevole';

export default function BottomNav({ model }: { model: Modele }) {
  const sc = model.ecran;
  const dark = sc === 'scan';
  const onglet = (cle: 'history' | 'planning', label: string, icone: string) => {
    const on = sc === cle;
    return (
      <button
        type="button" onClick={() => model.allerA(cle)}
        style={{ border: 'none', background: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, cursor: 'pointer', fontFamily: 'inherit', padding: 0, color: on ? (dark ? '#fff' : '#0b1433') : dark ? '#8fa3d6' : '#8a93ab' }}
      >
        <div style={{ width: 52, height: 34, borderRadius: 17, background: on ? (dark ? 'rgba(255,255,255,.16)' : '#dbe8ff') : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>
          <i className={(on ? 'ph-fill ph-' : 'ph-bold ph-') + icone} />
        </div>
        <span style={{ fontSize: 12, fontWeight: 900 }}>{label}</span>
      </button>
    );
  };
  return (
    <div
      className="bottom-nav"
      style={{ position: 'absolute', left: 16, right: 16, bottom: 22, height: 76, borderRadius: 38, background: dark ? 'rgba(11,20,51,.72)' : 'rgba(255,255,255,.82)', backdropFilter: 'blur(24px)', border: `1px solid ${dark ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.95)'}`, boxShadow: '0 14px 34px rgba(11,20,51,.18)', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 96px minmax(0,1fr)', alignItems: 'center', zIndex: 5 }}
    >
      {onglet('history', 'Historique', 'clock-counter-clockwise')}
      <div style={{ position: 'relative', height: '100%', display: 'flex', justifyContent: 'center' }}>
        <button
          type="button" aria-label="Scanner" onClick={() => model.allerA('scan')}
          style={{ position: 'absolute', top: -26, width: 76, height: 76, borderRadius: 38, border: `5px solid ${dark ? '#0b1433' : '#fff'}`, background: 'radial-gradient(circle at 32% 28%,#ffd2a8 0%,#ff9a4a 30%,#f47a1f 60%,#c24f00 100%)', color: '#fff', fontSize: 34, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'bnv-pulse 2.4s ease-in-out infinite' }}
        >
          <i className="ph-bold ph-scan" />
        </button>
        <span style={{ position: 'absolute', bottom: 9, fontSize: 12, fontWeight: 900, color: dark ? '#fff' : '#0b1433' }}>Scanner</span>
      </div>
      {onglet('planning', 'Planning', 'calendar-dots')}
    </div>
  );
}
