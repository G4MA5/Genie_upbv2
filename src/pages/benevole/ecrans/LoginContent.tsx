import React from 'react';
import { Link } from 'react-router-dom';
import { AvisRedirectionUpb } from '../../../hooks/useRedirectionBaseUpb';
import { Modele } from '../useBenevole';
import { BoutonPrincipal, Erreur, mascotte, TRAME, VERRE } from './commun';

const CHAMP: React.CSSProperties = {
  marginTop: 18, height: 58, borderRadius: 20, background: '#fff', border: '1.5px solid #dbe6f8',
  display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px',
};
const INPUT: React.CSSProperties = {
  flex: 1, minWidth: 0, border: 'none', background: 'none', fontSize: 16, fontWeight: 700, fontFamily: 'inherit', color: '#0b1433',
};
const LIEN: React.CSSProperties = {
  marginTop: 12, textAlign: 'center', fontSize: 14, fontWeight: 800, color: '#1f5fd6', textDecoration: 'underline',
  background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
};
const PUCE = (bg: string, rot: string, pos: React.CSSProperties): React.CSSProperties => ({
  position: 'absolute', transform: `rotate(${rot})`, background: bg, color: '#fff', fontWeight: 900, fontSize: 14,
  padding: '6px 12px', borderRadius: 999, border: '3px solid #fff', boxShadow: `0 8px 18px ${bg}4d`, display: 'flex',
  alignItems: 'center', gap: 5, ...pos,
});

