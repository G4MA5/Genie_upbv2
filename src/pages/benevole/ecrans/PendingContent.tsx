import React from 'react';
import { Modele } from '../useBenevole';
import { BoutonPrincipal, BTN_RONDE, mascotte, TRAME, VERRE } from './commun';

/** Candidature bénévole : où en est ma demande ? Les statuts viennent du serveur. */
export default function PendingContent({ model }: { model: Modele }) {
  const { cand, candAction, deconnexion, nomAffiche, initiales, chargementDemande, erreurDemande, rechargerDemande } = model;
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '6px 18px 28px', minHeight: 0, overflow: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 46, height: 46, borderRadius: 23, background: 'linear-gradient(135deg,#1f5fd6,#0b3a93)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, border: '3px solid #fff' }}>{initiales}</div>
          <div>
            <div style={{ fontSize: 13, color: '#4a5578', fontWeight: 700 }}>Bonjour,</div>
            <div style={{ fontSize: 18, fontWeight: 900, lineHeight: 1.1 }}>{nomAffiche || model.email || 'bénévole'}</div>
          </div>
        </div>
        <button type="button" onClick={deconnexion} title="Déconnexion" aria-label="Se déconnecter" style={BTN_RONDE}><i className="ph-bold ph-sign-out" /></button>
      </div>

      <div style={{ position: 'relative', height: 176, flexShrink: 0, marginTop: 4 }}>
        <div style={{ ...TRAME, position: 'absolute', left: '50%', top: -10, width: 220, height: 220, marginLeft: -110 }} />
        <img src={mascotte} alt="Mascotte" style={{ position: 'absolute', left: '50%', top: 4, width: 168, marginLeft: -84, display: 'block' }} />
      </div>
      <h1 style={{ margin: 0, fontSize: 26, lineHeight: 1.1, fontWeight: 900, textAlign: 'center' }}>{chargementDemande && !model.cand.steps.length ? 'Chargement...' : cand.headline}</h1>

      {erreurDemande && <p role="alert" style={{ margin: '16px 0 0', textAlign: 'center', fontSize: 14, fontWeight: 700, color: '#c41a3d' }}>{erreurDemande}</p>}

      {!erreurDemande && cand.steps.length > 0 && (
        <div style={{ ...VERRE, marginTop: 14, borderRadius: 28, padding: 18, boxShadow: '0 14px 30px rgba(31,95,214,.1)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 14, color: '#4a5578', fontWeight: 800 }}>Candidature bénévole</span>
            <span style={{ fontSize: 12, fontWeight: 900, padding: '6px 12px', borderRadius: 999, background: cand.pillBg, color: cand.pillFg, display: 'flex', alignItems: 'center', gap: 5 }}>
              <i className={cand.pillIcon} />{cand.pill}
            </span>
          </div>
          <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column' }}>
            {cand.steps.map((s) => (
              <div key={s.titre} style={{ display: 'flex', gap: 12 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 28, flexShrink: 0 }}>
                  <div style={{ width: 28, height: 28, borderRadius: 14, background: s.dotBg, border: `2.5px solid ${s.dotBorder}`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', color: s.iconColor, fontSize: 14 }}>
                    <i className={s.icon} />
                  </div>
                  <div style={{ width: 3, borderRadius: 2, flex: 1, minHeight: 12, background: s.lineColor }} />
                </div>
                <div style={{ paddingBottom: 12, paddingTop: 3 }}>
                  <div style={{ fontSize: 15, fontWeight: 800, color: s.titleColor }}>{s.titre}</div>
                  <div style={{ fontSize: 13, color: '#6b7593', marginTop: 1, fontWeight: 600 }}>{s.sous}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {cand.avertissement && (
        <p role="alert" style={{ margin: '12px 0 0', borderRadius: 22, background: '#fff1e6', padding: 16, textAlign: 'center', fontSize: 14, fontWeight: 700, color: '#a84b08' }}>{cand.avertissement}</p>
      )}

      <div style={{ flex: 1, minHeight: 12 }} />
      {erreurDemande ? (
        <BoutonPrincipal onClick={() => rechargerDemande()} icone="ph-bold ph-arrow-clockwise" bg="#fff" fg="#0b1433" ombre="0 12px 24px rgba(11,20,51,.18)">Réessayer</BoutonPrincipal>
      ) : (
        cand.steps.length > 0 && cand.btn && (
          <BoutonPrincipal onClick={candAction} icone={cand.btnIcon} bg={cand.btnBg} fg={cand.btnFg} ombre="0 12px 24px rgba(11,20,51,.18)">{cand.btn}</BoutonPrincipal>
        )
      )}
    </div>
  );
}
