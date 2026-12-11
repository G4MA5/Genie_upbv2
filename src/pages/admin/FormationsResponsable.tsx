import React, { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../services/api';
import { messageBackend, useDroits } from '../../services/droits';
import { invaliderFamille, useRessource } from '../../services/cache';
import { CorpsSeance, EtatSeance, formationsApi, LIBELLES_ETATS_SEANCE, phraseNotification, Seance } from '../../services/formations';
import { useCategories } from '../../services/categories';
import { hhmm, plageHoraire } from '../../lib/heures';
import { Chargement, Erreur, Succes } from '../../components/ui/EtatRequete';
import { PageReservee } from '../../components/admin/GardeAdmin';
import { Pagination } from '../../components/ui/Pagination';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';
import ChoixPersonnes, { PersonneChoisie } from '../../components/admin/ChoixPersonnes';
import { LIBELLES_ROLES, personnelApi } from '../../services/personnel';

const LIMITE = 20;
const VARIANTES_ETAT: Record<EtatSeance, 'blue' | 'green' | 'amber' | 'red' | 'neutral'> = {
  a_venir: 'blue',
  non_demarree: 'amber',
  en_cours: 'green',
  terminee: 'neutral',
  cloturee: 'neutral',
  annulee: 'red',
};
const VIDE = { id_categorie: '', titre: '', date_seance: '', heure_debut: '', heure_fin: '', lieu: '', lien_visio: '', id_formateur: '' };

const dateFr = (d: string) => {
  const x = new Date(`${d}T00:00:00`);
  return isNaN(x.getTime()) ? d : x.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
};

/** Séances de formation des catégories : liste, création et modification avec prévenance des participants. */
export default function FormationsResponsable({ recherche = '' }: { recherche?: string }) {
  const { droits, chargement: chargementDroits } = useDroits();
  const { categories, titre: titreCategorie } = useCategories(!!droits?.equipes_suivre);

  const [page, setPage] = useState(1);
  const [filtreCategorie, setFiltreCategorie] = useState('');
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const [succes, setSucces] = useState<string | null>(null);
  const [alerte, setAlerte] = useState<string | null>(null);

  const [ouvert, setOuvert] = useState<{ edition: Seance | null } | null>(null);
  const [f, setF] = useState(VIDE);
  const [notifier, setNotifier] = useState(true);
  const [envoi, setEnvoi] = useState(false);
  const [erreurForm, setErreurForm] = useState<string | null>(null);
  const [formateur, setFormateur] = useState<PersonneChoisie[]>([]);
  const [rechercheIndispo, setRechercheIndispo] = useState(false);
  const [aAnnuler, setAAnnuler] = useState<Seance | null>(null);
  const [motif, setMotif] = useState('');
  const [erreurAnnulation, setErreurAnnulation] = useState<string | null>(null);
  const [actionEnCours, setActionEnCours] = useState<number | null>(null);

  // Liste gardee en memoire par filtre : une page deja vue s'affiche tout de suite.
  const cleListe = droits?.formations_voir ? `formations:${filtreCategorie}:${du}:${au}:${page}` : null;
  const liste = useRessource(
    cleListe,
    () =>
      formationsApi.lister({
        id_categorie: filtreCategorie ? Number(filtreCategorie) : undefined,
        du: du || undefined,
        au: au || undefined,
        page,
        limite: LIMITE,
      }),
    20_000
  );
  const lignes: Seance[] = liste.donnees?.formations ?? [];
  const total = liste.donnees?.total ?? 0;
  const limite = liste.donnees?.limite || LIMITE;
  const chargement = liste.chargement;
  const refuse = liste.erreur instanceof ApiError && liste.erreur.status === 403;
  const erreur = liste.erreur && !refuse ? messageBackend(liste.erreur) : null;
  const charger = useCallback(() => {
    invaliderFamille('formations');
    liste.recharger();
  }, [liste.recharger]);

  if (refuse) return <PageReservee />;
  if (chargementDroits || !droits) return <div className="p-6"><Chargement /></div>;

  const peutCreer = droits.formations_creer === true;
  const modifiables = droits.categories_modifiables;
  const unique = modifiables !== null && modifiables.length === 1;
  const choixCategories = (categories ?? []).filter((c) => modifiables === null || modifiables.includes(c.id));
  const q = recherche.trim().toLowerCase();
  const visibles = lignes.filter((s) => !q || s.titre.toLowerCase().includes(q) || (s.lieu ?? '').toLowerCase().includes(q));

  const ouvrirCreation = () => {
    setF(VIDE);
    setFormateur([]);
    setRechercheIndispo(false);
    setNotifier(true);
    setErreurForm(null);
    setOuvert({ edition: null });
  };

  const ouvrirEdition = (s: Seance) => {
    setF({
      id_categorie: String(s.id_categorie),
      titre: s.titre,
      date_seance: s.date_seance,
      heure_debut: hhmm(s.heure_debut),
      heure_fin: hhmm(s.heure_fin),
      lieu: s.lieu ?? '',
      lien_visio: s.lien_visio ?? '',
      id_formateur: s.id_formateur != null ? String(s.id_formateur) : '',
    });
    setFormateur(
      s.id_formateur != null
        ? [{ id: s.id_formateur, nom: `${s.formateur?.prenom ?? ''} ${s.formateur?.nom ?? ''}`.trim() || `Formateur ${s.id_formateur}` }]
        : []
    );
    setRechercheIndispo(false);
    setNotifier(true);
    setErreurForm(null);
    setOuvert({ edition: s });
  };

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ouvert) return;
    setEnvoi(true);
    setErreurForm(null);
    try {
      const edition = ouvert.edition;
      let corps: CorpsSeance;
      if (edition) {
        // Seuls les champs modifiés partent
        corps = {};
        if (f.titre.trim() !== edition.titre) corps.titre = f.titre.trim();
        if (f.date_seance !== edition.date_seance) corps.date_seance = f.date_seance;
        if (f.heure_debut !== hhmm(edition.heure_debut)) corps.heure_debut = f.heure_debut || null;
        if (f.heure_fin !== hhmm(edition.heure_fin)) corps.heure_fin = f.heure_fin || null;
        if (f.lieu.trim() !== (edition.lieu ?? '')) corps.lieu = f.lieu.trim() || null;
        if (f.lien_visio.trim() !== (edition.lien_visio ?? '')) corps.lien_visio = f.lien_visio.trim() || null;
        const idFormateur = rechercheIndispo ? (f.id_formateur ? Number(f.id_formateur) : null) : (formateur[0]?.id ?? null);
        if (idFormateur !== edition.id_formateur) corps.id_formateur = idFormateur;
        if (Object.keys(corps).length === 0) {
          setErreurForm('Aucun changement à enregistrer.');
          return;
        }
        corps.notifier = notifier;
      } else {
        corps = {
          titre: f.titre.trim(),
          date_seance: f.date_seance,
          heure_debut: f.heure_debut,
          heure_fin: f.heure_fin,
          ...(f.lieu.trim() ? { lieu: f.lieu.trim() } : {}),
          ...(f.lien_visio.trim() ? { lien_visio: f.lien_visio.trim() } : {}),
          ...((rechercheIndispo ? f.id_formateur : formateur[0]?.id) ? { id_formateur: rechercheIndispo ? Number(f.id_formateur) : formateur[0].id } : {}),
          ...(f.id_categorie && !unique ? { id_categorie: Number(f.id_categorie) } : {}),
          notifier,
        };
      }
      const r = edition ? await formationsApi.modifier(edition.id, corps) : await formationsApi.creer(corps);
      const info = phraseNotification(r.notification);
      setAlerte(null);
      setSucces([r.message, info].filter(Boolean).join(' '));
      if (r.notification && r.notification.echecs > 0) setAlerte(`${r.notification.echecs} participant(s) n'ont pas reçu l'e-mail : prévenez-les autrement.`);
      setOuvert(null);
      charger();
    } catch (err) {
      setErreurForm(messageBackend(err));
    } finally {
      setEnvoi(false);
    }
  };

  const terminer = (message: string) => {
    setAlerte(null);
    setSucces(message);
    charger();
  };
  const demarrer = async (s: Seance) => {
    setActionEnCours(s.id);
    setSucces(null);
    setAlerte(null);
    try {
      terminer((await formationsApi.demarrer(s.id)).message);
    } catch (err) {
      setAlerte(messageBackend(err));
    } finally {
      setActionEnCours(null);
    }
  };
  const cloturer = async (s: Seance) => {
    setActionEnCours(s.id);
    setSucces(null);
    setAlerte(null);
    try {
      terminer((await formationsApi.cloturer(s.id)).message);
    } catch (err) {
      setAlerte(messageBackend(err));
    } finally {
      setActionEnCours(null);
    }
  };
  const rouvrir = async (s: Seance) => {
    setActionEnCours(s.id);
    setSucces(null);
    setAlerte(null);
    try {
      const r = await formationsApi.rouvrir(s.id);
      terminer([r.message, phraseNotification(r.notification)].filter(Boolean).join(' '));
    } catch (err) {
      setAlerte(messageBackend(err));
    } finally {
      setActionEnCours(null);
    }
  };
  const annuler = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aAnnuler) return;
    if (motif.trim().length < 3) {
      setErreurAnnulation('Indique le motif de l\'annulation (3 caractères au moins).');
      return;
    }
    setActionEnCours(aAnnuler.id);
    setErreurAnnulation(null);
    try {
      const r = await formationsApi.annuler(aAnnuler.id, motif.trim());
      const postes = r.postes_retires > 0 ? `${r.postes_retires} poste(s) de présence retiré(s).` : '';
      setAAnnuler(null);
      setMotif('');
      terminer([r.message, postes, phraseNotification(r.notification)].filter(Boolean).join(' '));
    } catch (err) {
      setErreurAnnulation(messageBackend(err));
    } finally {
      setActionEnCours(null);
    }
  };

  const pages = Math.max(1, Math.ceil(total / limite));
  const edition = ouvert?.edition ?? null;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          {categories?.length ? (
            <Select
              label="Catégorie"
              value={filtreCategorie}
              onChange={(e) => { setFiltreCategorie(e.target.value); setPage(1); }}
              options={[{ value: '', label: 'Toutes mes catégories' }, ...categories.map((c) => ({ value: String(c.id), label: titreCategorie(c.id) }))]}
            />
          ) : null}
          <Input label="Du" type="date" value={du} onChange={(e) => { setDu(e.target.value); setPage(1); }} />
          <Input label="Au" type="date" value={au} onChange={(e) => { setAu(e.target.value); setPage(1); }} />
        </div>
        {peutCreer ? (
          <Button onClick={ouvrirCreation}>Ajouter une séance</Button>
        ) : (
          <Badge variant="neutral">Consultation seule</Badge>
        )}
      </div>

      {succes && <div className="mb-3"><Succes message={succes} /></div>}
      {alerte && <div role="alert" className="mb-3 p-4 rounded-xl bg-[#FBEFD2] text-[#8A5A00] text-sm font-semibold">{alerte}</div>}
      {erreur && <div className="mb-3"><Erreur message={erreur} onRetry={charger} /></div>}
      {chargement && lignes.length === 0 && <Chargement />}

      {!(chargement && lignes.length === 0) && !erreur && (
        <div className="border-t border-[#ECECE7]">
          {visibles.length === 0 && (
            <p className="border-b border-[#ECECE7] py-[28px] text-[15px] font-medium text-[#7783A0]">Aucune séance.</p>
          )}
          {visibles.map((s) => (
            <div key={s.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECECE7] py-[18px]">
              <div className="min-w-0">
                <p className="text-[17px] font-black tracking-[-0.01em] text-[#0E1E4A]">
                  {s.titre}
                  {s.etat && (
                    <span className="ml-2 align-middle">
                      <Badge variant={VARIANTES_ETAT[s.etat]}>{LIBELLES_ETATS_SEANCE[s.etat]}</Badge>
                    </span>
                  )}
                </p>
                <p className="mt-1 text-[14px] font-medium text-[#7783A0]">
                  {dateFr(s.date_seance)} · {plageHoraire(s.heure_debut, s.heure_fin)}
                  {s.lieu ? ` · ${s.lieu}` : ''}
                </p>
                <p className="mt-0.5 text-[13px] font-medium text-[#8993AE]">
                  {(typeof s.categorie === 'string' ? s.categorie : s.categorie?.titre) ?? titreCategorie(s.id_categorie)}
                  {' · '}
                  {s.formateur ? `${s.formateur.prenom ?? ''} ${s.formateur.nom ?? ''}`.trim() : 'Formateur non désigné'}
                  {s.lien_visio && (
                    <>
                      {' · '}
                      <a href={s.lien_visio} target="_blank" rel="noopener noreferrer" className="font-bold text-[#2457D5] underline">Lien visio</a>
                    </>
                  )}
                </p>
                {s.etat === 'annulee' && s.motif_statut && (
                  <p className="mt-0.5 text-[13px] font-semibold text-[#C8372D]">Motif : {s.motif_statut}</p>
                )}
              </div>
              {peutCreer && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => ouvrirEdition(s)}>Modifier</Button>
                  {s.statut === 'annulee' || s.statut === 'cloturee' ? (
                    <Button variant="outline" size="sm" disabled={actionEnCours === s.id} onClick={() => rouvrir(s)}>Rouvrir</Button>
                  ) : (
                    <>
                      {s.statut === 'en_cours' ? (
                        <Button variant="outline" size="sm" disabled={actionEnCours === s.id} onClick={() => cloturer(s)}>Clôturer</Button>
                      ) : (
                        <Button size="sm" disabled={actionEnCours === s.id} onClick={() => demarrer(s)}>Démarrer</Button>
                      )}
                      <Button variant="outline" size="sm" onClick={() => { setAAnnuler(s); setMotif(''); setErreurAnnulation(null); }}>Annuler</Button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Pagination page={page} pages={pages} onPage={setPage} />

      <Modal isOpen={!!aAnnuler} onClose={() => setAAnnuler(null)} title="Annuler la séance">
        <form onSubmit={annuler} className="flex flex-col gap-4">
          <p className="text-sm font-medium text-[#34476B]">
            « {aAnnuler?.titre} » ne comptera plus dans l'assiduité, ses postes de présence à venir seront retirés et les participants seront prévenus par e-mail.
          </p>
          <Input label="Motif (transmis aux participants)" value={motif} onChange={(e) => setMotif(e.target.value)} maxLength={300} required />
          {erreurAnnulation && <Erreur message={erreurAnnulation} />}
          <Button type="submit" fullWidth disabled={actionEnCours !== null}>{actionEnCours !== null ? 'Annulation...' : 'Annuler la séance'}</Button>
        </form>
      </Modal>

      <Modal isOpen={!!ouvert && peutCreer} onClose={() => setOuvert(null)} title={edition ? 'Modifier la séance' : 'Ajouter une séance'}>
        <form onSubmit={enregistrer} className="space-y-3">
          {!edition && !unique && (
            choixCategories.length ? (
              <Select
                label="Catégorie"
                value={f.id_categorie}
                onChange={(e) => setF({ ...f, id_categorie: e.target.value })}
                required
                options={[{ value: '', label: 'Choisir une catégorie' }, ...choixCategories.map((c) => ({ value: String(c.id), label: titreCategorie(c.id) }))]}
              />
            ) : (
              <Input
                label="Numéro de la catégorie"
                type="number"
                min={1}
                value={f.id_categorie}
                onChange={(e) => setF({ ...f, id_categorie: e.target.value })}
                required
              />
            )
          )}
          <Input label="Titre" value={f.titre} onChange={(e) => setF({ ...f, titre: e.target.value })} required />
          <Input label="Date" type="date" value={f.date_seance} onChange={(e) => setF({ ...f, date_seance: e.target.value })} required />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Début" type="time" value={f.heure_debut} onChange={(e) => setF({ ...f, heure_debut: e.target.value })} required />
            <Input label="Fin" type="time" value={f.heure_fin} onChange={(e) => setF({ ...f, heure_fin: e.target.value })} required />
          </div>
          <Input label="Lieu (facultatif)" value={f.lieu} onChange={(e) => setF({ ...f, lieu: e.target.value })} />
          <Input label="Lien de visio (facultatif)" type="url" value={f.lien_visio} onChange={(e) => setF({ ...f, lien_visio: e.target.value })} />
          {rechercheIndispo ? (
            <Input
              label="Identifiant du formateur (facultatif)"
              type="number"
              min={1}
              value={f.id_formateur}
              onChange={(e) => setF({ ...f, id_formateur: e.target.value })}
              helper="La recherche par nom n'est pas disponible avec votre accès."
            />
          ) : (
            <ChoixPersonnes
              label="Formateur (facultatif)"
              placeholder="Rechercher un formateur par nom..."
              valeur={formateur}
              onChange={setFormateur}
              onErreur={(e) => { if (e instanceof ApiError && e.status === 403) setRechercheIndispo(true); }}
              chercher={async (q) => {
                // Liste reservee a ceux qui choisissent un formateur : le personnel (PCO) n'est pas necessaire.
                const r = await formationsApi.formateurs(q.length >= 2 ? q : undefined);
                return r.formateurs.map((f) => ({
                  id: f.id,
                  nom: `${f.prenom ?? ''} ${f.nom ?? ''}`.trim(),
                  detail: LIBELLES_ROLES.formateur ?? 'Formateur',
                }));
              }}
            />
          )}
          <label className="flex items-center gap-2 text-sm font-semibold text-[#0A1430]">
            <input type="checkbox" checked={notifier} onChange={(e) => setNotifier(e.target.checked)} className="h-4 w-4 accent-[#0A1430]" />
            Prévenir les participants
          </label>
          {erreurForm && <Erreur message={erreurForm} />}
          <Button type="submit" fullWidth disabled={envoi}>{envoi ? 'Enregistrement...' : 'Enregistrer'}</Button>
        </form>
      </Modal>
    </>
  );
}
