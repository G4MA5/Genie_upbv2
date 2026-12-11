import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import logoUpb from '../../assets/images/logo_genie_upb.webp';
import { useProfil } from '../../services/donneesAdmin';
import { messageBackend } from '../../services/droits';
import { formationsApi, LIBELLES_ETATS_SEANCE, PresenceSeance, SeanceFormateur } from '../../services/formations';
import { invaliderFamille, useRessource } from '../../services/cache';
import { plageHoraire } from '../../lib/heures';
import { Chargement, Erreur } from '../../components/ui/EtatRequete';

const cleJour = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateLongue = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

/** Carte d'une séance : horaire, lieu, visio et liste des présences à la demande. */
function CarteSeance({ s, onAppel, onChange }: { s: SeanceFormateur; onAppel: () => void; onChange?: () => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [cloture, setCloture] = useState(false);
  const [erreurCloture, setErreurCloture] = useState<string | null>(null);
  const [confirmer, setConfirmer] = useState(false);

  const cloturer = async () => {
    setCloture(true);
    setErreurCloture(null);
    try {
      await formationsApi.cloturer(s.id);
      setConfirmer(false);
      onChange?.();
    } catch (e) {
      setErreurCloture(messageBackend(e));
    } finally {
      setCloture(false);
    }
  };
  const close = s.statut === 'annulee' || s.statut === 'cloturee';
  const demarre = s.statut === 'en_cours';
  const demarrer = async () => {
    setCloture(true);
    setErreurCloture(null);
    try {
      await formationsApi.demarrer(s.id);
      onChange?.();
    } catch (e) {
      setErreurCloture(messageBackend(e));
    } finally {
      setCloture(false);
    }
  };
  const [presences, setPresences] = useState<PresenceSeance[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const basculer = async () => {
    const suite = !ouvert;
    setOuvert(suite);
    if (suite && presences === null) {
      try {
        setPresences((await formationsApi.presences(s.id)).presences);
        setErreur(null);
      } catch (e) {
        setErreur(messageBackend(e));
      }
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-[20px] border-l-[5px] border-[#E8742A] bg-white p-4 shadow-[0_4px_16px_rgba(14,30,74,.04)] md:p-6">
      <span className="font-mono text-[13px] font-semibold text-[#6A7189]">
        {dateLongue(s.date_seance).toLocaleUpperCase('fr')} · {plageHoraire(s.heure_debut, s.heure_fin)}
      </span>
      <span className="text-[18px] font-extrabold text-[#0E1E4A] md:text-[20px]">
        {s.titre}
        {s.etat && (
          <span className={`ml-2 align-middle rounded-full px-2.5 py-0.5 text-[12px] font-bold ${s.etat === 'annulee' ? 'bg-[#FBE6E3] text-[#C8372D]' : s.etat === 'en_cours' ? 'bg-[#DDF7E9] text-[#08784B]' : 'bg-[#EEF1F7] text-[#52617E]'}`}>
            {LIBELLES_ETATS_SEANCE[s.etat]}
          </span>
        )}
      </span>
      {s.etat === 'annulee' && s.motif_statut && <span className="text-[13px] font-semibold text-[#C8372D]">Motif : {s.motif_statut}</span>}
      <span className="text-[14px] font-medium text-[#6A7189]">
        {[s.categorie, s.lieu].filter(Boolean).join(' · ') || 'Lieu non précisé'}
      </span>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <button type="button" onClick={basculer} className="cursor-pointer text-[15px] font-bold text-[#0E1E4A] hover:text-[#E8742A]">
          {s.presents} présent{s.presents > 1 ? 's' : ''} {ouvert ? '▴' : '▾'}
        </button>
        {s.lien_visio && (
          <a href={s.lien_visio} target="_blank" rel="noopener noreferrer" className="text-[15px] font-bold text-[#2457D5] underline">
            Lien visio
          </a>
        )}
        <button type="button" onClick={onAppel} className="cursor-pointer text-[15px] font-bold text-[#E8742A]">
          Prendre les présences →
        </button>
        {!close && !demarre && (
          <button type="button" disabled={cloture} onClick={demarrer} className="cursor-pointer rounded-full bg-[#0E1E4A] px-4 py-1.5 text-[14px] font-bold text-white">
            {cloture ? '...' : 'Démarrer la séance'}
          </button>
        )}
        {!close && demarre && (
          confirmer ? (
            <span className="flex items-center gap-2 text-[14px] font-bold">
              Clôturer ? Plus aucun scan.
              <button type="button" disabled={cloture} onClick={cloturer} className="cursor-pointer text-[#C8372D] underline">{cloture ? '...' : 'Oui'}</button>
              <button type="button" onClick={() => setConfirmer(false)} className="cursor-pointer text-[#52617E] underline">Non</button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmer(true)} className="cursor-pointer text-[15px] font-bold text-[#52617E]">Clôturer la séance</button>
          )
        )}
      </div>
      {erreurCloture && <p role="alert" className="text-[13px] font-semibold text-[#B4281F]">{erreurCloture}</p>}
      {ouvert && (
        <div className="mt-2 border-t border-[#EEF1F7] pt-2">
          {erreur && <p className="text-[13px] font-semibold text-[#B4281F]">{erreur}</p>}
          {!erreur && presences === null && <p className="text-[13px] text-[#6A7189]">Chargement...</p>}
          {presences?.length === 0 && <p className="text-[13px] text-[#6A7189]">Aucune présence enregistrée.</p>}
          {presences?.map((p) => (
            <p key={p.id} className="py-1 text-[14px] font-semibold text-[#0E1E4A]">
              {p.personne ? `${p.personne.prenom ?? ''} ${p.personne.nom ?? ''}`.trim() : 'Badge non reconnu'}
              <span className="ml-2 font-mono text-[12px] font-medium text-[#8A8FA3]">
                {p.personne?.matricule ?? ''}
              </span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** Séances et calendrier du formateur : ses séances viennent de GET /api/formations/mes-seances. */
export default function SeancesPlanning() {
  const navigate = useNavigate();
  const profil = useProfil();
  const [searchParams, setSearchParams] = useSearchParams();

  // Mode d'affichage : 'seances' (F1) ou 'calendrier' (F1a)
  const initialView = searchParams.get('view') === 'calendrier' ? 'calendrier' : 'seances';
  const [view, setView] = useState<'seances' | 'calendrier'>(initialView);

  // Synchronisation avec l'URL (si le dev drawer active ?view=calendrier)
  useEffect(() => {
    if (searchParams.get('view') === 'calendrier') {
      setView('calendrier');
    }
  }, [searchParams]);

  const switchView = (newView: 'seances' | 'calendrier') => {
    setView(newView);
    if (newView === 'calendrier') {
      setSearchParams({ view: 'calendrier' });
    } else {
      setSearchParams({});
    }
  };

  // Séances du formateur, une seule demande pour les deux vues
  const liste = useRessource('mes-seances', () => formationsApi.mesSeances(), 20_000);
  const recharger = () => {
    invaliderFamille('formations');
    liste.recharger();
  };
  const seances: SeanceFormateur[] = liste.donnees?.seances ?? [];
  const aujourdhui = cleJour(new Date());
  const aVenir = seances.filter((s) => s.date_seance >= aujourdhui);
  const passees = seances.filter((s) => s.date_seance < aujourdhui).reverse();

  // Calendrier mensuel
  const [mois, setMois] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [jourChoisi, setJourChoisi] = useState<string>(aujourdhui);
  const parJour = new Map<string, SeanceFormateur[]>();
  for (const s of seances) parJour.set(s.date_seance, [...(parJour.get(s.date_seance) ?? []), s]);
  const decalage = (mois.getDay() + 6) % 7;
  const nbJours = new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate();
  const jours = Array.from({ length: nbJours }, (_, i) => {
    const date = new Date(mois.getFullYear(), mois.getMonth(), i + 1);
    const cle = cleJour(date);
    const hasSession = parJour.has(cle);
    const isSelected = cle === jourChoisi;
    return {
      n: i + 1,
      cle,
      bg: isSelected ? '#0E1E4A' : hasSession ? '#FFF1E3' : 'transparent',
      fg: isSelected ? '#fff' : hasSession ? '#0E1E4A' : '#B5B8C4',
      dot: hasSession ? '#E8742A' : 'transparent',
    };
  });
  const emptyDays = Array.from({ length: decalage }, () => null);
  const titreMois = mois.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const duJour = parJour.get(jourChoisi) ?? [];
  const appel = () => navigate('/scan');

  return (
    <div
      data-screen-label={view === 'calendrier' ? 'F1a Calendrier' : 'F1 Seances'}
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
            VUE 1 : F1 SÉANCES (LISTE DES SÉANCES)
            ================================================================== */}
        {view === 'seances' && (
          <div className="flex flex-col gap-4">
            {/* Ligne haute : Logo GÉNIE UPB + Badge Formateur */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <img
                src={logoUpb}
                alt="GÉNIE UPB"
                style={{ height: '38px', width: 'auto', display: 'block' }}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => switchView('calendrier')}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '999px',
                    background: '#fff',
                    font: "700 13px 'Nunito', sans-serif",
                    color: '#0E1E4A',
                    border: '1px solid #E2E8F0',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                  className="hover:bg-slate-50 transition-colors"
                  title="Afficher la vue calendrier mensuel (F1a)"
                >
                  <span>Calendrier</span>
                  <span style={{ fontSize: '11px' }}>↗</span>
                </button>

                <span
                  style={{
                    padding: '5px 12px',
                    borderRadius: '999px',
                    background: '#fff',
                    font: "700 13px 'Nunito', sans-serif",
                    color: '#E8742A',
                    boxShadow: '0 2px 8px rgba(0,0,0,.04)',
                  }}
                >
                  Formateur
                </span>
              </div>
            </div>

            {/* Titre de bienvenue */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '4px' }}>
              <span
                style={{
                  font: "500 16px 'Nunito', sans-serif",
                  color: '#6A7189',
                }}
              >
                Bonjour,
              </span>
              <h1
                style={{
                  margin: 0,
                  font: "800 36px/1 'Nunito', sans-serif",
                  color: '#0E1E4A',
                  letterSpacing: '-.02em',
                }}
              >
                {profil.nom}
              </h1>
            </div>

            {/* Séances à venir et passées */}
            <div className="mt-1 flex flex-col gap-3.5 md:gap-5">
              {liste.erreur != null && <Erreur message={messageBackend(liste.erreur)} onRetry={liste.recharger} />}
              {liste.chargement && !liste.donnees && <Chargement />}

              {liste.donnees && seances.length === 0 && (
                <div className="rounded-[22px] bg-[#0E1E4A] p-4 text-white md:p-6">
                  <span className="text-[20px] font-extrabold md:text-[22px]">Aucune séance</span>
                  <p className="mt-2 text-[14px] text-[#C9D1E8] md:text-[15px]">
                    Aucune séance ne vous est attribuée pour le moment.
                  </p>
                </div>
              )}

              {aVenir.length > 0 && (
                <>
                  <h2 className="m-0 text-[20px] font-extrabold text-[#0E1E4A]">À venir</h2>
                  {aVenir.map((x) => <CarteSeance key={x.id} s={x} onAppel={appel} onChange={recharger} />)}
                </>
              )}
              {passees.length > 0 && (
                <>
                  <h2 className="m-0 mt-2 text-[20px] font-extrabold text-[#0E1E4A]">Passées</h2>
                  {passees.map((x) => <CarteSeance key={x.id} s={x} onAppel={appel} onChange={recharger} />)}
                </>
              )}
            </div>
          </div>
        )}

        {/* ==================================================================
            VUE 2 : F1a CALENDRIER MENSUEL
            ================================================================== */}
        {view === 'calendrier' && (
          <div className="flex flex-col gap-3.5">
            {/* Bouton retour rond exact du prototype */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <button
                type="button"
                onClick={() => switchView('seances')}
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
                title="Retour aux séances (F1)"
              >
                ←
              </button>

              <span
                style={{
                  padding: '5px 12px',
                  borderRadius: '999px',
                  background: '#fff',
                  font: "700 13px 'Nunito', sans-serif",
                  color: '#E8742A',
                }}
              >
                Formateur
              </span>
            </div>

            {/* En-tête mois : Janvier 2027 + chevrons */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                marginTop: '4px',
              }}
            >
              <h1
                style={{
                  margin: 0,
                  font: "800 32px/1 'Nunito', sans-serif",
                  color: '#0E1E4A',
                  letterSpacing: '-.02em',
                }}
              >
                <span className="capitalize">{titreMois}</span>
              </h1>
              <div style={{ display: 'flex', gap: '8px', font: "700 18px 'Nunito', sans-serif", color: '#0E1E4A' }}>
                <button type="button" aria-label="Mois précédent" onClick={() => setMois(new Date(mois.getFullYear(), mois.getMonth() - 1, 1))} style={{ cursor: 'pointer', padding: '0 6px' }}>‹</button>
                <button type="button" aria-label="Mois suivant" onClick={() => setMois(new Date(mois.getFullYear(), mois.getMonth() + 1, 1))} style={{ cursor: 'pointer', padding: '0 6px' }}>›</button>
              </div>
            </div>

            {/* Grille du calendrier exacte du prototype */}
            <div
              style={{
                background: '#fff',
                borderRadius: '22px',
                padding: '16px',
                boxShadow: '0 4px 20px rgba(14,30,74,.04)',
              }}
              className="md:p-6"
            >
              {/* Ligne des jours de la semaine */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(7, 1fr)',
                  gap: '4px',
                  marginBottom: '6px',
                }}
              >
                {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((j, idx) => (
                  <span
                    key={`${j}-${idx}`}
                    style={{
                      textAlign: 'center',
                      font: "600 13px 'Nunito', sans-serif",
                      color: '#8A8FA3',
                    }}
                  >
                    {j}
                  </span>
                ))}
              </div>

              {/* Cellules des jours */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(7, 1fr)',
                  gap: '4px',
                }}
              >
                {/* Cases d'alignement avant le 1er du mois */}
                {emptyDays.map((_, idx) => (
                  <div key={`empty-${idx}`} style={{ aspectRatio: '1' }} />
                ))}

                {jours.map((c) => (
                  <button
                    key={c.n}
                    type="button"
                    onClick={() => setJourChoisi(c.cle)}
                    style={{
                      aspectRatio: '1',
                      borderRadius: '12px',
                      background: c.bg,
                      color: c.fg,
                      font: "700 15px 'Nunito', sans-serif",
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '3px',
                      boxShadow: 'inset 0 0 0 1px #F2F0EA',
                      border: 'none',
                      cursor: 'pointer',
                      outline: 'none',
                      transition: 'background .15s, color .15s',
                    }}
                  >
                    <span>{c.n}</span>
                    <span
                      style={{
                        width: '5px',
                        height: '5px',
                        borderRadius: '50%',
                        background: c.dot,
                      }}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Séances du jour sélectionné */}
            <span
              style={{ font: "600 13px 'JetBrains Mono', monospace", color: '#6A7189', marginTop: '6px' }}
            >
              {dateLongue(jourChoisi).toLocaleUpperCase('fr')}
            </span>

            {liste.erreur != null && <Erreur message={messageBackend(liste.erreur)} onRetry={liste.recharger} />}
            {duJour.length === 0 && (
              <div className="rounded-[20px] border-l-[5px] border-[#E8742A] bg-white p-4 shadow-[0_4px_16px_rgba(14,30,74,.04)] md:p-6">
                <span className="text-[18px] font-extrabold text-[#0E1E4A] md:text-[20px]">Aucune séance ce jour</span>
              </div>
            )}
            {duJour.map((x) => <CarteSeance key={x.id} s={x} onAppel={appel} onChange={recharger} />)}
          </div>
        )}

        {/* Espaceur bas transparent pour dégager la barre de navigation capsule */}
        <div aria-hidden="true" style={{ flex: 'none', height: '100px' }} />
      </div>
    </div>
  );
}
