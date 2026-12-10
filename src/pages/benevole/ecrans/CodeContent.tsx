import React, { useEffect, useRef } from 'react';
import { Modele } from '../useBenevole';
import { BoutonPrincipal, BTN_RONDE, Erreur, mascotte, TRAME } from './commun';

/** Saisie du code à 6 chiffres reçu par e-mail. */
export default function CodeContent({ model }: { model: Modele }) {
  const c = model.connexion;
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const cases = Array.from({ length: c.longueur }, (_, i) => ({
    ch: c.code[i] ?? '',
    bg: c.code[i] ? '#fff' : 'rgba(255,255,255,.6)',
    border: i === c.code.length ? '#f47a1f' : c.code[i] ? '#1f5fd6' : 'rgba(255,255,255,.95)',
  }));
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '6px 18px 30px', minHeight: 0 }}>
      <button type="button" onClick={c.retourLogin} aria-label="Retour" style={{ ...BTN_RONDE, alignSelf: 'flex-start', width: 48, height: 48, fontSize: 22 }}>
        <i className="ph-bold ph-arrow-left" />
      </button>
      <div style={{ position: 'relative', height: 210, flexShrink: 0, marginTop: -6 }}>
        <div style={{ ...TRAME, position: 'absolute', left: '50%', top: 0, width: 240, height: 240, marginLeft: -120 }} />
        <img src={mascotte} alt="Mascotte" style={{ position: 'absolute', left: '50%', top: 14, width: 190, marginLeft: -95, display: 'block' }} />
      </div>
      <h1 style={{ margin: '6px 0 0', fontSize: 30, lineHeight: 1.1, fontWeight: 900, textAlign: 'center' }}>Vérifie ta boîte mail</h1>
      <p style={{ margin: '8px 0 0', fontSize: 15, color: '#4a5578', fontWeight: 700, lineHeight: 1.4, textAlign: 'center' }}>
        Code à {c.longueur} chiffres envoyé à<br />
        <strong style={{ color: '#0b1433' }}>{c.emailMasque ?? c.email}</strong>
      </p>
      <div style={{ marginTop: 22, position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(6,minmax(0,1fr))', gap: 8 }}>
        {cases.map((b, i) => (
          <div key={i} style={{ height: 62, borderRadius: 18, background: b.bg, border: `2px solid ${b.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 900, boxShadow: '0 6px 16px rgba(31,95,214,.08)' }}>
            {b.ch}
          </div>
        ))}
        <input
          ref={ref}
          value={c.code}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, c.longueur);
            c.setCode(v);
            if (v.length === c.longueur) c.verifier(v);
          }}
          inputMode="numeric" autoComplete="one-time-code" maxLength={c.longueur} aria-label={`Code à ${c.longueur} chiffres`}
          style={{ position: 'absolute', inset: 0, opacity: 0, fontSize: 16, cursor: 'text' }}
        />
      </div>
      <Erreur texte={c.erreur} />
      <div style={{ marginTop: 14, textAlign: 'center', fontSize: 14, color: '#4a5578', fontWeight: 700 }}>
        Pas reçu ?{' '}
        <button
          type="button"
          disabled={c.renvoiDans > 0 || c.envoi}
          onClick={() => c.envoyerCode(false)}
          style={{ background: 'none', border: 'none', fontFamily: 'inherit', fontSize: 14, fontWeight: 900, textDecoration: c.renvoiDans > 0 ? 'none' : 'underline', color: c.renvoiDans > 0 ? '#9aa2b8' : '#1f5fd6', cursor: c.renvoiDans > 0 ? 'default' : 'pointer', padding: 0 }}
        >
          {c.renvoiDans > 0 ? `Renvoyer le code (${c.renvoiDans} s)` : 'Renvoyer le code'}
        </button>
      </div>
      <div style={{ flex: 1, minHeight: 12 }} />
      <BoutonPrincipal disabled={c.code.length !== c.longueur || c.envoi} onClick={() => c.verifier()}>
        {c.envoi ? 'Vérification...' : "C'est parti"}
      </BoutonPrincipal>
    </div>
  );
}
