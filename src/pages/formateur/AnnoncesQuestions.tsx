import React, { useState } from 'react';
import { toast } from 'react-hot-toast';

/**
 * Annonces et questions des équipes (F3).
 * Aucune route d'annonces ou de questions n'existe encore : rien n'est publié depuis cet écran.
 */
export default function AnnoncesQuestions() {
  const [announcementText, setAnnouncementText] = useState<string>('');

  const handlePublishAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcementText.trim()) return;
    toast.error("La publication des annonces n'est pas encore disponible : rien n'a été envoyé.");
  };

  return (
    <div
      data-screen-label="F3 Annonces et questions"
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
      <div className="w-full max-w-[560px] md:max-w-[880px] lg:max-w-[1020px] mx-auto flex flex-col gap-3.5 md:gap-5">
        {/* ==================================================================
            1. TITRE OFFICIEL F3 : "Annonces"
            ================================================================== */}
        <h1
          style={{
            margin: 0,
            font: "800 36px/1 'Nunito', sans-serif",
            color: '#0E1E4A',
            letterSpacing: '-.02em',
          }}
        >
          Annonces
        </h1>

        {/* ==================================================================
            2. CARTE PUBLIER L'ANNONCE (Exact Prototype F3)
            ================================================================== */}
        <form
          onSubmit={handlePublishAnnouncement}
          style={{
            background: '#fff',
            borderRadius: '20px',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            boxShadow: '0 4px 16px rgba(14,30,74,.04)',
          }}
          className="md:p-6"
        >
          <textarea
            rows={3}
            value={announcementText}
            onChange={(e) => setAnnouncementText(e.target.value)}
            style={{
              minHeight: '90px',
              padding: '12px',
              borderRadius: '12px',
              background: '#F6F8FC',
              font: "400 15px/1.5 'Nunito', sans-serif",
              color: '#3D4459',
              border: 'none',
              resize: 'none',
              outline: 'none',
              width: '100%',
              boxSizing: 'border-box',
            }}
            placeholder="Écrivez votre consigne ou annonce ici..."
          />

          <button
            type="submit"
            style={{
              alignSelf: 'flex-end',
              minHeight: '46px',
              padding: '0 20px',
              borderRadius: '999px',
              background: '#0E1E4A',
              color: '#fff',
              font: "700 15px 'Nunito', sans-serif",
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: 'none',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(14,30,74,.18)',
              transition: 'opacity .15s',
            }}
            className="hover:opacity-90 active:scale-[0.99]"
          >
            Publier l'annonce
          </button>
        </form>

        {/* ==================================================================
            3. TITRE DE SECTION : "Questions des équipes"
            ================================================================== */}
        <h2
          style={{
            margin: '6px 0 0 0',
            font: "800 24px 'Nunito', sans-serif",
            color: '#0E1E4A',
            letterSpacing: '-.01em',
          }}
        >
          Questions des équipes
        </h2>

        {/* ==================================================================
            4. LISTE DES QUESTIONS : état d'attente
            ================================================================== */}
        <div
          style={{
            background: '#fff',
            borderRadius: '20px',
            padding: '14px 16px',
            boxShadow: '0 4px 16px rgba(14,30,74,.04)',
            font: "500 14px 'Nunito', sans-serif",
            color: '#6A7189',
          }}
          className="md:p-6"
        >
          Les questions des équipes ne sont pas encore disponibles.
        </div>

        {/* Espaceur bas pour la barre de navigation capsule */}
        <div aria-hidden="true" style={{ flex: 'none', height: '100px' }} />
      </div>
    </div>
  );
}
