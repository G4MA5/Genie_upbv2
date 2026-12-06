import React, { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../services/api';
import { messageBackend, useDroits } from '../../services/droits';
import { suiviApi } from '../../services/suivi';
import { PageReservee } from '../../components/admin/GardeAdmin';
import {
  COMMISSIONS, LIBELLES_COMMISSIONS, LIBELLES_ROLES, LignePersonnel, personnelApi, ROLES_COMITE, ROLES_PERSONNEL,
} from '../../services/personnel';
import { Chargement, Erreur, Succes } from '../../components/ui/EtatRequete';
import EnteteResponsable from '../../components/admin/EnteteResponsable';
import { useRessource } from '../../services/cache';
import { Confirmation } from '../../components/ui/Confirmation';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';

const LIMITE = 20;
const ROLES_SANS_COMPTE_POSSIBLE = ['formateur', 'encadreur', 'jure', 'partenaire'];
const ROLES_CATEGORIE_OBLIGATOIRE = ['resp_categorie'];
const ROLES_CATEGORIE_FACULTATIVE = ['jure', 'formateur', 'encadreur'];

/** Administration du personnel : liste, creation, desactivation, reactivation et droit de modification. */
export default function PersonnelAdmin() {
  const { droits, chargement: chargementDroits } = useDroits();

  // Liste
  const [lignes, setLignes] = useState<LignePersonnel[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [role, setRole] = useState('');
  const [recherche, setRecherche] = useState('');
  const [actif, setActif] = useState(true);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [alerte, setAlerte] = useState<string | null>(null);
  const [refuse, setRefuse] = useState(false);

  // Categories (identifiant et titre) fournies par le suivi des equipes
  const suivi = useRessource(droits?.personnel_gerer ? 'suivi' : null, () => suiviApi.equipes());
  const categories = suivi.donnees?.categories ?? null;
  const erreurCategories = suivi.erreur ? messageBackend(suivi.erreur) : null;
  const chargerCategories = suivi.recharger;

  // La recherche part apres une courte pause dans la saisie
  const [rechercheEnvoyee, setRechercheEnvoyee] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setRechercheEnvoyee(recherche), 350);
    return () => window.clearTimeout(t);
  }, [recherche]);

  // Formulaire de creation
  const [ouvert, setOuvert] = useState(false);
  const [f, setF] = useState({
    nom: '', prenom: '', email: '', numero: '', role: 'jure', id_categorie: '', commission: 'logistique', avec_compte: true,
  });
  const [envoi, setEnvoi] = useState(false);
  const [erreurForm, setErreurForm] = useState<string | null>(null);

  // Confirmation de desactivation
  const [aDesactiver, setADesactiver] = useState<LignePersonnel | null>(null);
  const [aReactiver, setAReactiver] = useState<LignePersonnel | null>(null);
  const [etatEnCours, setEtatEnCours] = useState(false);

  // Confirmation du droit de modification
  const [aDesigner, setADesigner] = useState<LignePersonnel | null>(null);
  const [designation, setDesignation] = useState(false);

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur(null);
    try {
      const q = rechercheEnvoyee.trim();
      const r = await personnelApi.lister({
        role: role || undefined,
        q: q.length >= 2 ? q : undefined,
        actif,
        page,
        limite: LIMITE,
      });
      setLignes(r.personnel);
      setTotal(r.total);
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) setRefuse(true);
      else setErreur(messageBackend(e));
    } finally {
      setChargement(false);
    }
  }, [role, rechercheEnvoyee, actif, page]);

  useEffect(() => {
    if (droits?.personnel_gerer) charger();
  }, [droits, charger]);

  if (refuse) return <PageReservee />;
  if (chargementDroits || !droits) return <div className="p-6"><Chargement /></div>;

  const titreCategorie = (id: number) => categories?.find((c) => c.id === id)?.titre ?? `catégorie ${id}`;

  const optionsRole = ROLES_PERSONNEL.filter((r) => r !== 'super_user' || droits.creer_comite_technique).map((r) => ({
    value: r, label: LIBELLES_ROLES[r],
  }));

  const creer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreurForm(null);
    setSucces(null);
    setAlerte(null);
    setEnvoi(true);
    try {
      const corps: Record<string, unknown> = {
        nom: f.nom.trim(), prenom: f.prenom.trim(), email: f.email.trim(), role: f.role,
      };
      if (f.numero.trim()) corps.numero = f.numero.trim();
      if (f.id_categorie && (ROLES_CATEGORIE_OBLIGATOIRE.includes(f.role) || ROLES_CATEGORIE_FACULTATIVE.includes(f.role))) {
        corps.id_categorie = Number(f.id_categorie);
      }
      if (f.role === 'resp_commission') corps.commission = f.commission;
      if (ROLES_SANS_COMPTE_POSSIBLE.includes(f.role)) corps.avec_compte = f.avec_compte;
      const r = await personnelApi.creer(corps);
      setOuvert(false);
      const echecs: string[] = [];
      if (!r.email_envoye) echecs.push('E-mail du badge non envoyé.');
      if (r.identifiants_envoyes === false) {
        echecs.push('IDENTIFIANTS NON ENVOYÉS : la personne doit utiliser « Mot de passe oublié » pour accéder à son compte.');
      }
      if (echecs.length) setAlerte(`${echecs.join(' ')} ${r.message}`);
      else setSucces(r.message);
      setF((v) => ({ ...v, nom: '', prenom: '', email: '', numero: '', id_categorie: '' }));
      setPage(1);
      charger();
    } catch (err) {
      setErreurForm(messageBackend(err));
    } finally {
      setEnvoi(false);
    }
  };

  const changerEtat = async (l: LignePersonnel, activer: boolean) => {
    setErreur(null);
    setSucces(null);
    setAlerte(null);
    setEtatEnCours(true);
    try {
      const r = activer ? await personnelApi.reactiver(l.id_role) : await personnelApi.desactiver(l.id_role);
      setSucces(r.message);
      // La ligne quitte la liste filtree : on ne reste pas sur une page devenue vide.
      if (lignes.length === 1 && page > 1) setPage(page - 1);
      else charger();
    } catch (err) {
      setAlerte(messageBackend(err));
    } finally {
      setEtatEnCours(false);
      setADesactiver(null);
      setAReactiver(null);
    }
  };

  const changerDroit = async (l: LignePersonnel) => {
    setErreur(null);
    setSucces(null);
    setAlerte(null);
    setDesignation(true);
    try {
      const r = await personnelApi.droitModification(l.id_role, !l.peut_modifier);
      setSucces(r.message);
    } catch (err) {
      setAlerte(messageBackend(err));
    } finally {
      setDesignation(false);
      setADesigner(null);
      charger();
    }
  };

  // Confort d'affichage : le serveur recontrole chaque droit
  const peutModifier = droits.personnel_modifier === true;
  const peutAttribuer = droits.attribuer_modification === true;
  const colonnes = peutModifier ? 5 : 4;

  const pages = Math.max(1, Math.ceil(total / LIMITE));
  const catObligatoire = ROLES_CATEGORIE_OBLIGATOIRE.includes(f.role);
  const catFacultative = ROLES_CATEGORIE_FACULTATIVE.includes(f.role);

  return (
    <div className="min-h-full bg-white px-4 pb-12 pt-5 font-sans text-[#0E1E4A] sm:px-7 lg:px-[38px] lg:pt-[31px]">
      <EnteteResponsable
        recherche={recherche}
        onRecherche={(v) => { setRecherche(v); setPage(1); }}
        placeholder="Rechercher par nom ou e-mail..."
      />

      <main className="mx-auto mt-[58px] w-full max-w-[1550px] lg:mt-[62px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[32px] font-black leading-[1.16] tracking-[-0.035em] text-[#0E1E4A] sm:text-[40px] lg:text-[46px]">Personnel</h1>
        {peutModifier ? (
          <button
            type="button"
            onClick={() => { setOuvert(true); setErreurForm(null); }}
            className="min-h-[52px] rounded-full bg-[#0E1E4A] px-[28px] text-[16px] font-extrabold text-white transition-colors hover:bg-[#1D3573]"
          >
            Ajouter du personnel
          </button>
        ) : (
          <Badge variant="neutral">Consultation seule</Badge>
        )}
      </div>

      <section className="mt-[27px] mb-6 rounded-[22px] border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <Select
            label="Rôle"
            value={role}
            onChange={(e) => { setRole(e.target.value); setPage(1); }}
            options={[{ value: '', label: 'Tous les rôles' }, ...ROLES_PERSONNEL.map((r) => ({ value: r, label: LIBELLES_ROLES[r] }))]}
          />
          <Select
            label="État"
            value={actif ? 'actif' : 'inactif'}
            onChange={(e) => { setActif(e.target.value === 'actif'); setPage(1); }}
            options={[{ value: 'actif', label: 'Actifs' }, { value: 'inactif', label: 'Désactivés' }]}
          />
        </div>
      </section>

      {succes && <div className="mb-3"><Succes message={succes} /></div>}
      {alerte && (
        <div role="alert" className="mb-3 p-4 rounded-xl bg-[#FBEFD2] text-[#8A5A00] text-sm font-semibold">{alerte}</div>
      )}
      {erreur && <div className="mb-3"><Erreur message={erreur} onRetry={charger} /></div>}
      {chargement && lignes.length === 0 && <Chargement />}

      {!(chargement && lignes.length === 0) && !erreur && (
        <div className="overflow-x-auto rounded-[22px] border border-slate-100 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F6F7FA] text-left text-[11px] font-black uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Personne</th>
                <th className="px-4 py-3">Rôle</th>
                <th className="px-4 py-3">Peut modifier</th>
                <th className="px-4 py-3">Badge</th>
                {peutModifier && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody>
              {lignes.length === 0 && (
                <tr><td colSpan={colonnes} className="px-4 py-8 text-center text-slate-400">Aucun résultat.</td></tr>
              )}
              {lignes.map((l) => (
                <tr key={l.id_role} className="border-t border-slate-100">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0A1430]">{l.personne.prenom} {l.personne.nom}</div>
                    <div className="text-xs text-slate-400">{l.personne.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    {LIBELLES_ROLES[l.role] ?? l.role}
                    {l.commission && <span className="text-xs text-slate-400"> · {LIBELLES_COMMISSIONS[l.commission] ?? l.commission}</span>}
                    {l.id_categorie != null && <span className="text-xs text-slate-400"> · {titreCategorie(l.id_categorie)}</span>}
                  </td>
                  <td className="px-4 py-3">
                    {l.role === 'super_user' && 'Toujours'}
                    {ROLES_COMITE.includes(l.role) && (
                      <div className="flex items-center gap-2">
                        {peutAttribuer && l.actif && (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={l.peut_modifier}
                            aria-label={`Peut modifier : ${l.personne.prenom} ${l.personne.nom}`}
                            onClick={() => setADesigner(l)}
                            className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${l.peut_modifier ? 'bg-[#0E1E4A]' : 'bg-slate-300'}`}
                          >
                            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all ${l.peut_modifier ? 'left-[22px]' : 'left-0.5'}`} />
                          </button>
                        )}
                        <span>{l.peut_modifier ? 'Oui' : 'Non'}</span>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {l.badge_actif ? <Badge variant="green">Actif</Badge> : <Badge variant="neutral">Aucun badge actif</Badge>}
                  </td>
                  {peutModifier && (
                    <td className="px-4 py-3 text-right">
                      {l.actif ? (
                        <Button variant="outline" size="sm" onClick={() => setADesactiver(l)}>Désactiver</Button>
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => setAReactiver(l)}>Réactiver</Button>
                      )}
                    </td>
                  )}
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

      <Modal isOpen={ouvert && peutModifier} onClose={() => setOuvert(false)} title="Ajouter du personnel">
        <form onSubmit={creer} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Nom" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} required />
            <Input label="Prénom" value={f.prenom} onChange={(e) => setF({ ...f, prenom: e.target.value })} required />
          </div>
          <Input label="E-mail" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
          <Input label="Téléphone" type="tel" value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value })} />
          <Select label="Rôle" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} options={optionsRole} />
          {(catObligatoire || catFacultative) && (
            erreurCategories ? (
              <Erreur message={erreurCategories} onRetry={chargerCategories} />
            ) : categories === null ? (
              <Chargement texte="Chargement des catégories..." />
            ) : (
              <Select
                label={catObligatoire ? 'Catégorie' : 'Catégorie (facultatif)'}
                value={f.id_categorie}
                onChange={(e) => setF({ ...f, id_categorie: e.target.value })}
                required={catObligatoire}
                options={[
                  { value: '', label: catObligatoire ? 'Choisir une catégorie' : 'Aucune' },
                  ...categories.map((c) => ({ value: String(c.id), label: c.titre })),
                ]}
              />
            )
          )}
          {f.role === 'resp_commission' && (
            <Select
              label="Commission"
              value={f.commission}
              onChange={(e) => setF({ ...f, commission: e.target.value })}
              options={COMMISSIONS.map((c) => ({ value: c, label: LIBELLES_COMMISSIONS[c] }))}
            />
          )}
          {ROLES_SANS_COMPTE_POSSIBLE.includes(f.role) && (
            <label className="flex items-center gap-2 text-sm font-semibold text-[#0A1430]">
              <input
                type="checkbox"
                checked={f.avec_compte}
                onChange={(e) => setF({ ...f, avec_compte: e.target.checked })}
                className="h-4 w-4 accent-[#0A1430]"
              />
              Créer un compte de connexion
            </label>
          )}
          {erreurForm && <Erreur message={erreurForm} />}
          <Button type="submit" fullWidth disabled={envoi || (catObligatoire && !categories?.length)}>{envoi ? 'Création...' : 'Créer'}</Button>
        </form>
      </Modal>

      <Modal isOpen={!!aDesigner} onClose={() => setADesigner(null)} title={aDesigner?.peut_modifier ? 'Retirer le droit de modifier ?' : 'Donner le droit de modifier ?'}>
        {aDesigner && (
          <div className="space-y-4">
            <p>
              <b>{aDesigner.personne.prenom} {aDesigner.personne.nom}</b> ({LIBELLES_ROLES[aDesigner.role] ?? aDesigner.role}){' '}
              {aDesigner.peut_modifier ? 'ne pourra plus que consulter.' : 'pourra modifier, et plus seulement consulter.'}
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" fullWidth onClick={() => setADesigner(null)}>Annuler</Button>
              <Button fullWidth disabled={designation} onClick={() => changerDroit(aDesigner)}>
                {designation ? 'Enregistrement...' : 'Confirmer'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={!!aDesactiver} onClose={() => setADesactiver(null)} title="Désactiver ce rôle ?">
        {aDesactiver && (
          <div className="space-y-4">
            <p>
              Le rôle <b>{LIBELLES_ROLES[aDesactiver.role] ?? aDesactiver.role}</b> de{' '}
              <b>{aDesactiver.personne.prenom} {aDesactiver.personne.nom}</b> sera désactivé. Son badge n'est pas modifié.
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" fullWidth onClick={() => setADesactiver(null)}>Annuler</Button>
              <Button variant="danger" fullWidth disabled={etatEnCours} onClick={() => changerEtat(aDesactiver, false)}>
                {etatEnCours ? 'En cours...' : 'Désactiver'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Confirmation
        ouverte={!!aReactiver}
        titre="Réactiver ce rôle ?"
        libelle="Réactiver"
        enCours={etatEnCours}
        onAnnuler={() => setAReactiver(null)}
        onConfirmer={() => { if (aReactiver) changerEtat(aReactiver, true); }}
      >
        {aReactiver && (
          <p>
            Le rôle <b>{LIBELLES_ROLES[aReactiver.role] ?? aReactiver.role}</b> de{' '}
            <b>{aReactiver.personne.prenom} {aReactiver.personne.nom}</b> sera de nouveau actif. Le droit de modifier n'est pas rendu automatiquement.
          </p>
        )}
      </Confirmation>
    </div>
  );
}
