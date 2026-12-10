import React, { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../services/api';
import { messageBackend, useDroits } from '../../services/droits';
import {
  ContexteRepas, HoraireRepas, LigneScanner, LIBELLES_POSTE, LIBELLES_REPAS, Plage, scanApi, TypePoste,
} from '../../services/scan';
import { formationsApi } from '../../services/formations';
import { invaliderCache, invaliderFamille, useRessource } from '../../services/cache';
import { dateHeure, hhmm, versIso } from '../../lib/heures';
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
import ChoixPersonnes, { PersonneChoisie } from '../../components/admin/ChoixPersonnes';
import { LIBELLES_ROLES, personnelApi } from '../../services/personnel';

const LIMITE = 20;
const TYPES: TypePoste[] = ['entree', 'sortie', 'repas', 'materiel', 'presence_formation'];
const REPAS: ContexteRepas[] = ['petit_dejeuner', 'dejeuner', 'diner'];
type Onglet = 'scanners' | 'planning' | 'repas';

const nom = (p?: { nom?: string; prenom?: string }) => `${p?.prenom ?? ''} ${p?.nom ?? ''}`.trim();

function libellePoste(p: Plage): string {
  let t = LIBELLES_POSTE[p.type_poste] ?? p.type_poste;
  if (p.type_poste === 'repas' && p.contexte_repas) t += ` : ${LIBELLES_REPAS[p.contexte_repas] ?? p.contexte_repas}`;
  if (p.type_poste === 'presence_formation' && p.formation) t += ` : ${p.formation.titre}`;
  return t;
}

/** Postes de scan : scanners, planning des plages et horaires des repas. */
export default function PostesScan() {
  const { droits, chargement: chargementDroits } = useDroits();
  const [onglet, setOnglet] = useState<Onglet>('scanners');
  const [recherche, setRecherche] = useState('');
  const [succes, setSucces] = useState<string | null>(null);
  const [alerte, setAlerte] = useState<string | null>(null);

  // Scanners
  const [pageScanners, setPageScanners] = useState(1);

  // Planning
  const [pagePlages, setPagePlages] = useState(1);
  const [filtreType, setFiltreType] = useState('');
  const [filtreUser, setFiltreUser] = useState('');
  const [annulees, setAnnulees] = useState(false);

  // Création d'une plage
  const [ouvert, setOuvert] = useState(false);
  const [f, setF] = useState({ id_user: '', type_poste: 'entree' as TypePoste, contexte_repas: 'dejeuner' as ContexteRepas, id_seance: '', debut: '', fin: '' });
  const [envoi, setEnvoi] = useState(false);
  const [erreurForm, setErreurForm] = useState<string | null>(null);
  const [personnes, setPersonnes] = useState<PersonneChoisie[]>([]);
  const [echecs, setEchecs] = useState<string[]>([]);
  const [aAnnuler, setAAnnuler] = useState<Plage | null>(null);
  const [annulation, setAnnulation] = useState(false);

  // Horaires des repas
  const [erreurHorairesAction, setErreurHoraires] = useState<string | null>(null);
  const [enregistre, setEnregistre] = useState<string | null>(null);

  const peutGerer = droits?.scan_postes_gerer === true;
  const formations = useRessource(ouvert && f.type_poste === 'presence_formation' ? 'formations-postes' : null, () => formationsApi.lister({ limite: 100 }));

  // Les trois onglets gardent leurs donnees en memoire : un onglet deja vu s'affiche
  // tout de suite, puis se met a jour en arriere-plan.
  const qScan = recherche.trim();
  const scannersRes = useRessource(
    droits?.scan_postes_voir ? `scanners:${qScan.length >= 2 ? qScan : ''}:${pageScanners}` : null,
    () => scanApi.scanners({ q: qScan.length >= 2 ? qScan : undefined, page: pageScanners, limite: LIMITE }),
    20_000
  );
  const scanners: LigneScanner[] = scannersRes.donnees?.scanners ?? [];
  const totalScanners = scannersRes.donnees?.total ?? 0;
  const limiteScanners = scannersRes.donnees?.limite || LIMITE;
  const chargementScanners = scannersRes.chargement;

  const plagesRes = useRessource(
    droits?.scan_postes_voir && onglet === 'planning'
      ? `plages:${filtreUser}:${filtreType}:${annulees}:${pagePlages}`
      : null,
    () => {
      const id = Number(filtreUser);
      return scanApi.planning({
        id_user: filtreUser && Number.isInteger(id) ? id : undefined,
        type_poste: filtreType || undefined,
        annulees: annulees || undefined,
        page: pagePlages,
        limite: LIMITE,
      });
    },
    20_000
  );
  const plages: Plage[] = plagesRes.donnees?.plages ?? [];
  const totalPlages = plagesRes.donnees?.total ?? 0;
  const limitePlages = plagesRes.donnees?.limite || LIMITE;
  const chargementPlages = plagesRes.chargement;

  const horairesRes = useRessource(
    droits?.scan_postes_voir && onglet === 'repas' ? 'horaires-repas' : null,
    async () => {
      const r = await scanApi.horaires();
      const etat: Record<string, { debut: string; fin: string }> = {};
      for (const c of REPAS) {
        const h = r.horaires.find((x: HoraireRepas) => x.contexte === c);
        etat[c] = { debut: hhmm(h?.heure_debut), fin: hhmm(h?.heure_fin) };
      }
      return etat;
    },
    60_000
  );
  const chargementHoraires = horairesRes.chargement;
  // Les heures restent modifiables a l'ecran : on part de celles du serveur.
  const [horaires, setHoraires] = useState<Record<string, { debut: string; fin: string }>>(horairesRes.donnees ?? {});
  useEffect(() => {
    if (horairesRes.donnees) setHoraires(horairesRes.donnees);
  }, [horairesRes.donnees]);

  const refuse = [scannersRes.erreur, plagesRes.erreur].some((e) => e instanceof ApiError && e.status === 403);
  const messageListe = (e: unknown) => (e && !(e instanceof ApiError && e.status === 403) ? messageBackend(e) : null);
  const erreurScanners = messageListe(scannersRes.erreur);
  const erreurPlages = messageListe(plagesRes.erreur);
  const erreurHoraires = erreurHorairesAction ?? messageListe(horairesRes.erreur);

  const chargerScanners = useCallback(() => {
    invaliderFamille('postes');
    scannersRes.recharger();
  }, [scannersRes.recharger]);
  const chargerPlages = useCallback(() => {
    invaliderFamille('postes');
    plagesRes.recharger();
  }, [plagesRes.recharger]);
  const chargerHoraires = useCallback(() => {
    invaliderCache('horaires-repas');
    horairesRes.recharger();
  }, [horairesRes.recharger]);

  if (refuse) return <PageReservee />;
  if (chargementDroits || !droits) return <div className="p-6"><Chargement /></div>;

  const ouvrirCreation = (idUser?: number) => {
    const connu = idUser ? scanners.find((s) => s.personne.id === idUser) : undefined;
    setPersonnes(idUser ? [{ id: idUser, nom: connu ? nom(connu.personne) : `Personne ${idUser}` }] : []);
    setEchecs([]);
    setErreurForm(null);
    setOuvert(true);
  };

  const creer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (personnes.length === 0) {
      setErreurForm('Choisissez au moins une personne.');
      return;
    }
    setEnvoi(true);
    setErreurForm(null);
    setEchecs([]);
    // Une demande par personne : chacune est contrôlée par le serveur (conflit de poste, droit de scanner...)
    const reussies: number[] = [];
    const rates: { p: PersonneChoisie; message: string }[] = [];
    let dernierMessage = '';
    for (const p of personnes) {
      try {
        const r = await scanApi.creerPlage({
          id_user: p.id,
          type_poste: f.type_poste,
          debut: versIso(f.debut),
          fin: versIso(f.fin),
          ...(f.type_poste === 'repas' ? { contexte_repas: f.contexte_repas } : {}),
          ...(f.type_poste === 'presence_formation' ? { id_seance: Number(f.id_seance) } : {}),
        });
        dernierMessage = r.message;
        reussies.push(p.id);
      } catch (err) {
        rates.push({ p, message: messageBackend(err) });
      }
    }
    setEnvoi(false);
    if (reussies.length > 0) {
      chargerScanners();
      if (onglet === 'planning') chargerPlages();
    }
    if (rates.length === 0) {
      setAlerte(null);
      setSucces(reussies.length === 1 ? dernierMessage : `Postes attribués à ${reussies.length} personnes.`);
      setOuvert(false);
      return;
    }
    // Les personnes déjà traitées sortent de la sélection ; les autres restent pour corriger et réessayer
    setPersonnes(rates.map((x) => x.p));
    setEchecs(rates.map((x) => `${x.p.nom} : ${x.message}`));
    if (reussies.length > 0) setSucces(`Postes attribués à ${reussies.length} personne${reussies.length > 1 ? 's' : ''}.`);
  };

  const annuler = async () => {
    if (!aAnnuler) return;
    setAnnulation(true);
    try {
      const r = await scanApi.annulerPlage(aAnnuler.id);
      setAlerte(null);
      setSucces(r.message);
      chargerPlages();
      chargerScanners();
    } catch (err) {
      setSucces(null);
      setAlerte(messageBackend(err));
    } finally {
      setAnnulation(false);
      setAAnnuler(null);
    }
  };

  const enregistrerHoraire = async (c: ContexteRepas) => {
    setEnregistre(c);
    setErreurHoraires(null);
    try {
      const h = horaires[c];
      const r = await scanApi.definirHoraire({ contexte: c, heure_debut: h.debut, heure_fin: h.fin });
      setAlerte(null);
      setSucces(r.message);
    } catch (err) {
      setSucces(null);
      setErreurHoraires(messageBackend(err));
    } finally {
      setEnregistre(null);
    }
  };

  const onglets: { cle: Onglet; titre: string }[] = [
    { cle: 'scanners', titre: 'Scanners' },
    { cle: 'planning', titre: 'Planning' },
    { cle: 'repas', titre: 'Horaires des repas' },
  ];

  return (
    <CadreAdmin
      titre="Postes de scan"
      placeholder="Rechercher un scanner..."
      onRecherche={(v) => { setRecherche(v); setPageScanners(1); }}
      actions={
        peutGerer ? (
          <Button size="lg" onClick={() => ouvrirCreation()}>Ajouter une plage de poste</Button>
        ) : (
          <Badge variant="neutral">Consultation seule</Badge>
        )
      }
    >
      <p className="mt-3 text-sm text-slate-500">
        Les appareils prennent en compte un changement à leur prochaine mise à jour (quelques minutes, ou à la reconnexion).
      </p>

      <div role="tablist" className="mt-6 mb-6 flex flex-wrap gap-2">
        {onglets.map((o) => (
          <button
            key={o.cle}
            type="button"
            role="tab"
            aria-selected={onglet === o.cle}
            onClick={() => setOnglet(o.cle)}
            className={`min-h-[44px] rounded-full px-5 text-sm font-extrabold transition-colors ${
              onglet === o.cle ? 'bg-[#0E1E4A] text-white' : 'bg-[#F5F6FA] text-[#283657] hover:bg-[#E8ECF5]'
            }`}
          >
            {o.titre}
          </button>
        ))}
      </div>

      {succes && <div className="mb-3"><Succes message={succes} /></div>}
      {alerte && <div role="alert" className="mb-3 p-4 rounded-xl bg-[#FBEFD2] text-[#8A5A00] text-sm font-semibold">{alerte}</div>}

      {onglet === 'scanners' && (
        <>
          {erreurScanners && <div className="mb-3"><Erreur message={erreurScanners} onRetry={chargerScanners} /></div>}
          {chargementScanners && scanners.length === 0 && <Chargement />}
          {!(chargementScanners && scanners.length === 0) && !erreurScanners && (
            <div className="overflow-x-auto rounded-[22px] border border-slate-100 bg-white shadow-sm">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#F6F7FA] text-left text-[11px] font-black uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-3">Scanner</th>
                    <th className="px-4 py-3">Poste actuel</th>
                    <th className="px-4 py-3">Prochaines plages</th>
                    {peutGerer && <th className="px-4 py-3" />}
                  </tr>
                </thead>
                <tbody>
                  {scanners.length === 0 && (
                    <tr><td colSpan={peutGerer ? 4 : 3} className="px-4 py-8 text-center text-slate-400">Aucun scanner.</td></tr>
                  )}
                  {scanners.map((s) => (
                    <tr key={s.personne.id} className="border-t border-slate-100 align-top">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#0A1430]">{nom(s.personne)}</div>
                        <div className="text-xs text-slate-400">{s.personne.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        {s.poste_actuel ? (
                          <div>
                            <Badge variant="green">{libellePoste(s.poste_actuel)}</Badge>
                            <div className="mt-1 text-xs text-slate-400">jusqu'à {dateHeure(s.poste_actuel.fin)}</div>
                          </div>
                        ) : (
                          <Badge variant="neutral">Aucun</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {s.prochaines_plages.length === 0 && <span className="text-slate-400">Aucune</span>}
                        {s.prochaines_plages.map((p) => (
                          <div key={p.id}>{libellePoste(p)} · {dateHeure(p.debut)} – {dateHeure(p.fin)}</div>
                        ))}
                      </td>
                      {peutGerer && (
                        <td className="px-4 py-3 text-right">
                          <Button variant="outline" size="sm" onClick={() => ouvrirCreation(s.personne.id)}>Ajouter un poste</Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={pageScanners} pages={Math.max(1, Math.ceil(totalScanners / limiteScanners))} onPage={setPageScanners} />
        </>
      )}

      {onglet === 'planning' && (
        <>
          <section className="mb-6 rounded-[22px] border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
            <div className="grid gap-4 md:grid-cols-3">
              <Select
                label="Type de poste"
                value={filtreType}
                onChange={(e) => { setFiltreType(e.target.value); setPagePlages(1); }}
                options={[{ value: '', label: 'Tous les postes' }, ...TYPES.map((t) => ({ value: t, label: LIBELLES_POSTE[t] }))]}
              />
              <Input
                label="Identifiant de la personne"
                type="number"
                min={1}
                value={filtreUser}
                onChange={(e) => { setFiltreUser(e.target.value); setPagePlages(1); }}
              />
              <label className="flex items-end gap-2 pb-3 text-sm font-semibold text-[#0A1430]">
                <input
                  type="checkbox"
                  checked={annulees}
                  onChange={(e) => { setAnnulees(e.target.checked); setPagePlages(1); }}
                  className="h-4 w-4 accent-[#0A1430]"
                />
                Afficher les plages annulées
              </label>
            </div>
          </section>

          {erreurPlages && <div className="mb-3"><Erreur message={erreurPlages} onRetry={chargerPlages} /></div>}
          {chargementPlages && plages.length === 0 && <Chargement />}
          {!(chargementPlages && plages.length === 0) && !erreurPlages && (
            <div className="overflow-x-auto rounded-[22px] border border-slate-100 bg-white shadow-sm">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#F6F7FA] text-left text-[11px] font-black uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-3">Personne</th>
                    <th className="px-4 py-3">Poste</th>
                    <th className="px-4 py-3">Plage</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {plages.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">Aucune plage.</td></tr>
                  )}
                  {plages.map((p) => (
                    <tr key={p.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-bold text-[#0A1430]">{nom(p.personne)}</td>
                      <td className="px-4 py-3">{libellePoste(p)}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{dateHeure(p.debut)} – {dateHeure(p.fin)}</td>
                      <td className="px-4 py-3 text-right">
                        {p.annule_le ? (
                          <Badge variant="red">Annulée</Badge>
                        ) : (
                          peutGerer && <Button variant="outline" size="sm" onClick={() => setAAnnuler(p)}>Annuler</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={pagePlages} pages={Math.max(1, Math.ceil(totalPlages / limitePlages))} onPage={setPagePlages} />
        </>
      )}

      {onglet === 'repas' && (
        <>
          {erreurHoraires && <div className="mb-3"><Erreur message={erreurHoraires} onRetry={chargerHoraires} /></div>}
          {chargementHoraires && Object.keys(horaires).length === 0 && <Chargement />}
          {Object.keys(horaires).length > 0 && (
            <section className="rounded-[22px] border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
              <p className="mb-4 text-sm text-slate-500">Heures d'Abidjan. Un repas ne peut être scanné que dans ces horaires.</p>
              <div className="space-y-4">
                {REPAS.map((c) => (
                  <div key={c} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                    <div className="pb-3 font-extrabold text-[#0A1430]">{LIBELLES_REPAS[c]}</div>
                    <Input
                      label="Début"
                      type="time"
                      value={horaires[c]?.debut ?? ''}
                      disabled={!peutGerer}
                      onChange={(e) => setHoraires({ ...horaires, [c]: { ...horaires[c], debut: e.target.value } })}
                    />
                    <Input
                      label="Fin"
                      type="time"
                      value={horaires[c]?.fin ?? ''}
                      disabled={!peutGerer}
                      onChange={(e) => setHoraires({ ...horaires, [c]: { ...horaires[c], fin: e.target.value } })}
                    />
                    {peutGerer && (
                      <Button
                        variant="outline"
                        disabled={enregistre === c || !horaires[c]?.debut || !horaires[c]?.fin}
                        onClick={() => enregistrerHoraire(c)}
                      >
                        {enregistre === c ? 'Enregistrement...' : 'Enregistrer'}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <Modal isOpen={ouvert && peutGerer} onClose={() => setOuvert(false)} title="Ajouter une plage de poste">
        <form onSubmit={creer} className="space-y-3">
          <ChoixPersonnes
            multiple
            label="Personnes"
            valeur={personnes}
            onChange={setPersonnes}
            placeholder="Rechercher par nom..."
            chercher={async (q) => {
              const liste = new Map<number, PersonneChoisie>();
              const r = await scanApi.scanners({ q: q.length >= 2 ? q : undefined, page: 1, limite: 100 });
              for (const l of r.scanners) liste.set(l.personne.id, { id: l.personne.id, nom: nom(l.personne), detail: 'Bénévole scanner' });
              // Les responsables (PCO, catégorie, comité technique) peuvent aussi avoir un poste
              if (droits.personnel_gerer && q.length >= 2) {
                try {
                  const p = await personnelApi.lister({ q, actif: true, limite: 50 });
                  for (const l of p.personnel) {
                    if (['pco', 'resp_categorie', 'super_user'].includes(l.role) && !liste.has(l.personne.id)) {
                      liste.set(l.personne.id, { id: l.personne.id, nom: nom(l.personne), detail: LIBELLES_ROLES[l.role] ?? l.role });
                    }
                  }
                } catch {
                  /* la recherche du personnel est facultative */
                }
              }
              return [...liste.values()];
            }}
          />
          <Select
            label="Type de poste"
            value={f.type_poste}
            onChange={(e) => setF({ ...f, type_poste: e.target.value as TypePoste })}
            options={TYPES.map((t) => ({ value: t, label: LIBELLES_POSTE[t] }))}
          />
          {f.type_poste === 'repas' && (
            <Select
              label="Repas"
              value={f.contexte_repas}
              onChange={(e) => setF({ ...f, contexte_repas: e.target.value as ContexteRepas })}
              options={REPAS.map((c) => ({ value: c, label: LIBELLES_REPAS[c] }))}
            />
          )}
          {f.type_poste === 'presence_formation' && (
            formations.erreur ? (
              <Erreur message={messageBackend(formations.erreur)} onRetry={formations.recharger} />
            ) : (
              <Select
                label="Séance de formation"
                value={f.id_seance}
                onChange={(e) => setF({ ...f, id_seance: e.target.value })}
                required
                options={[
                  { value: '', label: formations.donnees ? 'Choisir une séance' : 'Chargement...' },
                  ...(formations.donnees?.formations ?? []).map((s) => ({ value: String(s.id), label: `${s.titre} (${s.date_seance})` })),
                ]}
              />
            )
          )}
          <Input label="Début" type="datetime-local" value={f.debut} onChange={(e) => setF({ ...f, debut: e.target.value })} helper="Heure d'Abidjan." required />
          <Input label="Fin" type="datetime-local" value={f.fin} onChange={(e) => setF({ ...f, fin: e.target.value })} helper="Une plage dure 24 h au plus." required />
          {erreurForm && <Erreur message={erreurForm} />}
          {echecs.length > 0 && (
            <div role="alert" className="rounded-xl bg-[#FBEFD2] p-3 text-xs font-semibold text-[#8A5A00] space-y-1">
              <p>Ces personnes n'ont pas reçu de poste :</p>
              {echecs.map((m) => <p key={m}>{m}</p>)}
            </div>
          )}
          <Button type="submit" fullWidth disabled={envoi}>{envoi ? 'Enregistrement...' : personnes.length > 1 ? `Attribuer à ${personnes.length} personnes` : 'Enregistrer'}</Button>
        </form>
      </Modal>

      <Confirmation
        ouverte={!!aAnnuler}
        titre="Annuler cette plage ?"
        libelle="Annuler la plage"
        danger
        enCours={annulation}
        onAnnuler={() => setAAnnuler(null)}
        onConfirmer={annuler}
      >
        {aAnnuler && (
          <p>
            <b>{nom(aAnnuler.personne)}</b> ne tiendra plus le poste « {libellePoste(aAnnuler)} » du {dateHeure(aAnnuler.debut)} au {dateHeure(aAnnuler.fin)}.
          </p>
        )}
      </Confirmation>
    </CadreAdmin>
  );
}
