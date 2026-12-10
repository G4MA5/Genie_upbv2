import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ApiError } from '../../services/api';
import { messageBackend, useDroits } from '../../services/droits';
import {
  CommissionDisposition, Disposition, dispositionsApi, LIBELLES_COMMISSION_DISPOSITION, LIBELLES_DISPOSITION,
  LigneBenevole, RoleDisposition,
} from '../../services/dispositions';
import { suiviApi } from '../../services/suivi';
import { invaliderFamille, useRessource } from '../../services/cache';
import { libelleCategorie } from '../../services/donneesAdmin';
import { Chargement, Erreur, Succes } from '../../components/ui/EtatRequete';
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
const ROLES: RoleDisposition[] = ['securite', 'repas', 'categorie', 'scanner'];
const COMMISSIONS: CommissionDisposition[] = ['securite', 'technique', 'logistique', 'communication'];
const nom = (l: LigneBenevole) => `${l.personne.prenom ?? ''} ${l.personne.nom ?? ''}`.trim();

/** Mise à disposition des bénévoles : sécurité, repas, catégorie ou scanner. */
export default function BenevolesDisposition() {
  const { droits, chargement: chargementDroits } = useDroits();

  const [page, setPage] = useState(1);
  const [filtre, setFiltre] = useState('');
  const [recherche, setRecherche] = useState('');
  const [succes, setSucces] = useState<string | null>(null);
  const [alerte, setAlerte] = useState<string | null>(null);

  // Les catégories (identifiant et titre) viennent du suivi des équipes, quand le droit le permet.
  const suivi = useRessource(droits?.benevoles_repartir ? 'suivi' : null, () => suiviApi.equipes());
  const categories = suivi.donnees?.categories ?? null;
  const titreCategorie = (id: number | null) =>
    id == null ? '' : categories?.find((c) => c.id === id)?.titre ? libelleCategorie(categories.find((c) => c.id === id)!.titre) : `catégorie ${id}`;

  const [cible, setCible] = useState<LigneBenevole | null>(null);
  const [f, setF] = useState({ role: 'securite' as RoleDisposition, commission: 'securite', id_categorie: '' });
  const [envoi, setEnvoi] = useState(false);
  const [erreurForm, setErreurForm] = useState<string | null>(null);

  const [aRetirer, setARetirer] = useState<{ ligne: LigneBenevole; d: Disposition } | null>(null);
  const [retrait, setRetrait] = useState(false);

  // Liste gardee en memoire par filtre : une page deja vue s'affiche tout de suite.
  const q = recherche.trim();
  const cleListe = droits?.benevoles_voir ? `dispositions:${filtre}:${q.length >= 2 ? q : ''}:${page}` : null;
  const liste = useRessource(
    cleListe,
    () => dispositionsApi.lister({ q: q.length >= 2 ? q : undefined, disposition: filtre || undefined, page, limite: LIMITE }),
    20_000
  );
  const lignes: LigneBenevole[] = liste.donnees?.benevoles ?? [];
  const total = liste.donnees?.total ?? 0;
  const chargement = liste.chargement;
  const refuse = liste.erreur instanceof ApiError && liste.erreur.status === 403;
  const erreur = liste.erreur && !refuse ? messageBackend(liste.erreur) : null;
  const charger = useCallback(() => {
    invaliderFamille('postes');
    liste.recharger();
  }, [liste.recharger]);

  if (refuse) return <PageReservee />;
  if (chargementDroits || !droits) return <div className="p-6"><Chargement /></div>;

  const peutRepartir = droits.benevoles_repartir === true;
  const pages = Math.max(1, Math.ceil(total / LIMITE));

  const libelle = (d: Disposition) => {
    const base = LIBELLES_DISPOSITION[d.role] ?? d.role;
    if (d.role === 'categorie') return `${base} : ${titreCategorie(d.id_categorie)}`;
    if (d.commission) return `${base} : ${LIBELLES_COMMISSION_DISPOSITION[d.commission] ?? d.commission}`;
    return base;
  };

  const ajouter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cible) return;
    setEnvoi(true);
    setErreurForm(null);
    try {
      const corps =
        f.role === 'categorie'
          ? { role: f.role, id_categorie: Number(f.id_categorie) }
          : { role: f.role, commission: f.commission };
      const r = await dispositionsApi.ajouter(cible.personne.id, corps);
      setAlerte(null);
      setSucces(r.message);
      setCible(null);
      charger();
    } catch (err) {
      setErreurForm(messageBackend(err));
    } finally {
      setEnvoi(false);
    }
  };

  const retirer = async () => {
    if (!aRetirer) return;
    setRetrait(true);
    try {
      const r = await dispositionsApi.retirer(aRetirer.d.id);
      setAlerte(null);
      setSucces(r.message);
      charger();
    } catch (err) {
      setSucces(null);
      setAlerte(messageBackend(err));
    } finally {
      setRetrait(false);
      setARetirer(null);
    }
  };

  const ouvrirAjout = (l: LigneBenevole) => {
    setCible(l);
    setF({ role: 'securite', commission: 'securite', id_categorie: '' });
    setErreurForm(null);
  };

  return (
    <CadreAdmin
      titre="Bénévoles"
      placeholder="Rechercher par nom ou e-mail..."
      onRecherche={(v) => { setRecherche(v); setPage(1); }}
      actions={!peutRepartir ? <Badge variant="neutral">Consultation seule</Badge> : undefined}
    >
      <section className="mt-[27px] mb-6 rounded-[22px] border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <Select
            label="Mise à disposition"
            value={filtre}
            onChange={(e) => { setFiltre(e.target.value); setPage(1); }}
            options={[
              { value: '', label: 'Tous les bénévoles' },
              { value: 'sans', label: 'Sans mise à disposition' },
              ...ROLES.map((r) => ({ value: r, label: LIBELLES_DISPOSITION[r] })),
            ]}
          />
        </div>
      </section>

      {succes && <div className="mb-3"><Succes message={succes} /></div>}
      {alerte && <div role="alert" className="mb-3 p-4 rounded-xl bg-[#FBEFD2] text-[#8A5A00] text-sm font-semibold">{alerte}</div>}
      {erreur && <div className="mb-3"><Erreur message={erreur} onRetry={charger} /></div>}
      {chargement && lignes.length === 0 && <Chargement />}

      {!(chargement && lignes.length === 0) && !erreur && (
        <div className="overflow-x-auto rounded-[22px] border border-slate-100 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F6F7FA] text-left text-[11px] font-black uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Bénévole</th>
                <th className="px-4 py-3">Mises à disposition</th>
                {peutRepartir && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody>
              {lignes.length === 0 && (
                <tr><td colSpan={peutRepartir ? 3 : 2} className="px-4 py-8 text-center text-slate-400">Aucun bénévole.</td></tr>
              )}
              {lignes.map((l) => (
                <tr key={l.personne.id} className="border-t border-slate-100 align-top">
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#0A1430]">{nom(l)}</div>
                    <div className="text-xs text-slate-400">{[l.personne.email, l.personne.numero].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td className="px-4 py-3">
                    {l.dispositions.length === 0 ? (
                      <Badge variant="neutral">Aucune</Badge>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {l.dispositions.map((d) => (
                          <span key={d.id} className="inline-flex items-center gap-1">
                            <Badge variant={d.role === 'scanner' ? 'green' : 'blue'}>{libelle(d)}</Badge>
                            {peutRepartir && (
                              <button
                                type="button"
                                aria-label={`Retirer ${libelle(d)} à ${nom(l)}`}
                                onClick={() => setARetirer({ ligne: l, d })}
                                className="rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-[#B4281F]"
                              >
                                <X size={14} />
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  {peutRepartir && (
                    <td className="px-4 py-3 text-right">
                      <Button variant="outline" size="sm" onClick={() => ouvrirAjout(l)}>Mettre à disposition</Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={page} pages={pages} onPage={setPage} />

      <Modal isOpen={!!cible && peutRepartir} onClose={() => setCible(null)} title="Mettre à disposition">
        {cible && (
          <form onSubmit={ajouter} className="space-y-3">
            <p className="text-sm text-slate-600"><b>{nom(cible)}</b></p>
            <Select
              label="Rôle"
              value={f.role}
              onChange={(e) => setF({ ...f, role: e.target.value as RoleDisposition })}
              options={ROLES.map((r) => ({ value: r, label: LIBELLES_DISPOSITION[r] }))}
            />
            {f.role !== 'categorie' && (
              <Select
                label="Commission"
                value={f.commission}
                onChange={(e) => setF({ ...f, commission: e.target.value })}
                options={COMMISSIONS.map((c) => ({ value: c, label: LIBELLES_COMMISSION_DISPOSITION[c] }))}
              />
            )}
            {f.role === 'categorie' &&
              (categories?.length ? (
                <Select
                  label="Catégorie"
                  value={f.id_categorie}
                  onChange={(e) => setF({ ...f, id_categorie: e.target.value })}
                  required
                  options={[
                    { value: '', label: 'Choisir une catégorie' },
                    ...categories.map((c) => ({ value: String(c.id), label: libelleCategorie(c.titre) })),
                  ]}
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
              ))}
            {erreurForm && <Erreur message={erreurForm} />}
            <Button type="submit" fullWidth disabled={envoi}>{envoi ? 'Enregistrement...' : 'Enregistrer'}</Button>
          </form>
        )}
      </Modal>

      <Confirmation
        ouverte={!!aRetirer}
        titre="Retirer cette mise à disposition ?"
        libelle="Retirer"
        danger
        enCours={retrait}
        onAnnuler={() => setARetirer(null)}
        onConfirmer={retirer}
      >
        {aRetirer && (
          <div className="space-y-2">
            <p>
              <b>{libelle(aRetirer.d)}</b> sera retiré pour <b>{nom(aRetirer.ligne)}</b>.
            </p>
            {aRetirer.d.role === 'scanner' && (
              <p className="text-[#8A5A00] font-semibold">
                Si c'est son dernier moyen de scanner, ses postes à venir seront annulés.
              </p>
            )}
          </div>
        )}
      </Confirmation>
    </CadreAdmin>
  );
}
