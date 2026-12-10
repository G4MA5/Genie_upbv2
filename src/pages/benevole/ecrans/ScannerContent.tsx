import React, { useRef } from 'react';
import CameraFeed, { CameraHandle } from '../CameraFeed';
import { Modele } from '../useBenevole';

const VERRE_SOMBRE: React.CSSProperties = { background: 'rgba(255,255,255,.14)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,.22)' };
const COIN = (c: React.CSSProperties): React.CSSProperties => ({ position: 'absolute', width: 52, height: 52, ...c });

export default function ScannerContent({ model }: { model: Modele }) {
  const camera = useRef<CameraHandle>(null);
  const s = model.scanner;
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(135deg,#0d1a3d 0 14px,#11214b 14px 28px)' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 220, background: 'linear-gradient(180deg,rgba(11,20,51,.85),rgba(11,20,51,0))' }} />
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 260, background: 'linear-gradient(0deg,rgba(11,20,51,.9),rgba(11,20,51,0))' }} />
        {s.actif ? (
          <div style={{ position: 'absolute', left: '50%', top: '50%', marginTop: -20, width: 236, height: 236, transform: 'translate(-50%,-50%)' }}>
            <CameraFeed ref={camera} onScan={model.onScan} />
            <div style={{ position: 'absolute', inset: 0, borderRadius: 36, boxShadow: '0 0 0 999px rgba(11,20,51,.35)', pointerEvents: 'none' }} />
            <div style={COIN({ left: 0, top: 0, borderLeft: '6px solid #fff', borderTop: '6px solid #fff', borderTopLeftRadius: 30 })} />
            <div style={COIN({ right: 0, top: 0, borderRight: '6px solid #fff', borderTop: '6px solid #fff', borderTopRightRadius: 30 })} />
            <div style={COIN({ left: 0, bottom: 0, borderLeft: '6px solid #fff', borderBottom: '6px solid #fff', borderBottomLeftRadius: 30 })} />
            <div style={COIN({ right: 0, bottom: 0, borderRight: '6px solid #fff', borderBottom: '6px solid #fff', borderBottomRightRadius: 30 })} />
            <div style={{ position: 'absolute', left: 14, right: 14, height: 4, borderRadius: 2, background: '#f47a1f', boxShadow: '0 0 20px 4px rgba(244,122,31,.75)', animation: 'bnv-scanline 2.6s ease-in-out infinite' }} />
          </div>
        ) : (
          <div style={{ position: 'absolute', left: 24, right: 24, top: '50%', transform: 'translateY(-60%)', textAlign: 'center', color: '#fff' }}>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 900 }}>Pas de poste en ce moment</h2>
            <p role={s.erreur ? 'alert' : undefined} style={{ margin: '10px 0 0', fontSize: 15, fontWeight: 700, lineHeight: 1.45, color: s.erreur ? '#ffb3c1' : '#c5d6f6' }}>{s.message}</p>
            <button type="button" onClick={model.actualiser} style={{ ...VERRE_SOMBRE, marginTop: 20, height: 48, padding: '0 20px', borderRadius: 999, color: '#fff', fontSize: 15, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' }}>
              <i className="ph-bold ph-arrow-clockwise" /> Actualiser
            </button>
          </div>
        )}
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '4px 16px 0', minHeight: 0, position: 'relative', pointerEvents: 'none' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, pointerEvents: 'auto' }}>
          {s.ligne2 ? (
            <div style={{ ...VERRE_SOMBRE, display: 'flex', alignItems: 'center', gap: 10, borderRadius: 999, padding: '6px 14px 6px 6px', minWidth: 0 }}>
              <div style={{ width: 38, height: 38, borderRadius: 19, background: '#f47a1f', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}><i className={s.icone} /></div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, color: '#c5d6f6', fontWeight: 700, lineHeight: 1.1 }}>{s.ligne1}</div>
                <div style={{ fontSize: 15, fontWeight: 900, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.ligne2}</div>
              </div>
            </div>
          ) : <span />}
          <div style={{ ...VERRE_SOMBRE, borderRadius: 999, padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 6, color: '#fff', fontWeight: 900, fontSize: 16 }}>
            <i className="ph-fill ph-check-circle" style={{ color: '#5fe39a', fontSize: 18 }} />{model.nbValides ?? '—'}
          </div>
        </div>
        <div style={{ flex: 1 }} />
        {s.actif && (
          <>
            <div style={{ textAlign: 'center', color: '#fff', fontSize: 15, fontWeight: 800, marginBottom: 14 }}>Place le QR code dans le cadre</div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginBottom: 8, pointerEvents: 'auto' }}>
              <button
                type="button"
                onClick={() => { const v = window.prompt('Code du billet'); if (v?.trim()) model.onScan(v.trim()); }}
                style={{ ...VERRE_SOMBRE, height: 48, padding: '0 18px', borderRadius: 999, color: '#fff', fontSize: 14, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
              >
                <i className="ph-bold ph-keyboard" style={{ fontSize: 18 }} />Saisir le code
              </button>
              <button type="button" aria-label="Lampe torche" onClick={() => camera.current?.toggleTorch()} style={{ ...VERRE_SOMBRE, width: 48, height: 48, borderRadius: 24, color: '#fff', fontSize: 20, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <i className="ph-bold ph-flashlight" />
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