/** Connexion : e-mail et code ; matricule seulement à la première inscription. */
export default function LoginContent({ model }: { model: Modele }) {
  const c = model.connexion;
  const { etape } = c;
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative', minHeight: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,.6)', backdropFilter: 'blur(14px)', border: '1px solid rgba(255,255,255,.9)', borderRadius: 999, padding: '5px 14px 5px 5px' }}>
          <div style={{ background: '#0b1433', color: '#fff', borderRadius: 999, padding: '3px 10px', fontWeight: 900, fontSize: 12 }}>GÉNIE UPB</div>
          <span style={{ fontWeight: 800, fontSize: 13, color: '#0e3f9e' }}>Espace bénévole</span>
        </div>
      </div>

      <div style={{ position: 'relative', height: 310, flexShrink: 0 }}>
        <div style={{ ...TRAME, position: 'absolute', left: '50%', top: 18, width: 300, height: 300, marginLeft: -150, backgroundImage: 'radial-gradient(rgba(31,95,214,.28) 1.3px,transparent 1.6px)' }} />
        <div style={{ position: 'absolute', left: '50%', top: 60, width: 210, height: 210, marginLeft: -105, borderRadius: '50%', background: 'radial-gradient(circle,rgba(255,255,255,.95) 0%,rgba(255,255,255,0) 70%)' }} />
        <div style={PUCE('#1fa35a', '-8deg', { left: 18, top: 40 })}><i className="ph-bold ph-chart-bar" />Économie</div>
        <div style={PUCE('#f47a1f', '12deg', { right: 14, top: 52 })}><i className="ph-bold ph-robot" />Technologie</div>
        <div style={PUCE('#e2264d', '-6deg', { left: 26, bottom: 52 })}><i className="ph-bold ph-scales" />Droit</div>
        <div style={PUCE('#7b3fe4', '7deg', { right: 16, bottom: 96 })}><i className="ph-bold ph-laptop" />Innovation</div>
        <img src={mascotte} alt="Mascotte GÉNIE UPB" style={{ position: 'absolute', left: '50%', top: 44, width: 220, marginLeft: -110, animation: 'bnv-bob 3.2s ease-in-out infinite' }} />
      </div>

      <div style={{ ...VERRE, flex: 1, margin: '0 12px 12px', borderRadius: 36, padding: '24px 20px 20px', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 40px rgba(31,95,214,.12)' }}>
        {etape === 'connexion' && (
          <>
            <h1 style={{ margin: 0, fontSize: 32, lineHeight: 1.05, fontWeight: 900, textAlign: 'center' }}>
              Prêt à <span style={{ color: '#fff', WebkitTextStroke: '7px #f47a1f', paintOrder: 'stroke fill' }}>scanner</span> ?
            </h1>
            <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.45, color: '#4a5578', fontWeight: 700, textAlign: 'center' }}>Entre ton email, on t'envoie un code.</p>
            <div style={CHAMP}>
              <i className="ph ph-envelope-simple" style={{ fontSize: 22, color: '#1f5fd6' }} />
              <input
                type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                value={c.email} onChange={(e) => { c.setEmail(e.target.value); c.setErreur(null); }}
                onKeyDown={(e) => e.key === 'Enter' && c.envoyerCode()} placeholder="ton.email@exemple.com" style={INPUT}
              />
            </div>
            <Erreur texte={c.erreur} />
            <div style={{ flex: 1, minHeight: 12 }} />
            <BoutonPrincipal disabled={c.envoi} onClick={() => c.envoyerCode()}>{c.envoi ? 'Envoi du code...' : 'Recevoir mon code'}</BoutonPrincipal>
            <button type="button" style={LIEN} onClick={() => { c.setErreur(null); c.setEtape('matricule'); }}>Première fois ? Je m'inscris avec mon matricule</button>
          </>
        )}

        {etape === 'matricule' && (
          <>
            <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.1, fontWeight: 900, textAlign: 'center' }}>Je m'inscris</h1>
            <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.45, color: '#4a5578', fontWeight: 700, textAlign: 'center' }}>Entre ton matricule étudiant. Il figure sur ta carte.</p>
            <div style={CHAMP}>
              <i className="ph ph-user" style={{ fontSize: 22, color: '#1f5fd6' }} />
              <input
                value={c.matricule} onChange={(e) => { c.setMatricule(e.target.value); c.setErreur(null); c.redirectionUpb.annuler(); }}
                onKeyDown={(e) => e.key === 'Enter' && c.verifierMatricule()} autoComplete="off" autoCapitalize="characters"
                placeholder="Ton matricule" style={{ ...INPUT, textTransform: 'uppercase', letterSpacing: '.08em' }}
              />
            </div>
            <Erreur texte={c.erreur} />
            <AvisRedirectionUpb reste={c.redirectionUpb.reste} annuler={c.redirectionUpb.annuler} className="block text-center mt-2" />
            <div style={{ flex: 1, minHeight: 12 }} />
            <BoutonPrincipal disabled={c.envoi} onClick={c.verifierMatricule}>{c.envoi ? 'Vérification...' : 'Continuer'}</BoutonPrincipal>
            <button type="button" style={LIEN} onClick={() => { c.setErreur(null); c.redirectionUpb.annuler(); c.setEtape('connexion'); }}>J'ai déjà un compte</button>
          </>
        )}

        {etape === 'identite' && c.etudiant && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, borderRadius: 20, background: '#f2f5fb', padding: 10 }}>
              <span style={{ width: 52, height: 52, borderRadius: 26, flexShrink: 0, background: '#1f5fd6', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 19 }}>
                {`${c.etudiant.prenom.charAt(0)}${c.etudiant.nom.charAt(0)}`.toUpperCase()}
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 19, fontWeight: 900 }}>{c.etudiant.prenom} {c.etudiant.nom}</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#4a5578', wordBreak: 'break-word' }}>{[c.matricule, c.etudiant.cursus].filter(Boolean).join(' · ')}</div>
              </div>
            </div>
            {c.fermeture ? (
              <p role="alert" style={{ margin: '16px 0 0', textAlign: 'center', fontSize: 15, fontWeight: 700, lineHeight: 1.4, color: '#c41a3d' }}>{c.fermeture}</p>
            ) : (
              <>
                <p style={{ margin: '16px 0 0', textAlign: 'center', fontSize: 15, fontWeight: 700, lineHeight: 1.4, color: '#4a5578' }}>
                  {c.existant && c.emailMasque ? (
                    <>Ton e-mail : <strong style={{ color: '#0b1433', wordBreak: 'break-all' }}>{c.emailMasque}</strong><br />Retape-le pour confirmer.</>
                  ) : 'Quelle adresse e-mail veux-tu utiliser ?'}
                </p>
                <div style={{ ...CHAMP, marginTop: 12 }}>
                  <i className="ph ph-envelope-simple" style={{ fontSize: 22, color: '#1f5fd6' }} />
                  <input
                    type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                    value={c.email} onChange={(e) => { c.setEmail(e.target.value); c.setErreur(null); }}
                    onKeyDown={(e) => e.key === 'Enter' && c.envoyerCode()} placeholder="ton.email@exemple.com" style={INPUT}
                  />
                </div>
                {!c.existant && (
                  <label style={{ marginTop: 14, display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13, fontWeight: 600, lineHeight: 1.45, color: '#4a5578', cursor: 'pointer' }}>
                    <input
                      type="checkbox" checked={c.conditions} onChange={(e) => { c.setConditions(e.target.checked); c.setErreur(null); }}
                      style={{ width: 22, height: 22, flexShrink: 0, accentColor: '#0b1433' }}
                    />
                    <span>
                      J'accepte les conditions d'utilisation et l'utilisation de mes données pour la candidature bénévole et le suivi de présence par QR code.{' '}
                      <a href="/documents" target="_blank" rel="noreferrer" style={{ color: '#0b1433', fontWeight: 800 }}>En savoir plus</a>
                    </span>
                  </label>
                )}
                <Erreur texte={c.erreur} />
              </>
            )}
            <div style={{ flex: 1, minHeight: 12 }} />
            {!c.fermeture && <BoutonPrincipal disabled={c.envoi} onClick={() => c.envoyerCode()}>{c.envoi ? 'Envoi du code...' : 'Recevoir mon code'}</BoutonPrincipal>}
            <button type="button" style={LIEN} onClick={() => { c.setErreur(null); c.setEtape('matricule'); }}>Ce n'est pas moi</button>
          </>
        )}
      </div>

      <Link to="/admin/connexion?suite=/scan" style={{ marginBottom: 14, textAlign: 'center', fontSize: 13, fontWeight: 700, color: '#4a5578', textDecoration: 'none' }}>
        Je fais partie du personnel
      </Link>
    </div>
  );
}
