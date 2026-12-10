import React from 'react';
import { Modele } from '../useBenevole';
import { BTN_RONDE } from './commun';

const quand = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { timeZone: 'Africa/Abidjan', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export default function AppHeader({ model }: { model: Modele }) {
  const n = model.notifications;
  return (
    <div style={{ padding: '2px 18px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0, position: 'relative' }}>
      <h2 style={{ fontSize: 30, margin: 0, fontWeight: 900 }}>{model.headerTitle}</h2>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" aria-label={n.nonLues ? `Notifications, ${n.nonLues} non lue(s)` : 'Notifications'} aria-expanded={n.ouvert} onClick={n.basculer} style={{ ...BTN_RONDE, position: 'relative' }}>
          <i className="ph-bold ph-bell" />
          {n.nonLues > 0 && (
            <span style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, background: '#e2264d', color: '#fff', fontSize: 11, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px', border: '2px solid #fff' }}>
              {n.nonLues > 9 ? '9+' : n.nonLues}
            </span>
          )}
        </button>
        <button
          type="button" aria-label="Mon profil" onClick={() => model.allerA('profile')}
          style={{ width: 46, height: 46, borderRadius: 23, border: '3px solid #fff', background: 'linear-gradient(135deg,#1f5fd6,#0b3a93)', color: '#fff', fontWeight: 900, fontSize: 15, fontFamily: 'inherit', cursor: 'pointer', boxShadow: '0 4px 12px rgba(31,95,214,.25)' }}
        >
          {model.initiales}
        </button>
      </div>
      {n.ouvert && (
        <div role="dialog" aria-label="Notifications" style={{ position: 'absolute', top: 54, right: 18, left: 18, zIndex: 20, background: '#fff', borderRadius: 24, boxShadow: '0 20px 40px rgba(11,20,51,.22)', maxHeight: 360, overflow: 'auto', padding: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 6px 8px' }}>
            <strong style={{ fontSize: 16 }}>Notifications</strong>
            {n.nonLues > 0 && (
              <button type="button" onClick={n.toutesLues} style={{ border: 'none', background: 'none', color: '#1f5fd6', fontSize: 13, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' }}>Tout marquer comme lu</button>
            )}
          </div>
          {n.erreur && <p role="alert" style={{ margin: 0, padding: 6, fontSize: 13, fontWeight: 700, color: '#c41a3d' }}>{n.erreur}</p>}
          {!n.erreur && n.chargement && <p style={{ margin: 0, padding: 6, fontSize: 14, color: '#6b7593', fontWeight: 700 }}>Chargement...</p>}
          {!n.erreur && !n.chargement && n.liste.length === 0 && <p style={{ margin: 0, padding: 6, fontSize: 14, color: '#6b7593', fontWeight: 700 }}>Aucune notification.</p>}
          {n.liste.map((x) => (
            <button
              key={x.id} type="button" onClick={() => !x.lue && n.lue(x.id)}
              style={{ width: '100%', textAlign: 'left', border: 'none', background: x.lue ? 'transparent' : '#f2f5fb', borderRadius: 16, padding: '10px 12px', marginTop: 4, fontFamily: 'inherit', cursor: x.lue ? 'default' : 'pointer', display: 'block' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: x.lue ? 700 : 900, color: '#0b1433' }}>{x.titre}</span>
                <span style={{ fontSize: 11, color: '#6b7593', fontWeight: 700, flexShrink: 0 }}>{quand(x.date_heure)}</span>
              </div>
              <div style={{ fontSize: 13, color: '#4a5578', fontWeight: 600, marginTop: 2 }}>{x.message}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
