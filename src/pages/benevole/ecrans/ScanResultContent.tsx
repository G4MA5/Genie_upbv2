import React from 'react';
import { Modele } from '../useBenevole';

export default function ScanResultContent({ model }: { model: Modele }) {
  const res = model.res;
  if (!res) return null;
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: res.glow }} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '4px 18px 30px', minHeight: 0, position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#fff', fontSize: 14, fontWeight: 800 }}>
          <span style={{ background: 'rgba(255,255,255,.18)', backdropFilter: 'blur(14px)', border: '1px solid rgba(255,255,255,.3)', borderRadius: 999, padding: '7px 14px', display: 'flex', alignItems: 'center', gap: 6 }}>
            <i className={model.scanner.icone} />{model.scanner.ligne2 || 'Scan'}
          </span>
          <span style={{ background: 'rgba(255,255,255,.18)', borderRadius: 999, padding: '7px 12px' }}>{res.time}</span>
        </div>

        <div style={{ marginTop: 30, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          <div key={res.title} style={{ width: 120, height: 120, borderRadius: 60, background: 'rgba(255,255,255,.22)', border: '1px solid rgba(255,255,255,.45)', backdropFilter: 'blur(14px)', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'bnv-pop .45s cubic-bezier(.2,1.5,.4,1) both' }}>
            <div style={{ width: 88, height: 88, borderRadius: 44, background: '#fff', color: res.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 50, boxShadow: '0 10px 24px rgba(0,0,0,.18)' }}>
              <i className={model.resIcon} />
            </div>
          </div>
          <h1 role="status" style={{ fontSize: 40, lineHeight: 1, letterSpacing: '-.01em', margin: '22px 0 0', fontWeight: 900, color: '#fff' }}>{res.title}</h1>
          <p style={{ margin: '10px 0 0', fontSize: 17, lineHeight: 1.4, color: '#fff', fontWeight: 700, maxWidth: 300 }}>{res.message}</p>
        </div>

        {res.hasPerson && (
          <div style={{ marginTop: 24, background: 'rgba(255,255,255,.92)', backdropFilter: 'blur(20px)', borderRadius: 30, padding: 18, display: 'flex', flexDirection: 'column', gap: 12, boxShadow: '0 20px 40px rgba(0,0,0,.15)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 62, height: 62, borderRadius: 31, background: 'linear-gradient(135deg,#d6e3fb,#eef3fd)', color: '#0e3f9e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 22, flexShrink: 0, border: '3px solid #fff', boxShadow: '0 4px 12px rgba(31,95,214,.15)' }}>{res.person.initials}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 22, fontWeight: 900 }}>{res.person.name}</div>
                {res.person.org && (
                  <div style={{ fontSize: 14, color: '#4a5578', fontWeight: 700, marginTop: 1, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <i className="ph-bold ph-graduation-cap" />{res.person.org}
                  </div>
                )}
              </div>
            </div>
            <div style={{ background: '#f2f5fb', borderRadius: 18, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <i className="ph-fill ph-identification-badge" style={{ fontSize: 20, color: '#1f5fd6' }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11, color: '#6b7593', fontWeight: 700 }}>Profil</div>
                <div style={{ fontSize: 14, fontWeight: 900 }}>{res.person.pass}</div>
              </div>
              {res.billet !== null && (
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 11, color: '#6b7593', fontWeight: 700 }}>Billet</div>
                  <div style={{ fontSize: 14, fontWeight: 900, fontFamily: "'JetBrains Mono',monospace" }}>{`N° ${res.billet}`}</div>
                </div>
              )}
            </div>
            {res.premier && (
              <div style={{ background: '#fff1e6', borderRadius: 18, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
                <i className="ph-fill ph-clock-counter-clockwise" style={{ fontSize: 20, color: '#f47a1f' }} />
                <div>
                  <div style={{ fontSize: 11, color: '#a84b08', fontWeight: 700 }}>Premier scan</div>
                  <div style={{ fontSize: 14, fontWeight: 900, color: '#a84b08' }}>
                    {[`à ${res.premier.heure}`, res.premier.par ? `par ${res.premier.par}` : null, res.premier.poste].filter(Boolean).join(' · ')}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {res.isInvalid && (
          <div style={{ marginTop: 24, background: 'rgba(255,255,255,.16)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,.3)', borderRadius: 28, padding: 18 }}>
            <div style={{ fontSize: 13, color: '#fff', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}><i className="ph-bold ph-qr-code" />Contenu lu</div>
            <div style={{ marginTop: 6, fontFamily: "'JetBrains Mono',monospace", fontSize: 14, color: '#fff', wordBreak: 'break-all' }}>{res.lu.slice(0, 80)}</div>
            <div style={{ marginTop: 12, fontSize: 15, lineHeight: 1.45, color: '#fff', fontWeight: 700 }}>Vérifie que c'est bien un badge GÉNIE UPB, sinon oriente la personne vers l'accueil.</div>
          </div>
        )}

        {res.redirection && (
          <div style={{ marginTop: 16, background: 'rgba(255,255,255,.16)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,.3)', borderRadius: 28, padding: 18, color: '#fff', fontSize: 16, fontWeight: 700 }}>
            <p style={{ margin: 0 }}>{res.redirection.message}</p>
            {res.redirection.benevoles?.length > 0 && (
              <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
                {res.redirection.benevoles.map((b, i) => <li key={i}>{`${b.prenom ?? ''} ${b.nom ?? ''}`.trim()}</li>)}
              </ul>
            )}
          </div>
        )}

        <div style={{ flex: 1, minHeight: 12 }} />
        {res.remplacement && (
          <button
            type="button" onClick={model.remettreRemplacant}
            style={{ height: 54, marginBottom: 10, borderRadius: 999, border: '1px solid rgba(255,255,255,.4)', background: 'rgba(255,255,255,.18)', color: '#fff', fontSize: 16, fontWeight: 900, fontFamily: 'inherit', cursor: 'pointer' }}
          >
            <i className="ph-bold ph-swap" /> Remettre un remplaçant
          </button>
        )}
        <button
          type="button" onClick={model.retourScan}
          style={{ height: 62, borderRadius: 999, border: 'none', background: '#fff', color: '#0b1433', fontSize: 17, fontWeight: 900, fontFamily: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 8px 0 26px', boxShadow: '0 12px 24px rgba(0,0,0,.15)' }}
        >
          Scanner suivant
          <span style={{ width: 48, height: 48, borderRadius: 24, background: res.color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}><i className="ph-bold ph-scan" /></span>
        </button>
      </div>
    </>
  );
}
