import React from 'react';
import mascotte from '../../../assets/images/mascotte-benevole.png';

export { mascotte };

export const VERRE: React.CSSProperties = {
  background: 'rgba(255,255,255,.78)',
  backdropFilter: 'blur(20px)',
  border: '1px solid rgba(255,255,255,.95)',
};

export const TRAME: React.CSSProperties = {
  borderRadius: '50%',
  backgroundImage: 'radial-gradient(rgba(31,95,214,.26) 1.3px,transparent 1.6px)',
  backgroundSize: '13px 13px',
  WebkitMaskImage: 'radial-gradient(circle,#000 30%,transparent 68%)',
  maskImage: 'radial-gradient(circle,#000 30%,transparent 68%)',
};

export const BTN_RONDE: React.CSSProperties = {
  borderRadius: 999,
  width: 46,
  height: 46,
  border: '1px solid rgba(255,255,255,.95)',
  background: 'rgba(255,255,255,.7)',
  backdropFilter: 'blur(14px)',
  fontSize: 20,
  cursor: 'pointer',
  color: '#0b1433',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

/** Grand bouton sombre avec le rond orange à droite. */
export function BoutonPrincipal({
  children,
  onClick,
  icone = 'ph-bold ph-arrow-right',
  disabled,
  bg = '#0b1433',
  fg = '#fff',
  ombre = '0 12px 24px rgba(11,20,51,.25)',
}: {
  children: React.ReactNode;
  onClick: () => void;
  icone?: string;
  disabled?: boolean;
  bg?: string;
  fg?: string;
  ombre?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        height: 62, borderRadius: 999, border: 'none', background: bg, color: fg, fontSize: 17, fontWeight: 800,
        fontFamily: 'inherit', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1, display: 'flex',
        alignItems: 'center', justifyContent: 'space-between', padding: '0 8px 0 26px', boxShadow: ombre, width: '100%',
      }}
    >
      {children}
      <span style={{ width: 48, height: 48, borderRadius: 24, background: '#f47a1f', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>
        <i className={icone} />
      </span>
    </button>
  );
}

export function Erreur({ texte }: { texte: string | null }) {
  if (!texte) return null;
  return (
    <p role="alert" style={{ margin: '12px 0 0', textAlign: 'center', fontSize: 14, fontWeight: 700, color: '#c41a3d' }}>
      {texte}
    </p>
  );
}
