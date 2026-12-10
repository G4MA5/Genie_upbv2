import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ApiError } from '../../services/api';
import { messageBackend, useDroits } from '../../services/droits';
import { invaliderCache, useRessource } from '../../services/cache';
import { BilanEquipe, BilanType, materielApi, QuantitePar, TypeMateriel } from '../../services/materiel';
import { useCategories } from '../../services/categories';
import { Chargement, Erreur, Succes } from '../../components/ui/EtatRequete';
import { PageReservee } from '../../components/admin/GardeAdmin';
import CadreAdmin from '../../components/admin/CadreAdmin';
import { Pagination, usePagination } from '../../components/ui/Pagination';
import { Confirmation } from '../../components/ui/Confirmation';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';

const LIBELLES_QUANTITE: Record<QuantitePar, string> = { equipe: 'Un par équipe', membre: 'Un par membre' };

/** Matériel : types d'éléments, QR à imprimer et bilan des remises et retours. */
export default function MaterielAdmin() {
  const { droits, chargement: chargementDroits } = useDroits();
  const { categories, titre: titreCategorie } = useCategories(!!droits?.materiel_voir);

  const [recherche, setRecherche] = useState('');
  const [succes, setSucces] = useState<string | null>(null);
  const [alerte, setAlerte] = useState<string | null>(null);

  const [ouvert, setOuvert] = useState(false);
  const [f, setF] = useState({ nom: '', description: '', id_categorie: '', quantite_par: 'equipe' as QuantitePar, stock_initial: '' });
  const [envoi, setEnvoi] = useState(false);
  const [erreurForm, setErreurForm] = useState<string | null>(null);

  const [aChanger, setAChanger] = useState<{ type: TypeMateriel; activer: boolean } | null>(null);
  const [changement, setChangement] = useState(false);

  // QR
  const [qr, setQr] = useState<{ type: TypeMateriel; url: string | null; erreur: string | null } | null>(null);

  // Détail par équipe
  const [detail, setDetail] = useState<{ type: BilanType; equipes: BilanEquipe[] | null; erreur: string | null } | null>(null);

  // Types et bilan gardes en memoire : la page se reaffiche tout de suite.
  const liste = useRessource(
    droits?.materiel_voir ? 'materiel' : null,
    async () => {
      const [t, b] = await Promise.all([materielApi.types(), materielApi.bilan()]);
      return { types: t.types, bilan: b.types };
    },
    20_000
  );
  const types: TypeMateriel[] = liste.donnees?.types ?? [];
  const bilan: BilanType[] = liste.donnees?.bilan ?? [];
  const chargement = liste.chargement;
  const refuse = liste.erreur instanceof ApiError && liste.erreur.status === 403;
  const erreur = liste.erreur && !refuse ? messageBackend(liste.erreur) : null;
  const charger = useCallback(() => {
    invaliderCache('materiel');
    liste.recharger();
  }, [liste.recharger]);

  // Libère l'adresse locale du QR à la fermeture
  useEffect(() => {
    const url = qr?.url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [qr?.url]);

  const q = recherche.trim().toLowerCase();
  const filtres = types.filter((t) => !q || t.nom.toLowerCase().includes(q));
  const pagination = usePagination(filtres, q);

  if (refuse) return <PageReservee />;
  if (chargementDroits || !droits) return <div className="p-6"><Chargement /></div>;

  const peutGerer = droits.materiel_gerer === true;
  const aRemplacerTotal = bilan.reduce((n, b) => n + b.a_remplacer, 0);

  const creer = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnvoi(true);
    setErreurForm(null);
    try {
      const r = await materielApi.creer({
        nom: f.nom.trim(),
        stock_initial: Number(f.stock_initial),
        quantite_par: f.quantite_par,
        ...(f.description.trim() ? { description: f.description.trim() } : {}),
        ...(f.id_categorie ? { id_categorie: Number(f.id_categorie) } : {}),
      });
      setAlerte(null);
      setSucces(r.message);
      setOuvert(false);
      setF({ nom: '', description: '', id_categorie: '', quantite_par: 'equipe', stock_initial: '' });
      charger();
    } catch (err) {
      setErreurForm(messageBackend(err));
    } finally {
      setEnvoi(false);
    }
  };

  const changer = async () => {
    if (!aChanger) return;
    setChangement(true);
    try {
      const r = aChanger.activer ? await materielApi.reactiver(aChanger.type.id) : await materielApi.desactiver(aChanger.type.id);
      setAlerte(null);
      setSucces(r.message);
      charger();
    } catch (err) {
      setSucces(null);
      setAlerte(messageBackend(err));
    } finally {
      setChangement(false);
      setAChanger(null);
    }
  };

  const ouvrirQr = async (t: TypeMateriel) => {
    setQr({ type: t, url: null, erreur: null });
    try {
      const blob = await materielApi.qr(t.id);
      setQr({ type: t, url: URL.createObjectURL(blob), erreur: null });
    } catch (err) {
      setQr({ type: t, url: null, erreur: messageBackend(err) });
    }
  };

  const imprimer = () => {
    if (!qr?.url) return;
    const fenetre = window.open('', '_blank', 'width=480,height=640');
    if (!fenetre) {
      setAlerte("Impossible d'ouvrir la fenêtre d'impression. Autorisez les fenêtres pour ce site ou téléchargez le QR.");
      return;
    }
    const titre = qr.type.nom.replace(/[<>&"]/g, '');
    fenetre.document.write(
      `<html><head><title>${titre}</title></head><body style="font-family:sans-serif;text-align:center;margin:24px">` +
        `<h2>${titre}</h2><img id="q" src="${qr.url}" style="width:320px;height:320px" /></body></html>`
    );
    fenetre.document.close();
    const img = fenetre.document.getElementById('q') as HTMLImageElement | null;
    const lancer = () => { fenetre.focus(); fenetre.print(); };
    if (img && !img.complete) img.onload = lancer;
    else lancer();
  };

  const ouvrirDetail = async (b: BilanType) => {
    setDetail({ type: b, equipes: null, erreur: null });
    try {
      const r = await materielApi.bilan(b.id_type);
      setDetail({ type: b, equipes: r.equipes ?? [], erreur: null });
    } catch (err) {
      setDetail({ type: b, equipes: null, erreur: messageBackend(err) });
    }
  };

  return (
    <CadreAdmin
      titre="Matériel"
      placeholder="Rechercher un type de matériel..."
      onRecherche={setRecherche}
      actions={
        peutGerer ? (
          <Button size="lg" onClick={() => { setOuvert(true); setErreurForm(null); }}>Ajouter un type de matériel</Button>
        ) : (
          <Badge variant="neutral">Consultation seule</Badge>
        )
      }
    >
      {succes && <div className="mt-6"><Succes message={succes} /></div>}
      {alerte && <div role="alert" className="mt-6 p-4 rounded-xl bg-[#FBEFD2] text-[#8A5A00] text-sm font-semibold">{alerte}</div>}
      {erreur && <div className="mt-6"><Erreur message={erreur} onRetry={charger} /></div>}
      {chargement && types.length === 0 && <Chargement />}

      {aRemplacerTotal > 0 && (
        <div role="alert" className="mt-6 flex items-start gap-3 rounded-2xl bg-[#FBE6E3] p-4 text-sm font-bold text-[#B4281F]">
          <AlertTriangle size={20} className="mt-0.5 shrink-0" />
          <span>{aRemplacerTotal} élément{aRemplacerTotal > 1 ? 's' : ''} défectueux à remplacer.</span>
        </div>
      )}

      {!erreur && !(chargement && types.length === 0) && (
        <>
          <h2 className="mt-8 mb-3 text-xl font-black">Types de matériel</h2>
          <div className="overflow-x-auto rounded-[22px] border border-slate-100 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F6F7FA] text-left text-[11px] font-black uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Matériel</th>
                  <th className="px-4 py-3">Quantité</th>
                  <th className="px-4 py-3">Stock disponible</th>
                  <th className="px-4 py-3">Défectueux</th>
                  <th className="px-4 py-3">État</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {pagination.visibles.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Aucun type de matériel.</td></tr>
                )}
                {pagination.visibles.map((t) => (
                  <tr key={t.id} className="border-t border-slate-100 align-top">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0A1430]">{t.nom}</div>
                      <div className="text-xs text-slate-400">
                        {[t.description, t.id_categorie != null ? titreCategorie(t.id_categorie) : null].filter(Boolean).join(' · ')}
                      </div>
                    </td>
                    <td className="px-4 py-3">{LIBELLES_QUANTITE[t.quantite_par] ?? t.quantite_par}</td>
                    <td className="px-4 py-3">
                      {t.stock_disponible == null ? (
                        <span className="text-slate-400">Non suivi</span>
                      ) : (
                        <>
                          <Badge variant={t.stock_disponible === 0 ? 'red' : 'green'}>{t.stock_disponible} disponible{t.stock_disponible > 1 ? 's' : ''}</Badge>
                          <div className="mt-1 text-xs text-slate-400">
                            sur {t.stock_initial}{t.sorti != null ? ` · ${t.sorti} chez les équipes` : ''}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {t.a_remplacer > 0 ? <Badge variant="red">{t.a_remplacer} à remplacer</Badge> : t.defectueux > 0 ? <Badge variant="amber">{t.defectueux} remplacé(s)</Badge> : <span className="text-slate-400">0</span>}
                    </td>
                    <td className="px-4 py-3">{t.actif ? <Badge variant="green">Actif</Badge> : <Badge variant="neutral">Désactivé</Badge>}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => ouvrirQr(t)}>QR</Button>
                        {peutGerer && (
                          <Button variant="outline" size="sm" onClick={() => setAChanger({ type: t, activer: !t.actif })}>
                            {t.actif ? 'Désactiver' : 'Réactiver'}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={pagination.page} pages={pagination.pages} onPage={pagination.allerPage} />

          <h2 className="mt-8 mb-3 text-xl font-black">Bilan</h2>
          <div className="overflow-x-auto rounded-[22px] border border-slate-100 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F6F7FA] text-left text-[11px] font-black uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Matériel</th>
                  <th className="px-4 py-3">Défectueux rendus</th>
                  <th className="px-4 py-3">Remplacés</th>
                  <th className="px-4 py-3">À remplacer</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {bilan.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Rien à afficher pour le moment.</td></tr>
                )}
                {bilan.map((b) => (
                  <tr key={b.id_type} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-bold text-[#0A1430]">{b.nom}</td>
                    <td className="px-4 py-3">{b.defectueux}</td>
                    <td className="px-4 py-3">{b.remplaces}</td>
                    <td className="px-4 py-3">
                      {b.a_remplacer > 0 ? <Badge variant="red">{b.a_remplacer}</Badge> : <Badge variant="green">0</Badge>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" size="sm" onClick={() => ouvrirDetail(b)}>Détail par équipe</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal isOpen={ouvert && peutGerer} onClose={() => setOuvert(false)} title="Ajouter un type de matériel">
        <form onSubmit={creer} className="space-y-3">
          <Input label="Nom" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} maxLength={100} required />
          <Input label="Description (facultatif)" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={500} />
          <Input
            label="Stock de départ"
            type="number"
            min={0}
            max={1000000}
            step={1}
            value={f.stock_initial}
            onChange={(e) => setF({ ...f, stock_initial: e.target.value })}
            helper="Nombre d'exemplaires disponibles au départ."
            required
          />
          <Select
            label="Quantité"
            value={f.quantite_par}
            onChange={(e) => setF({ ...f, quantite_par: e.target.value as QuantitePar })}
            options={[{ value: 'equipe', label: LIBELLES_QUANTITE.equipe }, { value: 'membre', label: LIBELLES_QUANTITE.membre }]}
          />
          {categories?.length ? (
            <Select
              label="Catégorie (facultatif)"
              value={f.id_categorie}
              onChange={(e) => setF({ ...f, id_categorie: e.target.value })}
              options={[{ value: '', label: 'Toutes les catégories' }, ...categories.map((c) => ({ value: String(c.id), label: titreCategorie(c.id) }))]}
            />
          ) : (
            <Input
              label="Numéro de catégorie (facultatif)"
              type="number"
              min={1}
              value={f.id_categorie}
              onChange={(e) => setF({ ...f, id_categorie: e.target.value })}
              helper="Laissez vide pour toutes les catégories."
            />
          )}
          {erreurForm && <Erreur message={erreurForm} />}
          <Button type="submit" fullWidth disabled={envoi}>{envoi ? 'Enregistrement...' : 'Enregistrer'}</Button>
        </form>
      </Modal>

      <Modal isOpen={!!qr} onClose={() => setQr(null)} title={qr ? `QR : ${qr.type.nom}` : ''}>
        {qr && (
          <div className="space-y-4 text-center">
            {qr.erreur && <Erreur message={qr.erreur} onRetry={() => ouvrirQr(qr.type)} />}
            {!qr.erreur && !qr.url && <Chargement />}
            {qr.url && <img src={qr.url} alt={`QR du matériel ${qr.type.nom}`} className="mx-auto h-64 w-64" />}
            {qr.url && (
              <div className="flex gap-2">
                <a
                  href={qr.url}
                  download={`qr-${qr.type.nom.replace(/[^\w-]+/g, '-')}.png`}
                  className="inline-flex flex-1 items-center justify-center rounded-xl border-2 border-[#0A1430] px-5 py-2.5 text-sm font-bold text-[#0A1430] hover:bg-[#0A1430] hover:text-white"
                >
                  Télécharger
                </a>
                <Button fullWidth onClick={imprimer}>Imprimer</Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal isOpen={!!detail} onClose={() => setDetail(null)} title={detail ? `Bilan : ${detail.type.nom}` : ''}>
        {detail && (
          <div className="space-y-3">
            {detail.erreur && <Erreur message={detail.erreur} onRetry={() => ouvrirDetail(detail.type)} />}
            {!detail.erreur && !detail.equipes && <Chargement />}
            {detail.equipes && detail.equipes.length === 0 && <p className="text-sm text-slate-500">Aucune remise pour ce matériel.</p>}
            {detail.equipes && detail.equipes.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[11px] font-black uppercase tracking-wide text-slate-500">
                      <th className="py-2 pr-3">Équipe</th><th className="py-2 pr-3">Remis</th><th className="py-2 pr-3">Bon</th><th className="py-2 pr-3">Défect.</th><th className="py-2">Remplacés</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.equipes.map((e) => (
                      <tr key={e.id_equipe} className="border-t border-slate-100">
                        <td className="py-2 pr-3 font-bold">{e.nom_equipe ?? `Équipe ${e.id_equipe}`}</td>
                        <td className="py-2 pr-3">{e.remis}</td>
                        <td className="py-2 pr-3">{e.rendus_bon}</td>
                        <td className="py-2 pr-3">{e.rendus_defectueux > e.remplaces ? <Badge variant="red">{e.rendus_defectueux}</Badge> : e.rendus_defectueux}</td>
                        <td className="py-2">{e.remplaces}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Confirmation
        ouverte={!!aChanger}
        titre={aChanger?.activer ? 'Réactiver ce matériel ?' : 'Désactiver ce matériel ?'}
        libelle={aChanger?.activer ? 'Réactiver' : 'Désactiver'}
        danger={!aChanger?.activer}
        enCours={changement}
        onAnnuler={() => setAChanger(null)}
        onConfirmer={changer}
      >
        {aChanger && (
          <p>
            <b>{aChanger.type.nom}</b>{' '}
            {aChanger.activer ? 'pourra de nouveau être remis et repris.' : 'ne pourra plus être remis ni repris tant qu\'il est désactivé.'}
          </p>
        )}
      </Confirmation>
    </CadreAdmin>
  );
}
