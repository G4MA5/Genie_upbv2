import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, messageErreur } from '../../services/api';
import { useDroits } from '../../services/droits';
import { invaliderCache, useRessource } from '../../services/cache';
import { PageReservee } from '../../components/admin/GardeAdmin';
import { badgesApi, LigneBadge, TYPES_BADGE } from '../../services/badges';
import { Chargement, Erreur, Succes, formaterDate } from '../../components/ui/EtatRequete';
import { AccesReserve } from '../../components/ui/EnteteAdmin';
import EnteteResponsable from '../../components/admin/EnteteResponsable';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';

const LIMITE = 20;

/** Administration des badges : liste filtrable, apercu, telechargement groupe, desactivation, reemission. */
export default function BadgesAdmin() {
  const { droits, chargement: chargementDroits } = useDroits();

  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  const [etat, setEtat] = useState('actif');
  const [recherche, setRecherche] = useState('');
  const [erreurLocale, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [avertissement, setAvertissement] = useState<string | null>(null);

  // Apercu
  const [apercu, setApercu] = useState<{ badge: LigneBadge; url: string | null; erreur?: string } | null>(null);
  // Desactivation
  const [aDesactiver, setADesactiver] = useState<LigneBadge | null>(null);
  const [motif, setMotif] = useState('');
  const [erreurAction, setErreurAction] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  // Reemission
  const [aReemettre, setAReemettre] = useState<LigneBadge | null>(null);
  // Telechargement
  const [format, setFormat] = useState<'pdf' | 'zip'>('pdf');
  const [parPage, setParPage] = useState<'6' | '12'>('12');
  const [telechargement, setTelechargement] = useState(false);

  // La recherche part apres une courte pause dans la saisie
  const [rechercheEnvoyee, setRechercheEnvoyee] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setRechercheEnvoyee(recherche), 350);
    return () => window.clearTimeout(t);
  }, [recherche]);

  const filtres = useCallback(
    () => ({
      type: type || undefined,
      actif: etat === 'tous' ? undefined : etat === 'actif',
      q: rechercheEnvoyee.trim().length >= 2 ? rechercheEnvoyee.trim() : undefined,
    }),
    [type, etat, rechercheEnvoyee]
  );

  // Liste gardee en memoire par filtre : une page deja vue s'affiche tout de suite.
  const cleListe = droits?.badges_voir_benevoles ? `badges:${JSON.stringify(filtres())}:${page}` : null;
  const liste = useRessource(cleListe, () => badgesApi.lister({ ...filtres(), page, limite: LIMITE }), 20_000);
  const badges: LigneBadge[] = liste.donnees?.badges ?? [];
  const total = liste.donnees?.total ?? 0;
  const chargement = liste.chargement;
  const refuse = liste.erreur instanceof ApiError && liste.erreur.status === 403;
  const erreur = erreurLocale ?? (liste.erreur && !refuse ? messageErreur(liste.erreur) : null);
  const charger = useCallback(() => {
    invaliderCache('badges:');
    liste.recharger();
  }, [liste.recharger]);

  useEffect(() => {
    return () => {
      if (apercu?.url) URL.revokeObjectURL(apercu.url);
    };
  }, [apercu]);

  if (refuse) return <PageReservee />;
  if (chargementDroits) return <div className="p-6"><Chargement /></div>;
  if (!droits?.badges_voir_benevoles) return <div className="p-6"><AccesReserve /></div>;

  // Le responsable Logistique ne voit que les benevoles.
  const typesProposes = droits.badges_voir_tous ? TYPES_BADGE : (['benevole'] as const);

  const ouvrirApercu = async (b: LigneBadge) => {
    setApercu({ badge: b, url: null });
    try {
      setApercu({ badge: b, url: await badgesApi.imageBadge(b.id) });
    } catch (e) {
      setApercu({ badge: b, url: null, erreur: messageErreur(e) });
    }
  };

  const desactiver = async () => {
    if (!aDesactiver) return;
    setEnCours(true);
    setErreurAction(null);
    try {
      await badgesApi.desactiver(aDesactiver.id, motif.trim());
      setADesactiver(null);
      setMotif('');
      setSucces('Badge désactivé.');
      if (etat === 'actif' && badges.length === 1 && page > 1) setPage(page - 1);
      else charger();
    } catch (e) {
      setErreurAction(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  const reemettre = async () => {
    if (!aReemettre) return;
    setEnCours(true);
    setErreurAction(null);
    try {
      const r = await badgesApi.reemettre(aReemettre.personne.id);
      setAReemettre(null);
      setSucces(r.message);
      charger();
    } catch (e) {
      setErreurAction(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  const telecharger = async () => {
    setTelechargement(true);
    setErreur(null);
    setSucces(null);
    setAvertissement(null);
    try {
      const { blob, ignores } = await badgesApi.telecharger({
        format,
        ...(format === 'pdf' ? { par_page: parPage === '6' ? 6 : 12 } : {}),
        ...filtres(),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `badges-genie-upb.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      if (ignores > 0) setAvertissement(`${ignores} badge(s) n'ont pas pu être générés et ne sont pas dans le fichier.`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 413) {
        setErreur(`${e.message} Ajoutez un filtre ou choisissez le format PDF.`);
      } else {
        setErreur(messageErreur(e));
      }
    } finally {
      setTelechargement(false);
    }
  };

  const pages = Math.max(1, Math.ceil(total / LIMITE));

  return (
    <div className="min-h-full bg-white px-4 pb-12 pt-5 font-sans text-[#0E1E4A] sm:px-7 lg:px-[38px] lg:pt-[31px]">
      <EnteteResponsable
        recherche={recherche}
        onRecherche={(v) => { setRecherche(v); setPage(1); }}
        placeholder="Rechercher par nom ou e-mail..."
      />

      <main className="mx-auto mt-[58px] w-full max-w-[1550px] lg:mt-[62px]">
      <h1 className="text-[32px] font-black leading-[1.16] tracking-[-0.035em] text-[#0E1E4A] sm:text-[40px] lg:text-[46px]">Badges</h1>
      <p className="mt-2 text-sm text-slate-500">{total} badge(s) selon les filtres</p>

      <section className="mt-[27px] mb-4 rounded-[22px] border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <Select
            label="Type"
            value={type}
            onChange={(e) => { setType(e.target.value); setPage(1); }}
            options={[{ value: '', label: 'Tous les types' }, ...typesProposes.map((t) => ({ value: t, label: t }))]}
          />
          <Select
            label="État"
            value={etat}
            onChange={(e) => { setEtat(e.target.value); setPage(1); }}
            options={[{ value: 'actif', label: 'Actifs' }, { value: 'inactif', label: 'Désactivés' }, { value: 'tous', label: 'Tous' }]}
          />
        </div>
      </section>

      {droits.badges_telecharger && (
        <div className="flex flex-wrap items-end gap-3 mb-4 p-4 rounded-[22px] bg-[#F6F7FA]">
          <div className="w-32">
            <Select label="Format" value={format} onChange={(e) => setFormat(e.target.value as 'pdf' | 'zip')} options={[{ value: 'pdf', label: 'PDF (A4)' }, { value: 'zip', label: 'ZIP d\'images' }]} />
          </div>
          {format === 'pdf' && (
            <div className="w-36">
              <Select label="Par page" value={parPage} onChange={(e) => setParPage(e.target.value as '6' | '12')} options={[{ value: '6', label: '6 badges' }, { value: '12', label: '12 badges' }]} />
            </div>
          )}
          <Button onClick={telecharger} disabled={telechargement}>
            {telechargement ? 'Préparation...' : 'Télécharger la sélection'}
          </Button>
        </div>
      )}

      {succes && <div className="mb-3"><Succes message={succes} /></div>}
      {avertissement && (
        <div className="mb-3 p-4 rounded-xl bg-[#FBEFD2] text-[#8A5A00] text-sm font-semibold">{avertissement}</div>
      )}
      {erreur && <div className="mb-3"><Erreur message={erreur} onRetry={charger} /></div>}
      {chargement && badges.length === 0 && <Chargement />}

      {!(chargement && badges.length === 0) && !erreur && (
        <div className="overflow-x-auto rounded-[22px] border border-slate-100 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F6F7FA] text-left text-[11px] font-black uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Personne</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Créé le</th>
                <th className="px-4 py-3">État</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {badges.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Aucun badge.</td></tr>
              )}
              {badges.map((b) => (
                <tr key={b.id} className="border-t border-slate-100">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0A1430]">{b.personne.prenom} {b.personne.nom}</div>
                    <div className="text-xs text-slate-400">{b.personne.email}</div>
                  </td>
                  <td className="px-4 py-3">{b.type}</td>
                  <td className="px-4 py-3">{formaterDate(b.cree_le)}</td>
                  <td className="px-4 py-3">
                    {b.actif ? <Badge variant="green">Actif</Badge> : <Badge variant="neutral">Désactivé{b.desactive_le ? ` le ${formaterDate(b.desactive_le)}` : ''}</Badge>}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                    <Button variant="ghost" size="sm" onClick={() => ouvrirApercu(b)}>Aperçu</Button>
                    {droits.badges_desactiver && b.actif && (
                      <Button variant="outline" size="sm" onClick={() => { setADesactiver(b); setMotif(''); setErreurAction(null); }}>Désactiver</Button>
                    )}
                    {droits.badges_reemettre && (
                      <Button variant="outline" size="sm" onClick={() => { setAReemettre(b); setErreurAction(null); }}>Réémettre</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-4 text-sm font-bold">
          <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</Button>
          <span>{page} / {pages}</span>
          <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Suivant</Button>
        </div>
      )}

      </main>

      <Modal isOpen={!!apercu} onClose={() => setApercu(null)} title="Aperçu du badge">
        {apercu && (
          <div className="text-center">
            {apercu.erreur ? <Erreur message={apercu.erreur} /> : apercu.url ? (
              <img src={apercu.url} alt="Badge" className="mx-auto max-h-[60vh] w-auto rounded-xl" />
            ) : <Chargement />}
          </div>
        )}
      </Modal>

      <Modal isOpen={!!aDesactiver} onClose={() => setADesactiver(null)} title="Désactiver ce badge ?">
        {aDesactiver && (
          <div className="space-y-4">
            <p>
              Le badge de <b>{aDesactiver.personne.prenom} {aDesactiver.personne.nom}</b> ne sera plus accepté au scan.
            </p>
            <Input
              label="Motif (3 à 200 caractères)"
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              maxLength={200}
            />
            {erreurAction && <Erreur message={erreurAction} />}
            <div className="flex gap-2">
              <Button variant="ghost" fullWidth onClick={() => setADesactiver(null)}>Annuler</Button>
              <Button variant="danger" fullWidth disabled={enCours || motif.trim().length < 3} onClick={desactiver}>
                {enCours ? '...' : 'Désactiver'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={!!aReemettre} onClose={() => setAReemettre(null)} title="Réémettre le badge ?">
        {aReemettre && (
          <div className="space-y-4">
            <p>
              L'ancien badge de <b>{aReemettre.personne.prenom} {aReemettre.personne.nom}</b> sera désactivé, un nouveau sera créé et envoyé par e-mail.
            </p>
            {erreurAction && <Erreur message={erreurAction} />}
            <div className="flex gap-2">
              <Button variant="ghost" fullWidth onClick={() => setAReemettre(null)}>Annuler</Button>
              <Button fullWidth disabled={enCours} onClick={reemettre}>{enCours ? '...' : 'Réémettre'}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
