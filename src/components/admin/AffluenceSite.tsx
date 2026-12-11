import { useEffect } from 'react';
import { Erreur } from '../ui/EtatRequete';
import { invaliderCache, useRessource } from '../../services/cache';
import { messageBackend, useDroits } from '../../services/droits';
import { suiviApi } from '../../services/suivi';

const CLE = 'affluence';
const RAFRAICHIR_MS = 30_000;

const jourCourt = (jour: string) =>
  new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'Africa/Abidjan', weekday: 'short', day: 'numeric', month: 'short' });

// Libelles fixes : la structure s'affiche tout de suite, seuls les nombres arrivent ensuite.
// Memes types et meme ordre que lib/affluence.js cote serveur.
const CATEGORIES = [
  ['participant', 'Participants'],
  ['invite', 'Invités'],
  ['jure', 'Jurés'],
  ['encadreur', 'Encadreurs'],
  ['formateur', 'Formateurs'],
  ['organisateur', 'Organisateurs'],
  ['partenaire', 'Partenaires'],
  ['benevole', 'Bénévoles'],
] as const;

const nombre = (n: number | undefined) =>
  n === undefined ? <span className="text-[#B9C1D6]" aria-label="en cours de chargement">–</span> : n;

const heure = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { timeZone: 'Africa/Abidjan', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Personnes sur le site : attendus (badges actifs) face aux entrees scannees. Visible par tous les responsables. */
export default function AffluenceSite() {
  const { droits } = useDroits();
  const visible = droits?.affluence_voir === true;
  const r = useRessource(visible ? CLE : null, () => suiviApi.affluence(), 15_000);
  const { recharger } = r;

  // Mise a jour reguliere, seulement quand l'onglet est affiche
  useEffect(() => {
    if (!visible) return;
    const actualiser = () => {
      if (document.visibilityState !== 'visible') return;
      invaliderCache(CLE);
      recharger();
    };
    const t = window.setInterval(actualiser, RAFRAICHIR_MS);
    document.addEventListener('visibilitychange', actualiser);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', actualiser);
    };
  }, [visible, recharger]);

  if (!visible) return null;
  const d = r.donnees;
  const t = d?.total;
  const taux = t && t.attendus > 0 ? Math.min(100, Math.round((t.entres / t.attendus) * 100)) : 0;

  return (
    <section aria-label="Affluence sur le site" className="mt-[28px] rounded-[28px] border border-[#E1E6F0] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[21px] font-black tracking-tight">Sur le site maintenant</h2>
          <p className="mt-1 text-[13px] font-medium text-[#8290AF]">
            {d ? `Mis à jour à ${heure(d.mis_a_jour_le)} · entrées et sorties scannées depuis ${heure(d.depuis)}` : 'Mise à jour en cours'}
          </p>
        </div>
        <p className="text-[34px] font-black leading-none text-[#2457D5]">
          {nombre(t?.sur_place)}
          <span className="ml-2 text-[15px] font-bold text-[#34476B]">présents sur {nombre(t?.attendus)} attendus</span>
        </p>
      </div>

      {r.erreur && !d ? (
        <div className="mt-4"><Erreur message={messageBackend(r.erreur)} onRetry={recharger} /></div>
      ) : null}

      <div className="mt-4 h-3 overflow-hidden rounded-full bg-[#EEF2FA]" role="progressbar" aria-valuenow={taux} aria-valuemin={0} aria-valuemax={100} aria-label="Part des attendus déjà entrés">
        <div className="h-full rounded-full bg-[#2457D5]" style={{ width: `${taux}%` }} />
      </div>
      <p className="mt-2 text-[13px] font-semibold text-[#34476B]">
        {nombre(t?.entres)} entrés ({taux} %) · {nombre(t?.sortis)} ressortis · {nombre(t?.absents)} pas encore arrivés
      </p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-[14px]">
          <thead>
            <tr className="text-[12px] uppercase tracking-wide text-[#8290AF]">
              <th scope="col" className="py-2 pr-3 font-bold">Catégorie</th>
              <th scope="col" className="px-3 py-2 text-right font-bold">Attendus</th>
              <th scope="col" className="px-3 py-2 text-right font-bold">Entrés</th>
              <th scope="col" className="px-3 py-2 text-right font-bold">Sur place</th>
              <th scope="col" className="py-2 pl-3 text-right font-bold">Pas encore là</th>
            </tr>
          </thead>
          <tbody>
            {CATEGORIES.map(([type, libelle]) => {
              const l = d?.par_type.find((x) => x.type === type);
              return (
                <tr key={type} className="border-t border-[#EEF2FA]">
                  <th scope="row" className="py-2 pr-3 font-bold">{libelle}</th>
                  <td className="px-3 py-2 text-right tabular-nums">{nombre(l?.attendus)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{nombre(l?.entres)}</td>
                  <td className="px-3 py-2 text-right font-bold tabular-nums text-[#08784B]">{nombre(l?.sur_place)}</td>
                  <td className="py-2 pl-3 text-right tabular-nums">{nombre(l?.absents)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-6 border-t-2 border-[#EEF2FA] pt-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-[18px] font-black tracking-tight">Sur toute la compétition</h3>
            <p className="mt-1 text-[13px] font-medium text-[#8290AF]">
              Personnes différentes entrées
              {d?.cumul && (d.cumul.depuis ? ` depuis le ${jourCourt(d.cumul.depuis)}` : ' à ce jour (avant le début, essais compris)')}
            </p>
          </div>
          <p className="text-[34px] font-black leading-none text-[#2457D5]">
            {nombre(d?.cumul?.total)}
            <span className="ml-2 text-[15px] font-bold text-[#34476B]">personne{(d?.cumul?.total ?? 0) > 1 ? 's' : ''}</span>
          </p>
        </div>
        {d?.cumul && d.cumul.total > 0 && (
          <>
            <p className="mt-3 text-[13px] font-semibold text-[#34476B]">
              {d.cumul.par_type.filter((l) => l.personnes > 0).map((l) => `${l.libelle} : ${l.personnes}`).join(' · ')}
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {d.cumul.par_jour.map((j) => (
                <li key={j.jour} className="rounded-2xl bg-[#F5F7FC] px-4 py-2 text-[13px] font-semibold text-[#34476B]">
                  {jourCourt(j.jour)} <strong className="ml-1 text-[#0E1E4A]">{j.personnes}</strong>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
