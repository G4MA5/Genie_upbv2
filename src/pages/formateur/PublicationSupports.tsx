import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';

/**
 * Supports de cours du formateur (F2 et F2a).
 * Aucune route de supports n'existe encore : rien n'est publié depuis cet écran.
 */
export default function PublicationSupports() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Mode d'affichage : 'liste' (F2) ou 'publier' (F2a)
  const initialMode = searchParams.get('action') === 'publier' ? 'publier' : 'liste';
  const [mode, setMode] = useState<'liste' | 'publier'>(initialMode);

  // Synchronisation avec les query params (ex: via le drawer F2a)
  useEffect(() => {
    if (searchParams.get('action') === 'publier') {
      setMode('publier');
    }
  }, [searchParams]);

  const switchMode = (newMode: 'liste' | 'publier') => {
    setMode(newMode);
    if (newMode === 'publier') {
      setSearchParams({ action: 'publier' });
    } else {
      setSearchParams({});
    }
  };

  // Formulaire F2a
  const [titleInput, setTitleInput] = useState<string>('');
  const [mediaType, setMediaType] = useState<'fichier' | 'lien'>('fichier');

  const handlePublishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    toast.error("La publication des supports n'est pas encore disponible : rien n'a été envoyé.");
  };

  return (
    <div
      data-screen-label={mode === 'publier' ? 'F2a Publier un support' : 'F2 Supports'}
      style={{
        position: 'relative',
        width: '100%',
        minHeight: '100vh',
        background: '#F6F8FC',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
      }}
      className="p-4 sm:p-6 md:py-8 md:px-8"
    >
      <div className="w-full max-w-[560px] md:max-w-[880px] lg:max-w-[1020px] mx-auto flex flex-col gap-4">
        {/* ==================================================================
            VUE 1 : F2 SUPPORTS (LISTE DES SUPPORTS)
            ================================================================== */}
        {mode === 'liste' && (
          <div className="flex flex-col gap-3.5 md:gap-4">
            {/* Ligne haute : Titre Supports + Bouton + Publier */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <h1
                style={{
                  margin: 0,
                  font: "800 36px/1 'Nunito', sans-serif",
                  color: '#0E1E4A',
                  letterSpacing: '-.02em',
                }}
              >
                Supports
              </h1>

              <button
                type="button"
                onClick={() => switchMode('publier')}
                style={{
                  minHeight: '46px',
                  padding: '0 18px',
                  borderRadius: '999px',
                  background: '#E8742A',
                  color: '#0A1430',
                  font: "700 15px 'Nunito', sans-serif",
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: 'none',
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(232,116,42,.25)',
                  transition: 'transform .15s, opacity .15s',
                }}
                className="hover:scale-[1.02] active:scale-[0.98]"
              >
                + Publier
              </button>
            </div>

            {/* Liste des supports : état d'attente */}
            <div className="flex flex-col gap-3 md:gap-4 mt-1">
              <div
                style={{
                  background: '#fff',
                  borderRadius: '18px',
                  boxShadow: '0 4px 16px rgba(14,30,74,.04)',
                  font: "500 14px 'Nunito', sans-serif",
                  color: '#6A7189',
                }}
                className="p-3.5 sm:p-4 md:p-6"
              >
                Les supports de cours ne sont pas encore disponibles.
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================
            VUE 2 : F2a PUBLIER UN SUPPORT (FORMULAIRE D'AJOUT)
            ================================================================== */}
        {mode === 'publier' && (
          <form onSubmit={handlePublishSubmit} className="flex flex-col gap-3.5 md:gap-4">
            {/* Bouton retour rond exact × */}
            <div>
              <button
                type="button"
                onClick={() => switchMode('liste')}
                style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '50%',
                  background: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  font: "700 20px 'Nunito', sans-serif",
                  color: '#0E1E4A',
                  border: 'none',
                  boxShadow: '0 4px 12px rgba(14,30,74,.05)',
                  cursor: 'pointer',
                }}
                className="hover:bg-slate-50 transition-colors"
                title="Fermer"
              >
                ×
              </button>
            </div>

            {/* Titre H1 Publier un support */}
            <h1
              style={{
                margin: '2px 0 6px 0',
                font: "800 34px/1 'Nunito', sans-serif",
                color: '#0E1E4A',
                letterSpacing: '-.02em',
              }}
            >
              Publier un support
            </h1>

            {/* Champ Titre */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ font: "600 15px 'Nunito', sans-serif", color: '#0E1E4A' }}>
                Titre
              </span>
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Titre du support"
                style={{
                  minHeight: '50px',
                  borderRadius: '14px',
                  border: '2px solid #0E1E4A',
                  background: '#fff',
                  padding: '0 14px',
                  font: "500 16px 'Nunito', sans-serif",
                  color: '#0E1E4A',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </label>

            {/* Champ Séance */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ font: "600 15px 'Nunito', sans-serif", color: '#0E1E4A' }}>
                Séance
              </span>
              <div
                style={{
                  minHeight: '50px',
                  borderRadius: '14px',
                  border: '1.5px solid #D6D2C8',
                  background: '#fff',
                  padding: '0 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  font: "500 16px 'Nunito', sans-serif",
                  color: '#0E1E4A',
                }}
              >
                <span>Pas encore disponible</span>
                <span style={{ color: '#6A7189' }}>▾</span>
              </div>
            </label>

            {/* Champ Catégorie */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ font: "600 15px 'Nunito', sans-serif", color: '#0E1E4A' }}>
                Catégorie
              </span>
              <div
                style={{
                  minHeight: '50px',
                  borderRadius: '14px',
                  border: '1.5px solid #D6D2C8',
                  background: '#fff',
                  padding: '0 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  font: "500 16px 'Nunito', sans-serif",
                  color: '#0E1E4A',
                }}
              >
                <span>Pas encore disponible</span>
                <span style={{ color: '#6A7189' }}>▾</span>
              </div>
            </label>

            {/* Sélecteur Fichier / Lien */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '6px',
                marginTop: '2px',
              }}
            >
              <button
                type="button"
                onClick={() => setMediaType('fichier')}
                style={{
                  minHeight: '46px',
                  borderRadius: '12px',
                  background: mediaType === 'fichier' ? '#0E1E4A' : 'transparent',
                  color: mediaType === 'fichier' ? '#fff' : '#0E1E4A',
                  border: mediaType === 'fichier' ? 'none' : '1.5px solid #D6D2C8',
                  font: "700 15px 'Nunito', sans-serif",
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'background .15s, color .15s',
                }}
              >
                Fichier
              </button>

              <button
                type="button"
                onClick={() => setMediaType('lien')}
                style={{
                  minHeight: '46px',
                  borderRadius: '12px',
                  background: mediaType === 'lien' ? '#0E1E4A' : 'transparent',
                  color: mediaType === 'lien' ? '#fff' : '#0E1E4A',
                  border: mediaType === 'lien' ? 'none' : '1.5px solid #D6D2C8',
                  font: "600 15px 'Nunito', sans-serif",
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'background .15s, color .15s',
                }}
              >
                Lien
              </button>
            </div>

            {/* Fiche du fichier */}
            <div
              style={{
                background: '#fff',
                borderRadius: '16px',
                padding: '14px',
                display: 'flex',
                gap: '12px',
                alignItems: 'center',
                boxShadow: '0 4px 16px rgba(14,30,74,.04)',
                marginTop: '2px',
              }}
            >
              {/* Icône PDF rose/rouge exacte */}
              <div
                style={{
                  flex: 'none',
                  width: '40px',
                  height: '48px',
                  borderRadius: '8px',
                  background: '#FBE6E3',
                  color: '#B4281F',
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'center',
                  paddingBottom: '7px',
                  font: "800 11px 'JetBrains Mono', monospace",
                }}
              >
                PDF
              </div>

              {/* Nom du fichier et barre de progression */}
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  minWidth: 0,
                }}
              >
                <span
                  style={{
                    font: "700 15px 'Nunito', sans-serif",
                    color: '#0E1E4A',
                  }}
                >
                  L'envoi de fichiers n'est pas encore disponible
                </span>

                <div
                  style={{
                    height: '6px',
                    borderRadius: '3px',
                    background: '#EEECE6',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: '0%',
                      borderRadius: '3px',
                      background: '#17744B',
                    }}
                  />
                </div>
              </div>

              {/* Pourcentage */}
              <span
                style={{
                  font: "600 13px 'Nunito', sans-serif",
                  color: '#6A7189',
                }}
              >
                –
              </span>
            </div>

            {/* Bouton pilule Publier */}
            <button
              type="submit"
              style={{
                minHeight: '54px',
                borderRadius: '999px',
                background: '#0E1E4A',
                color: '#fff',
                font: "800 17px 'Nunito', sans-serif",
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: 'none',
                cursor: 'pointer',
                marginTop: '6px',
                boxShadow: '0 10px 24px rgba(14,30,74,.18)',
                transition: 'opacity .15s',
              }}
              className="hover:opacity-95 active:scale-[0.99]"
            >
              Publier
            </button>
          </form>
        )}

        {/* Espaceur bas pour dégager la barre de navigation capsule */}
        <div aria-hidden="true" style={{ flex: 'none', height: '100px' }} />
      </div>
    </div>
  );
}
