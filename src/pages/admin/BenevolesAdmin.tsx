import React, { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../services/api';
import { messageBackend, useDroits } from '../../services/droits';
import { invaliderFamille, useRessource } from '../../services/cache';
import { benevolesApi, LIBELLES_STATUT, LigneDemande } from '../../services/benevoles';
import { dateHeure, versIso } from '../../lib/heures';
import { Chargement, Erreur, Succes, formaterDate } from '../../components/ui/EtatRequete';
import { PageReservee } from '../../components/admin/GardeAdmin';
import CadreAdmin from '../../components/admin/CadreAdmin';
import { Pagination } from '../../components/ui/Pagination';
import { Confirmation } from '../../components/ui/Confirmation';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';

const LIMITE = 20;
type Decision = { type: 'accepter' | 'refuser'; ligne: LigneDemande };

const enCoursDeTraitement = (l: LigneDemande) => l.statut === 'en_attente' || l.statut === 'rencontre_demandee';
const nomComplet = (l: LigneDemande) => `${l.personne.prenom ?? ''} ${l.personne.nom ?? ''}`.trim();
const LIBELLES_GENRE: Record<string, string> = { M: 'Homme', F: 'Femme', H: 'Homme' };

/** Candidatures de bénévoles : consultation, convocation à une rencontre, acceptation et refus. */
export default function BenevolesAdmin() {
  const { droits, chargement: chargementDroits } = useDroits();

  const [page, setPage] = useState(1);
  const [statut, setStatut] = useState('');
  const [recherche, setRecherche] = useState('');
  const [succes, setSucces] = useState<string | null>(null);
  const [alerte, setAlerte] = useState<string | null>(null);

  // Candidats cochés pour une convocation groupée, et candidat seul
  const [coches, setCoches] = useState<number[]>([]);
  const [convocation, setConvocation] = useState<number[] | null>(null);
  const [f, setF] = useState({ date_heure: '', lieu: '', note: '' });
  const [envoi, setEnvoi] = useState(false);
  const [erreurForm, setErreurForm] = useState<string | null>(null);

  // Accepter / refuser
  const [decision, setDecision] = useState<Decision | null>(null);
  const [motif, setMotif] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreurDecision, setErreurDecision] = useState<string | null>(null);

  // Liste gardee en memoire par filtre : une page deja vue s'affiche tout de suite.
  const q = recherche.trim();
  const cleListe = droits?.benevoles_voir_demandes ? `benevoles:${statut}:${q.length >= 2 ? q : ''}:${page}` : null;
  const liste = useRessource(
    cleListe,
    () => benevolesApi.lister({ statut: statut || undefined, q: q.length >= 2 ? q : undefined, page, limite: LIMITE }),
    20_000
  );
  const lignes: LigneDemande[] = liste.donnees?.demandes ?? [];
  const total = liste.donnees?.total ?? 0;
  const chargement = liste.chargement;
  const refuse = liste.erreur instanceof ApiError && liste.erreur.status === 403;
  const erreur = liste.erreur && !refuse ? messageBackend(liste.erreur) : null;
  const charger = useCallback(() => {
    invaliderFamille('personnes');
    liste.recharger();
  }, [liste.recharger]);

  // Les cases cochees ne gardent que les demandes encore en cours.
  useEffect(() => {
    const demandes = liste.donnees?.demandes;
    if (demandes) setCoches((c) => c.filter((id) => demandes.some((d) => d.id === id && enCoursDeTraitement(d))));
  }, [liste.donnees]);

  if (refuse) return <PageReservee />;
  if (chargementDroits || !droits) return <div className="p-6"><Chargement /></div>;

  const peutDecider = droits.benevoles_decider === true;
  const pages = Math.max(1, Math.ceil(total / LIMITE));
  const variante = (s: string) => (s === 'acceptee' ? 'green' : s === 'refusee' ? 'red' : s === 'rencontre_demandee' ? 'amber' : 'blue');

  const basculer = (id: number) => setCoches((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const cochables = lignes.filter(enCoursDeTraitement);
  const toutesCochees = cochables.length > 0 && cochables.every((l) => coches.includes(l.id));

  const ouvrirConvocation = (ids: number[]) => {
    setConvocation(ids);
    setErreurForm(null);
  };

  const convoquer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convocation) return;
    setEnvoi(true);
    setErreurForm(null);
    try {
      const corps = { date_heure: versIso(f.date_heure), lieu: f.lieu.trim(), ...(f.note.trim() ? { note: f.note.trim() } : {}) };
      const r = convocation.length === 1
        ? await benevolesApi.rencontre(convocation[0], corps)
        : await benevolesApi.convoquer({ ids_demandes: convocation, ...corps });
      const sansEmail = r.ids_demandes_sans_email ?? [];
      setSucces(null);
      setAlerte(null);
      if (sansEmail.length) {
        const noms = lignes.filter((l) => sansEmail.includes(l.id)).map(nomComplet);
        setAlerte(`${r.message ?? 'Rencontre créée.'} E-MAIL NON ENVOYÉ à : ${noms.length ? noms.join(', ') : `${sansEmail.length} candidat(s)`}. Prévenez-les autrement.`);
      } else {
        setSucces(r.message ?? 'Rencontre créée.');
      }
      setConvocation(null);
      setF({ date_heure: '', lieu: '', note: '' });
      setCoches([]);
      charger();
    } catch (err) {
      setErreurForm(messageBackend(err));
    } finally {
      setEnvoi(false);
    }
  };

  const decider = async () => {
    if (!decision) return;
    setEnCours(true);
    setErreurDecision(null);
    try {
      const id = decision.ligne.id;
      const r = decision.type === 'accepter' ? await benevolesApi.accepter(id) : await benevolesApi.refuser(id, motif.trim() || undefined);
      setAlerte(null);
      setSucces(r.message ?? (decision.type === 'accepter' ? 'Demande acceptée.' : 'Demande refusée.'));
      setDecision(null);
      setMotif('');
      if (statut !== 'toutes' && lignes.length === 1 && page > 1) setPage(page - 1);
      else charger();
    } catch (err) {
      setErreurDecision(messageBackend(err));
    } finally {
      setEnCours(false);
    }
  };

  const genre = (g?: string) => (g ? LIBELLES_GENRE[g.toUpperCase()] ?? g : '');

  return (
    <CadreAdmin
      titre="Candidatures"
      placeholder="Rechercher par nom ou e-mail..."
      onRecherche={(v) => { setRecherche(v); setPage(1); }}
      actions={
        peutDecider ? (
          <Button size="lg" disabled={coches.length === 0} onClick={() => ouvrirConvocation(coches)}>
            Convoquer à une rencontre{coches.length > 0 ? ` (${coches.length})` : ''}
          </Button>
        ) : (
          <Badge variant="neutral">Consultation seule</Badge>
        )
      }
    >
      <section className="mt-[27px] mb-6 rounded-[22px] border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <Select
            label="Statut"
            value={statut}
            onChange={(e) => { setStatut(e.target.value); setPage(1); setCoches([]); }}
            options={[
              { value: '', label: 'En cours' },
              { value: 'en_attente', label: LIBELLES_STATUT.en_attente },
              { value: 'rencontre_demandee', label: LIBELLES_STATUT.rencontre_demandee },
              { value: 'acceptee', label: LIBELLES_STATUT.acceptee },
              { value: 'refusee', label: LIBELLES_STATUT.refusee },
              { value: 'toutes', label: 'Toutes' },
            ]}
          />
          {peutDecider && cochables.length > 0 && (
            <label className="flex items-end gap-2 pb-3 text-sm font-semibold text-[#0A1430]">
              <input
                type="checkbox"
                checked={toutesCochees}
                onChange={() => setCoches(toutesCochees ? [] : cochables.map((l) => l.id))}
                className="h-4 w-4 accent-[#0A1430]"
              />
              Tout sélectionner sur cette page
            </label>
          )}
        </div>
      </section>

      {succes && <div className="mb-3"><Succes message={succes} /></div>}
      {alerte && <div role="alert" className="mb-3 p-4 rounded-xl bg-[#FBEFD2] text-[#8A5A00] text-sm font-semibold">{alerte}</div>}
      {erreur && <div className="mb-3"><Erreur message={erreur} onRetry={charger} /></div>}
      {chargement && lignes.length === 0 && <Chargement />}

      {!(chargement && lignes.length === 0) && !erreur && (
        <div className="space-y-3">
          {lignes.length === 0 && (
            <div className="p-8 text-center text-slate-400 bg-white rounded-2xl border border-slate-100">Aucune demande.</div>
          )}
          {lignes.map((l) => {
            const p = l.personne;
            const actives = enCoursDeTraitement(l);
            return (
              <div key={l.id} className="bg-white rounded-2xl border border-slate-100 p-4 space-y-2 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    {peutDecider && actives && (
                      <input
                        type="checkbox"
                        aria-label={`Sélectionner ${nomComplet(l)}`}
                        checked={coches.includes(l.id)}
                        onChange={() => basculer(l.id)}
                        className="mt-1.5 h-4 w-4 shrink-0 accent-[#0A1430]"
                      />
                    )}
                    <div>
                      <div className="font-extrabold text-[#0A1430]">{nomComplet(l)}</div>
                      <div className="text-xs text-slate-500">
                        {[p.matricule, p.filiere, p.niveau, genre(p.genre), p.numero, p.email].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  </div>
                  <Badge variant={variante(l.statut)}>{LIBELLES_STATUT[l.statut]}</Badge>
                </div>
                {l.message && <p className="text-sm text-slate-600 italic">« {l.message} »</p>}
                <p className="text-xs text-slate-400">
                  Déposée le {formaterDate(l.cree_le)}
                  {l.decide_le && ` · décidée le ${formaterDate(l.decide_le)}`}
                </p>
                {l.rencontre && (
                  <p className="text-xs font-semibold text-[#8A5A00]">
                    Rencontre : {dateHeure(l.rencontre.date_heure)} · {l.rencontre.lieu}
                  </p>
                )}
                {l.motif_refus && <p className="text-xs text-[#B4281F] font-semibold">Motif : {l.motif_refus}</p>}
                {peutDecider && actives && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button variant="outline" size="sm" onClick={() => ouvrirConvocation([l.id])}>Convoquer à une rencontre</Button>
                    <Button size="sm" onClick={() => { setDecision({ type: 'accepter', ligne: l }); setErreurDecision(null); }}>Accepter</Button>
                    <Button variant="danger" size="sm" onClick={() => { setDecision({ type: 'refuser', ligne: l }); setMotif(''); setErreurDecision(null); }}>Refuser</Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Pagination page={page} pages={pages} onPage={setPage} />

      <Modal isOpen={convocation !== null && peutDecider} onClose={() => setConvocation(null)} title="Convoquer à une rencontre">
        <form onSubmit={convoquer} className="space-y-3">
          <p className="text-sm text-slate-600">
            {convocation && convocation.length > 1
              ? `${convocation.length} candidats recevront la même convocation par e-mail.`
              : 'Le candidat recevra la convocation par e-mail.'}
          </p>
          <Input
            label="Date et heure"
            type="datetime-local"
            value={f.date_heure}
            onChange={(e) => setF({ ...f, date_heure: e.target.value })}
            helper="Heure d'Abidjan."
            required
          />
          <Input label="Lieu" value={f.lieu} onChange={(e) => setF({ ...f, lieu: e.target.value })} maxLength={200} required />
          <Input label="Note (facultatif)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={1000} />
          {erreurForm && <Erreur message={erreurForm} />}
          <Button type="submit" fullWidth disabled={envoi}>{envoi ? 'Envoi...' : 'Envoyer la convocation'}</Button>
        </form>
      </Modal>

      <Confirmation
        ouverte={!!decision}
        titre={decision?.type === 'accepter' ? 'Accepter cette candidature ?' : 'Refuser cette candidature ?'}
        libelle={decision?.type === 'accepter' ? 'Accepter' : 'Refuser'}
        danger={decision?.type === 'refuser'}
        enCours={enCours}
        onAnnuler={() => setDecision(null)}
        onConfirmer={decider}
      >
        {decision && (
          <div className="space-y-3">
            <p>
              Candidat : <b>{nomComplet(decision.ligne)}</b>
              {decision.type === 'accepter' && ' deviendra bénévole et recevra son badge par e-mail.'}
              {decision.type === 'refuser' && ' sera prévenu par e-mail.'}
            </p>
            {decision.type === 'refuser' && (
              <Input label="Motif (facultatif)" value={motif} onChange={(e) => setMotif(e.target.value)} maxLength={500} />
            )}
            {erreurDecision && <Erreur message={erreurDecision} />}
          </div>
        )}
      </Confirmation>
    </CadreAdmin>
  );
}
