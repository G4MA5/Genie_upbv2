import React from 'react';
import { Modele } from '../useBenevole';
import { BTN_RONDE } from './commun';
import { useInstallation } from '../installation';

const TUILE: React.CSSProperties = { background: 'rgba(255,255,255,.78)', border: '1px solid rgba(255,255,255,.95)', borderRadius: 22, padding: 12, textAlign: 'center' };
const ligne = (bg: string, fg: string, icone: string, haut: string | null, texte: string, bordure = true, valeur = false) => (
  <div style={{ padding: '14px 16px', borderBottom: bordure ? '1px solid #eef1f7' : 'none', display: 'flex', alignItems: 'center', gap: 12 }}>
    <div style={{ width: 38, height: 38, borderRadius: 19, background: bg, color: fg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}><i className={icone} /></div>
    <div>
      {haut && <div style={{ fontSize: 12, color: '#6b7593', fontWeight: 700 }}>{haut}</div>}
      <div style={{ fontSize: 15, fontWeight: 800, color: valeur ? '#0b1433' : '#9aa2b8' }}>{texte}</div>
    </div>
  </div>
);

export default function ProfileContent({ model }: { model: Modele }) {
  const inst = useInstallation();
  const st = model.profilStats;
  const srv = model.profilServeur;
  const responsable = srv.responsable;
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '2px 18px 16px', minHeight: 0, overflow: 'visible' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" onClick={model.retourScan} aria-label="Retour" style={BTN_RONDE}><i className="ph-bold ph-arrow-left" /></button>
        <h2 style={{ fontSize: 30, margin: 0, fontWeight: 900 }}>Profil</h2>
      </div>

      <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
        <div style={{ width: 88, height: 88, borderRadius: 44, background: 'linear-gradient(135deg,#1f5fd6,#0b3a93)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 30, border: '4px solid #fff', boxShadow: '0 10px 24px rgba(31,95,214,.3)' }}>{model.initiales}</div>
        <div style={{ fontSize: 24, fontWeight: 900, marginTop: 10 }}>{model.nomAffiche || 'Mon compte'}</div>
        {model.email && <div style={{ fontSize: 14, color: '#4a5578', fontWeight: 700 }}>{model.email}</div>}
        {st.acceptee && (
          <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6, background: '#dff5e8', color: '#11683a', borderRadius: 999, padding: '5px 12px', fontSize: 13, fontWeight: 900 }}>
            <i className="ph-fill ph-seal-check" />Acceptée
          </div>
        )}
      </div>

      <div style={{ marginTop: 16, display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>
        {[
          ['ph-fill ph-map-pin-area', '#1f5fd6', st.postes === null ? '—' : String(st.postes), 'postes aujourd’hui'],
          ['ph-fill ph-clock', '#7b3fe4', st.heures === null ? '—' : `${st.heures} h`, 'planifiées'],
          ['ph-fill ph-qr-code', '#1fa35a', st.scans === null ? '—' : String(st.scans), 'scans validés'],
        ].map(([i, c, v, l]) => (
          <div key={l} style={TUILE}>
            <i className={i} style={{ fontSize: 22, color: c }} />
            <div style={{ fontSize: 21, fontWeight: 900 }}>{v}</div>
            <div style={{ fontSize: 12, color: '#6b7593', fontWeight: 700 }}>{l}</div>
          </div>
        ))}
      </div>

      {/* Donnees du serveur (GET /api/benevoles/moi) : rien n'est invente, une absence est dite comme telle */}
      <div style={{ marginTop: 10, background: 'rgba(255,255,255,.78)', border: '1px solid rgba(255,255,255,.95)', borderRadius: 26, overflow: 'hidden', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        {ligne('#e4ebf8', '#1f5fd6', 'ph-fill ph-phone', "Responsable d'équipe", responsable ? `${responsable.prenom ?? ''} ${responsable.nom ?? ''}`.trim() || 'Nom non renseigné' : srv.charge ? 'Aucun responsable désigné' : 'Chargement...', true, !!responsable)}
        {responsable?.telephone && (
          <a href={`tel:${responsable.telephone.replace(/[^\d+]/g, '')}`} style={{ padding: '0 16px 12px 66px', marginTop: -6, fontSize: 14, fontWeight: 800, color: '#1f5fd6', textDecoration: 'none' }}>
            {responsable.telephone}
          </a>
        )}
        {srv.equipe && ligne('#fff1e6', '#f47a1f', 'ph-fill ph-users-three', 'Rattachement', srv.equipe.nom ?? 'Non renseigné', true, !!srv.equipe.nom)}
        {ligne('#efe7fd', '#7b3fe4', 'ph-fill ph-map-pin', 'Point de rendez-vous', srv.pointRendezVous ?? (srv.charge ? 'Non renseigné' : 'Chargement...'), true, !!srv.pointRendezVous)}
        <div style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 38, height: 38, borderRadius: 19, background: '#fff1e6', color: '#f47a1f', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}><i className="ph-fill ph-bell-ringing" /></div>
          <div style={{ flex: 1, fontSize: 15, fontWeight: 800 }}>Rappels de planning</div>
          <button
            type="button" role="switch" aria-checked={!!srv.rappels} aria-label="Rappels de planning"
            disabled={!srv.charge || srv.enCours} onClick={srv.basculerRappels}
            style={{ width: 52, height: 30, borderRadius: 15, border: 'none', padding: 3, background: srv.rappels ? '#1fa35a' : '#c8d0e0', cursor: srv.charge && !srv.enCours ? 'pointer' : 'default', opacity: srv.charge ? 1 : 0.5, display: 'flex', justifyContent: srv.rappels ? 'flex-end' : 'flex-start' }}
          >
            <span style={{ width: 24, height: 24, borderRadius: 12, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.25)' }} />
          </button>
        </div>
      </div>
      {srv.erreur && <p role="alert" style={{ margin: '8px 4px 0', fontSize: 13, fontWeight: 800, color: '#c41a3d' }}>{srv.erreur}</p>}

      {(inst.peutInstaller || inst.aideIphone) && (
        <div style={{ marginTop: 10, background: 'rgba(255,255,255,.78)', border: '1px solid rgba(255,255,255,.95)', borderRadius: 26, padding: 16 }}>
          {inst.peutInstaller ? (
            <button type="button" onClick={inst.installer} style={{ width: '100%', height: 48, borderRadius: 999, border: 'none', background: '#0b1433', color: '#fff', fontSize: 15, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' }}>
              <i className="ph-bold ph-download-simple" /> Installer l'application
            </button>
          ) : (
            <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#283657' }}>Pour installer l'application : touche « Partager », puis « Sur l'écran d'accueil ».</p>
          )}
        </div>
      )}

      <button type="button" onClick={model.deconnexion} style={{ marginTop: 12, height: 54, borderRadius: 999, border: 'none', background: '#fde6eb', color: '#c41a3d', fontSize: 16, fontWeight: 900, fontFamily: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, flexShrink: 0 }}>
        <i className="ph-bold ph-sign-out" />Se déconnecter
      </button>
    </div>
  );
}
