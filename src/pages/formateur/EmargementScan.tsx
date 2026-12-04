import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';

/**
 * Présence par scan QR (F1b).
 * Aucune route d'émargement n'existe encore : rien n'est enregistré depuis cet écran.
 */
export default function EmargementScan() {
  const navigate = useNavigate();
  const [badgeInput, setBadgeInput] = useState<string>('');

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!badgeInput.trim()) return;
    toast.error("L'émargement n'est pas encore disponible : rien n'a été enregistré.");
  };

  const toggleTorch = () => {
    toast("La caméra n'est pas encore disponible.");
  };

  return (
    <div
      data-screen-label="F1b Presence par scan"
      style={{
        position: 'relative',
        width: '100%',
        minHeight: '100vh',
        background: '#0A1430',
        boxSizing: 'border-box',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
      }}
      className="md:py-8"
    >
      <div
        className="w-full max-w-[440px] md:rounded-[32px] overflow-hidden flex flex-col md:shadow-[0_20px_60px_rgba(0,0,0,.6)] bg-[#0A1430]"
        style={{
          minHeight: '100vh',
        }}
      >
        {/* ==================================================================
            1. ZONE DE CAMÉRA / VISEUR (Exact Prototype F1b)
            ================================================================== */}
        <div
          style={{
            position: 'relative',
            height: '380px',
            background: 'radial-gradient(circle at 50% 45%, #2B3550, #0A1018)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {/* Barre supérieure : Bouton ×, Titre séance, Torche ⚡ */}
          <div
            style={{
              position: 'absolute',
              top: '16px',
              left: '16px',
              right: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              color: '#fff',
              zIndex: 10,
            }}
          >
            <button
              type="button"
              onClick={() => navigate('/formateur/seances')}
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '50%',
                background: 'rgba(255,255,255,.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                font: "700 18px 'Nunito', sans-serif",
                color: '#fff',
                border: 'none',
                cursor: 'pointer',
              }}
              title="Fermer le scanner"
            >
              ×
            </button>

            <span
              style={{
                font: "700 14px 'Nunito', sans-serif",
                letterSpacing: '.01em',
              }}
            >
              Émargement
            </span>

            <button
              type="button"
              onClick={toggleTorch}
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '50%',
                background: 'rgba(255,255,255,.15)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                font: "700 16px 'Nunito', sans-serif",
                border: 'none',
                cursor: 'pointer',
                transition: 'background .2s, color .2s',
              }}
              title="Activer la torche"
            >
              ⚡
            </button>
          </div>

          {/* Cadre de visée 220x220 avec bordure jaune #E8B33D et découpe d'ombre */}
          <div
            style={{
              width: '220px',
              height: '220px',
              borderRadius: '28px',
              border: '4px solid #E8B33D',
              boxShadow: '0 0 0 999px rgba(0,0,0,.35)',
              position: 'relative',
            }}
          >
            {/* Ligne laser balayage animée */}
            <div
              className="absolute inset-x-2 h-0.5 bg-[#E8B33D] opacity-80 animate-pulse"
              style={{ top: '50%' }}
            />
          </div>

          {/* Consigne sous le cadre */}
          <span
            style={{
              position: 'absolute',
              bottom: '18px',
              color: '#fff',
              font: "600 15px 'Nunito', sans-serif",
              textAlign: 'center',
              padding: '0 20px',
            }}
          >
            Le scan par caméra n'est pas encore disponible
          </span>
        </div>

        {/* ==================================================================
            2. FEUILLE BLANCHE INFÉRIEURE (#F6F8FC avec rounded 28px)
            ================================================================== */}
        <div
          style={{
            flex: 1,
            background: '#F6F8FC',
            borderRadius: '28px 28px 0 0',
            marginTop: '-24px',
            position: 'relative',
            padding: '18px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          {/* Bannière d'état */}
          <div
            style={{
              display: 'flex',
              gap: '12px',
              alignItems: 'center',
              padding: '12px 14px',
              borderRadius: '16px',
              background: '#E9ECF5',
              color: '#0A1430',
            }}
          >
            <span
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: '#2F6BF0',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                font: "800 16px 'Nunito', sans-serif",
                flex: 'none',
              }}
            >
              i
            </span>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span
                style={{
                  font: "800 16px 'Nunito', sans-serif",
                }}
              >
                Pas encore disponible
              </span>
              <span
                style={{
                  font: "500 13px 'Nunito', sans-serif",
                }}
              >
                L'émargement n'enregistre aucune présence pour le moment.
              </span>
            </div>
          </div>

          {/* Champ de saisie manuelle fallback */}
          <form onSubmit={handleManualSubmit} style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              value={badgeInput}
              onChange={(e) => setBadgeInput(e.target.value)}
              placeholder="N° de badge (si le scan échoue)"
              style={{
                flex: 1,
                minHeight: '48px',
                borderRadius: '14px',
                border: '1.5px solid #D6D2C8',
                background: '#fff',
                padding: '0 14px',
                font: "500 15px 'Nunito', sans-serif",
                color: '#0E1E4A',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            <button
              type="submit"
              style={{
                minHeight: '48px',
                padding: '0 16px',
                borderRadius: '999px',
                background: '#0E1E4A',
                color: '#fff',
                font: "700 15px 'Nunito', sans-serif",
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              OK
            </button>
          </form>

          {/* Ligne compteur des présents */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              marginTop: '4px',
            }}
          >
            <span
              style={{
                font: "800 18px 'Nunito', sans-serif",
                color: '#0E1E4A',
              }}
            >
              Présents
            </span>
            <span
              style={{
                font: "800 18px 'Nunito', sans-serif",
                color: '#17744B',
              }}
            >
              – / –
            </span>
          </div>

          {/* Liste des participants émargés */}
          <span style={{ font: "500 14px 'Nunito', sans-serif", color: '#6A7189' }}>
            La liste des présences n'est pas encore disponible.
          </span>

          {/* Espaceur bas pour la navigation */}
          <div aria-hidden="true" style={{ flex: 'none', height: '80px' }} />
        </div>
      </div>
    </div>
  );
}
