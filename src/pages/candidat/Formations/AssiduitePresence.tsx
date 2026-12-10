import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, ArrowLeft, Info } from 'lucide-react';
import { api, ApiError } from '../../../lib/api';
import type { AssiduiteApi } from '../../../types/espace';

/**
 * ============================================================================
 * P5d : ASSIDUITÉ ET PRÉSENCE (ESPACE PARTICIPANT)
 * ============================================================================
 * Affichage des présences réelles de l'étudiant :
 * - Cadrans d'assiduité (0% / en attente avant le début des ateliers)
 * - Notice d'explication du pointage
 * - Historique des émargements (état vide avant le démarrage des formations)
 */

const dateFr = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

export default function AssiduitePresence() {
  const navigate = useNavigate();
  const [donnees, setDonnees] = useState<AssiduiteApi | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [choix, setChoix] = useState(0);

  useEffect(() => {
    let actif = true;
    api
      .assiduite()
      .then((d) => actif && setDonnees(d))
      .catch((e) => actif && setErreur(e instanceof ApiError ? e.message : "Impossible de charger tes présences."));
    return () => {
      actif = false;
    };
  }, []);

  const equipe = donnees?.equipes[Math.min(choix, Math.max((donnees?.equipes.length ?? 1) - 1, 0))] ?? null;
  const seances = equipe ? [...equipe.moi.seances].reverse() : [];
  const totalSessions = equipe?.nombre_seances ?? 0;
  const presentCount = equipe?.moi.presents ?? 0;
  const assiduiteMoi = equipe?.moi.taux ?? null;
  const assiduiteEquipe = equipe?.equipe.taux ?? null;
  const chargement = donnees === null && erreur === null;

  return (
    <div className="flex-1 w-full min-h-screen bg-[#F6F8FC] flex flex-col font-['Nunito',sans-serif] animate-fadeIn">
      {/* Conteneur 100% pleine largeur fluide sans contrainte étroite */}
      <div className="w-full flex-1 px-4 sm:px-6 md:px-8 lg:px-10 xl:px-14 pt-20 md:pt-8 pb-28 md:pb-16 flex flex-col gap-6">
        
        {/* En-tête : Bouton retour en rond */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate('/espace/formations')}
            className="w-[46px] h-[46px] rounded-full bg-white shadow-[0_4px_12px_rgba(10,20,48,0.06)] border border-[#EEF1F7] flex items-center justify-center text-[#0A1430] cursor-pointer hover:scale-105 active:scale-95 transition-transform"
            aria-label="Retour"
          >
            <ArrowLeft size={20} strokeWidth={2.5} />
          </button>

          <h1 className="m-0 font-black text-[32px] md:text-[36px] leading-[1.05] text-[#0A1430] tracking-[-0.02em]">
            Mon assiduité
          </h1>
        </div>

        {donnees && donnees.equipes.length > 1 && (
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Choisir une équipe">
            {donnees.equipes.map((e, i) => (
              <button
                key={e.id}
                type="button"
                role="tab"
                aria-selected={i === choix}
                onClick={() => setChoix(i)}
                className={`px-4 py-2 rounded-full text-[13px] font-extrabold ${i === choix ? 'bg-[#0A1430] text-white' : 'bg-white border border-[#DFE3EB] text-[#52617E]'}`}
              >
                {e.nom}{e.categorie ? ` · ${e.categorie}` : ''}
              </button>
            ))}
          </div>
        )}

        {/* Grille 2 colonnes équilibrée sur grand écran */}
        <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          
          {/* Colonne 1 : Deux cadrans donut conic + Notice */}
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
              {/* Cadran 1 : Moi */}
              <div className="bg-white rounded-[24px] p-6 flex flex-col items-center gap-3 shadow-[0_6px_20px_rgba(10,20,48,0.04)] border border-[#EEF1F7]">
                <div
                  className="w-[104px] h-[104px] rounded-full flex items-center justify-center"
                  style={{
                    background: assiduiteMoi !== null
                      ? `conic-gradient(#17744B 0 ${assiduiteMoi}%, #EEECE6 ${assiduiteMoi}%)`
                      : '#EEECE6',
                  }}
                >
                  <div className="w-[80px] h-[80px] rounded-full bg-white flex items-center justify-center font-black text-[22px] text-[#0A1430]">
                    {assiduiteMoi !== null ? `${assiduiteMoi} %` : '—'}
                  </div>
                </div>
                <span className="font-extrabold text-[16px] text-[#0A1430]">Moi</span>
                <span className="font-medium text-[12px] text-[#6A7189] -mt-1">
                  {chargement ? 'Chargement...' : totalSessions > 0 ? `${presentCount}/${totalSessions} séance(s)` : 'Aucune séance terminée'}
                </span>
              </div>

              {/* Cadran 2 : Mon équipe */}
              <div className="bg-white rounded-[24px] p-6 flex flex-col items-center gap-3 shadow-[0_6px_20px_rgba(10,20,48,0.04)] border border-[#EEF1F7]">
                <div
                  className="w-[104px] h-[104px] rounded-full flex items-center justify-center"
                  style={{
                    background: assiduiteEquipe !== null
                      ? `conic-gradient(#E8B33D 0 ${assiduiteEquipe}%, #EEECE6 ${assiduiteEquipe}%)`
                      : '#EEECE6',
                  }}
                >
                  <div className="w-[80px] h-[80px] rounded-full bg-white flex items-center justify-center font-black text-[22px] text-[#0A1430]">
                    {assiduiteEquipe !== null ? `${assiduiteEquipe} %` : '—'}
                  </div>
                </div>
                <span className="font-extrabold text-[16px] text-[#0A1430]">Mon équipe</span>
                <span className="font-medium text-[12px] text-[#6A7189] -mt-1">
                  {equipe ? equipe.nom : 'Aucune équipe'}
                </span>
              </div>
            </div>

            {/* Notice explicative */}
            <div className="flex gap-3 p-4 px-5 rounded-[20px] bg-[#E9ECF5] text-[#0A1430] font-medium text-[15px] leading-[1.5] shadow-sm items-start">
              <Info size={18} className="shrink-0 text-[#2F6BF0] mt-0.5" />
              <span>
                Ta présence est enregistrée quand ton badge est scanné à l'entrée de la séance. Une séance sans scan compte comme une absence. Les séances à venir ne comptent pas.
              </span>
            </div>
          </div>

          {/* Colonne 2 : Liste des émargements */}
          <div className="bg-white rounded-[24px] overflow-hidden shadow-[0_6px_20px_rgba(10,20,48,0.04)] border border-[#EEF1F7] flex flex-col">
            <div className="p-4 px-5 border-b border-[#F2F0EA]">
              <span className="font-semibold text-[12px] font-mono tracking-[0.06em] text-[#6A7189]">
                HISTORIQUE DES ÉMARGEMENTS
              </span>
            </div>

            {erreur ? (
              <p role="alert" className="p-6 font-bold text-[14px] text-[#C41A3D]">{erreur}</p>
            ) : seances.length > 0 ? (
              seances.map((a, idx) => (
                <div
                  key={a.id}
                  className={`min-h-[68px] p-4 px-5 flex gap-3.5 items-center ${
                    idx > 0 ? 'border-t border-[#F2F0EA]' : ''
                  }`}
                >
                  <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className="font-bold text-[16px] text-[#121628] leading-snug truncate">
                      {a.titre ?? 'Séance de formation'}
                    </span>
                    <span className="font-medium text-[13px] text-[#6A7189] truncate">
                      {dateFr(a.date)}
                      {a.heure_debut ? ` · ${a.heure_debut}` : ''}
                      {a.lieu ? ` · ${a.lieu}` : ''}
                    </span>
                  </div>
                  <span
                    style={a.present ? { backgroundColor: '#DDF7E9', color: '#08784B' } : { backgroundColor: '#FBE6E3', color: '#C8372D' }}
                    className="px-3 py-1 rounded-full font-black text-[13px] shrink-0"
                  >
                    {a.present ? 'Présent' : 'Absent'}
                  </span>
                </div>
              ))
            ) : (
              <div className="p-8 sm:p-10 flex flex-col items-center justify-center text-center gap-3">
                <div className="w-12 h-12 rounded-full bg-[#F3F6FD] text-[#2F6BF0] flex items-center justify-center">
                  <ClipboardCheck size={26} strokeWidth={2.2} />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-extrabold text-[17px] text-[#0A1430]">
                    {chargement ? 'Chargement...' : equipe ? 'Aucune séance terminée pour le moment' : "Tu n'as pas encore d'équipe"}
                  </span>
                  <span className="font-medium text-[14px] text-[#6A7189] max-w-[380px] leading-relaxed">
                    {equipe ? 'Tes présences apparaîtront ici après chaque séance terminée.' : "L'assiduité est suivie une fois ton équipe créée."}
                  </span>
                </div>
              </div>
            )}
          </div>

        </div>
      </div>

      <div aria-hidden="true" className="h-[90px] shrink-0" />
    </div>
  );
}
