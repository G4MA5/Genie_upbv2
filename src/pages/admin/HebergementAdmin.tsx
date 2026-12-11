import { useEffect, useRef, useState } from 'react';
import { EnteteAdmin } from '../../components/ui/EnteteAdmin';
import { Chargement, Erreur } from '../../components/ui/EtatRequete';
import { messageErreur } from '../../services/api';
import { invaliderCache, useRessource } from '../../services/cache';
import { messageBackend } from '../../services/droits';
import { hebergementApi, PersonneHebergement } from '../../services/hebergement';

const jour = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'Africa/Abidjan', weekday: 'long', day: 'numeric', month: 'long' });

export default function HebergementAdmin() {
  const [saisie, setSaisie] = useState('');
  const [q, setQ] = useState('');
  const [enCours, setEnCours] = useState<number | null>(null);
  const [erreurPointage, setErreurPointage] = useState('');

  // La recherche part quand la saisie s'arrete
  useEffect(() => {
    const t = window.setTimeout(() => setQ(saisie.trim()), 350);
    return () => window.clearTimeout(t);
  }, [saisie]);

  const cle = `hebergement:${q}`;
  const r = useRessource(cle, () => hebergementApi.suivre(q || undefined), 15_000);
  // Pendant une nouvelle recherche, l'ecran precedent reste affiche (le champ garde la saisie)
  const precedent = useRef(r.donnees);
  if (r.donnees) precedent.current = r.donnees;
  const d = r.donnees ?? precedent.current;

  async function pointer(p: PersonneHebergement) {
    setEnCours(p.id_user);
    setErreurPointage('');
    try {
      await hebergementApi.pointer(p.id_user, !p.cette_nuit);
    } catch (e) {
      setErreurPointage(messageErreur(e));
    } finally {
      invaliderCache(cle);
      r.recharger();
      setEnCours(null);
    }
  }

  return (
    <div className="p-5 pb-12 font-['Nunito',sans-serif] text-[#0E1E4A] lg:p-8">
      <EnteteAdmin titre="Hébergement" />

      {r.erreur && !d ? <Erreur message={messageBackend(r.erreur)} onRetry={r.recharger} /> : null}
      {!d && !r.erreur ? <Chargement /> : null}

      {d && (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              ['Ont demandé à être hébergés', d.total.demandes],
              ['Réellement hébergés (au moins une nuit)', d.total.heberges],
              ['Hébergés cette nuit', d.total.cette_nuit],
            ].map(([libelle, nombre]) => (
              <div key={libelle} className="rounded-[22px] border border-[#E1E6F0] p-5">
                <p className="text-[34px] font-black leading-none text-[#2457D5]">{d.actif || libelle === 'Ont demandé à être hébergés' ? nombre : '–'}</p>
                <p className="mt-2 text-[13px] font-semibold text-[#34476B]">{libelle}</p>
              </div>
            ))}
          </div>

          {!d.actif && (
            <p className="mt-4 rounded-xl bg-[#FFF4DB] px-4 py-3 text-[14px] font-semibold text-[#7A5200]">
              Le suivi des nuits n'est pas encore activé : le script database/hebergement.sql doit être lancé dans Supabase.
            </p>
          )}

          {d.par_nuit.length > 0 && (
            <ul aria-label="Personnes hébergées par nuit" className="mt-4 flex flex-wrap gap-2">
              {d.par_nuit.map((n) => (
                <li key={n.nuit} className="rounded-2xl bg-[#F5F7FC] px-4 py-2 text-[13px] font-semibold text-[#34476B]">
                  Nuit du {jour(n.nuit)} <strong className="ml-1 text-[#0E1E4A]">{n.personnes}</strong>
                </li>
              ))}
            </ul>
          )}

          <label className="mt-6 block max-w-[460px]">
            <span className="text-[14px] font-bold">Chercher un participant (nom, prénom ou matricule)</span>
            <input
              type="search"
              value={saisie}
              onChange={(e) => setSaisie(e.target.value)}
              className="mt-1 h-12 w-full rounded-full bg-[#F5F6FA] px-5 text-[15px] font-medium outline-none focus:ring-2 focus:ring-[#2F6BF0]"
            />
          </label>
          <p className="mt-2 text-[13px] text-[#8290AF]">
            {q ? 'Recherche parmi tous les participants.' : 'Liste des personnes qui ont demandé un hébergement.'} Nuit en cours : {jour(d.nuit)}.
          </p>

          {erreurPointage && (
            <p role="alert" className="mt-3 rounded-xl bg-[#FCE9E7] px-4 py-3 text-[14px] font-semibold text-[#B3261E]">{erreurPointage}</p>
          )}

          {d.personnes.length === 0 ? (
            <p className="mt-5 text-[14px] font-semibold text-[#6A7189]">Personne à afficher.</p>
          ) : (
            <ul className="mt-4 divide-y divide-[#EEF2FA] rounded-[22px] border border-[#E1E6F0]">
              {d.personnes.map((p) => (
                <li key={p.id_user} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-extrabold">{p.nom} {p.prenom}</p>
                    <p className="text-[13px] font-medium text-[#6A7189]">
                      {[p.genre, p.filiere, p.niveau, p.numero, p.demande ? null : 'sans demande', p.nuits > 0 ? `${p.nuits} nuit${p.nuits > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {d.peut_pointer ? (
                    <button
                      type="button"
                      aria-pressed={p.cette_nuit}
                      disabled={enCours !== null}
                      onClick={() => pointer(p)}
                      className={`min-h-[44px] rounded-full border-2 px-5 text-[14px] font-extrabold disabled:opacity-50 ${p.cette_nuit ? 'border-[#08784B] bg-[#08784B] text-white' : 'border-[#0E1E4A] text-[#0E1E4A]'}`}
                    >
                      {p.cette_nuit ? 'Hébergé cette nuit' : 'Marquer présent'}
                    </button>
                  ) : p.cette_nuit ? (
                    <span className="rounded-full bg-[#E3F4EC] px-4 py-2 text-[13px] font-bold text-[#08784B]">Hébergé cette nuit</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
