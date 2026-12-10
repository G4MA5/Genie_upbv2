import React from 'react';
import CameraFeed from '../CameraFeed';
import { Modele } from '../useBenevole';

const VERRE_SOMBRE: React.CSSProperties = { background: 'rgba(255,255,255,.14)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,.22)' };
const COIN = (c: React.CSSProperties): React.CSSProperties => ({ position: 'absolute', width: 52, height: 52, ...c });

const TEXTES: Record<number, string> = {
  1: 'Scanne le badge du chef d’équipe',
  2: 'Scanne le QR du matériel',
  3: 'Quel est l’état du matériel rendu ?',
};

/** Poste « Matériel » : remise ou retour, badge du chef d'équipe puis QR du type de matériel. */
export default function MaterielContent({ model }: { model: Modele }) {
  const s = model.scanner;
  const m = model.materiel;
  const etapeCamera = m.etape < 3 && !m.envoi;

  const etapes = [
    { n: 1, label: 'Badge' },
    { n: 2, label: 'Matériel' },
  ];

  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(135deg,#0d1a3d 0 14px,#11214b 14px 28px)' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 220, background: 'linear-gradient(180deg,rgba(11,20,51,.85),rgba(11,20,51,0))' }} />
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 260, background: 'linear-gradient(0deg,rgba(11,20,51,.9),rgba(11,20,51,0))' }} />
        {etapeCamera ? (
          <div style={{ position: 'absolute', left: '50%', top: '50%', marginTop: 10, width: 236, height: 236, transform: 'translate(-50%,-50%)' }}>
            <CameraFeed key={`${m.sens}-${m.etape}`} onScan={m.onCode} />
            <div style={{ position: 'absolute', inset: 0, borderRadius: 36, boxShadow: '0 0 0 999px rgba(11,20,51,.35)', pointerEvents: 'none' }} />
            <div style={COIN({ left: 0, top: 0, borderLeft: '6px solid #fff', borderTop: '6px solid #fff', borderTopLeftRadius: 30 })} />
            <div style={COIN({ right: 0, top: 0, borderRight: '6px solid #fff', borderTop: '6px solid #fff', borderTopRightRadius: 30 })} />
            <div style={COIN({ left: 0, bottom: 0, borderLeft: '6px solid #fff', borderBottom: '6px solid #fff', borderBottomLeftRadius: 30 })} />
            <div style={COIN({ right: 0, bottom: 0, borderRight: '6px solid #fff', borderBottom: '6px solid #fff', borderBottomRightRadius: 30 })} />
            <div style={{ position: 'absolute', left: 14, right: 14, height: 4, borderRadius: 2, background: '#f47a1f', boxShadow: '0 0 20px 4px rgba(244,122,31,.75)', animation: 'bnv-scanline 2.6s ease-in-out infinite' }} />
          </div>
        ) : (
          <div style={{ position: 'absolute', left: 24, right: 24, top: '50%', transform: 'translateY(-50%)', textAlign: 'center', color: '#fff' }}>
            <div style={{ width: 96, height: 96, margin: '0 auto', borderRadius: 48, background: 'rgba(255,255,255,.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 48 }}>
              <i className="ph-fill ph-package" />
            </div>
            <h2 style={{ margin: '18px 0 0', fontSize: 24, fontWeight: 900 }}>{m.envoi ? 'Envoi...' : TEXTES[3]}</h2>
          </div>
        )}
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '4px 16px 0', minHeight: 0, position: 'relative', pointerEvents: 'none' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, pointerEvents: 'auto' }}>
          <div style={{ ...VERRE_SOMBRE, display: 'flex', alignItems: 'center', gap: 10, borderRadius: 999, padding: '6px 14px 6px 6px', minWidth: 0 }}>
            <div style={{ width: 38, height: 38, borderRadius: 19, background: '#f47a1f', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}><i className={s.icone} /></div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, color: '#c5d6f6', fontWeight: 700, lineHeight: 1.1 }}>{s.ligne1}</div>
              <div style={{ fontSize: 15, fontWeight: 900, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.ligne2}</div>
            </div>
          </div>
          <div style={{ ...VERRE_SOMBRE, borderRadius: 999, padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 6, color: '#fff', fontWeight: 900, fontSize: 16 }}>
            <i className="ph-fill ph-check-circle" style={{ color: '#5fe39a', fontSize: 18 }} />{model.nbValides ?? '—'}
          </div>
        </div>

        <div style={{ ...VERRE_SOMBRE, marginTop: 12, display: 'flex', gap: 6, borderRadius: 999, padding: 4, pointerEvents: 'auto' }}>
          {(['remise', 'retour'] as const).map((v) => (
            <button
              key={v} type="button" onClick={() => m.setSens(v)}
              style={{ flex: 1, height: 40, borderRadius: 999, border: 'none', background: m.sens === v ? '#fff' : 'transparent', color: m.sens === v ? '#0b1433' : '#fff', fontSize: 14, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <i className={v === 'remise' ? 'ph-bold ph-arrow-line-down' : 'ph-bold ph-arrow-u-up-left'} />{v === 'remise' ? 'Remise' : 'Retour'}
            </button>
          ))}
        </div>

        <div style={{ flex: 1 }} />

        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 12 }}>
          {etapes.map((e) => {
            const fait = m.etape > e.n;
            return (
              <span key={e.n} style={{ ...VERRE_SOMBRE, borderRadius: 999, padding: '6px 12px', color: '#fff', fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, background: fait ? 'rgba(31,163,90,.55)' : VERRE_SOMBRE.background }}>
                <i className={fait ? 'ph-bold ph-check' : 'ph-bold ph-circle'} />{e.label}
              </span>
            );
          })}
        </div>
        <div style={{ textAlign: 'center', color: '#fff', fontSize: 15, fontWeight: 800, marginBottom: 14 }}>{TEXTES[m.etape]}</div>

        {m.etape === 3 && m.sens === 'retour' && !m.envoi && (
          <div style={{ display: 'flex', gap: 10, marginBottom: 12, pointerEvents: 'auto' }}>
            <button type="button" onClick={() => m.validerRetour('bon')} style={{ flex: 1, height: 56, borderRadius: 999, border: 'none', background: '#1fa35a', color: '#fff', fontSize: 16, fontWeight: 900, fontFamily: 'inherit', cursor: 'pointer' }}>
              <i className="ph-bold ph-check" /> Bon état
            </button>
            <button type="button" onClick={() => m.validerRetour('defectueux')} style={{ flex: 1, height: 56, borderRadius: 999, border: 'none', background: '#e2264d', color: '#fff', fontSize: 16, fontWeight: 900, fontFamily: 'inherit', cursor: 'pointer' }}>
              <i className="ph-bold ph-warning" /> Défectueux
            </button>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginBottom: 8, pointerEvents: 'auto' }}>
          {etapeCamera && (
            <button
              type="button"
              onClick={() => { const v = window.prompt(m.etape === 1 ? 'Code du badge' : 'Code du matériel'); if (v?.trim()) m.onCode(v.trim()); }}
              style={{ ...VERRE_SOMBRE, height: 48, padding: '0 18px', borderRadius: 999, color: '#fff', fontSize: 14, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
            >
              <i className="ph-bold ph-keyboard" style={{ fontSize: 18 }} />Saisir le code
            </button>
          )}
          {m.etape > 1 && !m.envoi && (
            <button type="button" onClick={m.recommencer} style={{ ...VERRE_SOMBRE, height: 48, padding: '0 18px', borderRadius: 999, color: '#fff', fontSize: 14, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
              <i className="ph-bold ph-arrow-counter-clockwise" style={{ fontSize: 18 }} />Recommencer
            </button>
          )}
        </div>
      </div>
    </>
  );
}
