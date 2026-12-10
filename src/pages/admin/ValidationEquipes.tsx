
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  Users,
  CheckCircle2,
  Clock3,
  AlertCircle,
  XCircle,
  ArrowRight,
  X,
  Filter,
  Check,
} from "lucide-react";

import { PageLoader } from "../../components/ui/PageLoader";
import { Erreur } from "../../components/ui/EtatRequete";
import { Pagination, usePagination } from "../../components/ui/Pagination";
import { messageBackend } from "../../services/droits";
import { DecisionEquipe, estIncompleteAvecPlaces, EtatEquipe } from "../../services/suivi";
import { ModaleDecision } from "../../components/admin/ModaleDecision";
import {
  chefDe,
  dateCourte,
  libelleCategorie,
  useAlerteQuota,
  useDecisionEquipe,
  useSuivi,
} from "../../services/donneesAdmin";

// TYPES

type Statut =
  | "En attente de validation"
  | "Liste d’attente"
  | "Validée"
  | "Brouillon"
  | "Rejetée";

interface Equipe {
  id: number;
  nom: string;
  categorie: string;
  filiere: string;
  chef: string;
  idCategorie: number;
  membres: number;
  minimum: number | null;
  date: string;
  statut: Statut;
  incompleteAvecPlaces: boolean;
}

const statutParEtat: Record<EtatEquipe, Statut> = {
  brouillon: "Brouillon",
  soumise: "En attente de validation",
  attente: "Liste d’attente",
  validee: "Validée",
  refusee: "Rejetée",
};

const filtresStatut = [
  "Toutes",
  "En attente de validation",
  "Liste d’attente",
  "Validée",
  "Brouillon",
  "Rejetée",
] as const;

type FiltreStatut = (typeof filtresStatut)[number];

// STYLES DES STATUTS

const statutStyles: Record<Statut, string> = {
  "En attente de validation":
    "bg-orange-50 text-orange-700 border-orange-200",
  "Liste d’attente":
    "bg-amber-50 text-amber-800 border-amber-300",
  "Validée":
    "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Brouillon":
    "bg-yellow-50 text-yellow-700 border-yellow-200",
  "Rejetée":
    "bg-red-50 text-red-700 border-red-200",
};

const categorieStyles: Record<string, string> = {
  Technologie: "bg-orange-50 text-orange-600",
  Innovation: "bg-purple-50 text-purple-700",
  Économie: "bg-green-50 text-green-700",
  Droit: "bg-rose-50 text-rose-700",
};

// COMPOSANT

export default function ValidationEquipes() {
  const suivi = useSuivi();

  const equipes: Equipe[] = suivi.equipes.map((e) => {
    const chef = chefDe(e);
    return {
      id: e.id,
      nom: e.nom,
      categorie: libelleCategorie(e.categorie.titre),
      filiere: chef?.filiere ?? "Non renseignée",
      chef: chef ? `${chef.prenom} ${chef.nom}` : "Non renseigné",
      idCategorie: e.categorie.id,
      membres: e.nombre_membres,
      minimum: e.min_membres,
      date: dateCourte(e.soumise_le) || "Non soumise",
      statut: statutParEtat[e.etat],
      incompleteAvecPlaces: estIncompleteAvecPlaces(e),
    };
  });

  const compteurs = suivi.donnees?.categories ?? [];
  const conditionsConnues = suivi.donnees?.conditions_disponibles === true;
  const categories = ["Toutes", ...compteurs.map((c) => libelleCategorie(c.titre))];

  const [recherche, setRecherche] = useState("");
  const [statut, setStatut] = useState<FiltreStatut>("Toutes");
  const [categorie, setCategorie] = useState("Toutes");
  const [placesLibres, setPlacesLibres] = useState(false);

  const [decision, setDecision] = useState<{ equipe: Equipe; action: DecisionEquipe } | null>(null);
  const { peutDecider, decider, enCours } = useDecisionEquipe(suivi.recharger);
  const alerteQuota = useAlerteQuota();

  const [motif, setMotif] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; message: string } | null>(null);

  // STATISTIQUES

  const total = equipes.length;

  const enAttente = equipes.filter(
    (e) => e.statut === "En attente de validation"
  ).length;

  const validees = equipes.filter(
    (e) => e.statut === "Validée"
  ).length;

  const brouillons = equipes.filter(
    (e) => e.statut === "Brouillon"
  ).length;

  // FILTRAGE

  const equipesFiltrees = equipes.filter((equipe) => {
    const rechercheOK =
      `${equipe.nom} ${equipe.chef} ${equipe.filiere}`
        .toLocaleLowerCase("fr")
        .includes(recherche.toLocaleLowerCase("fr")) ||
      suivi.equipes
        .find((e) => e.id === equipe.id)!
        .membres.some((m) =>
          `${m.prenom} ${m.nom} ${m.matricule ?? ""}`
            .toLocaleLowerCase("fr")
            .includes(recherche.toLocaleLowerCase("fr"))
        );

    const statutOK =
      statut === "Toutes" || equipe.statut === statut;

    const categorieOK =
      categorie === "Toutes" ||
      equipe.categorie === categorie;

    const placesOK =
      !(placesLibres && conditionsConnues) || equipe.incompleteAvecPlaces;

    return rechercheOK && statutOK && categorieOK && placesOK;
  });

  const pagination = usePagination(
    equipesFiltrees,
    `${recherche}|${statut}|${categorie}|${placesLibres}`
  );

  // DECISIONS

  const ouvrir = (equipe: Equipe, action: DecisionEquipe) => {
    setDecision({ equipe, action });
    setMotif("");
    setMessage(null);
  };

  async function confirmer() {
    if (!decision) return;
    const r = await decider(decision.equipe, decision.action, motif.trim());
    setDecision(null);
    setMotif("");
    setMessage(r);
  }

  const peutValider = (e: Equipe) =>
    peutDecider(e.idCategorie) && (e.statut === "En attente de validation" || e.statut === "Liste d’attente");
  const peutAttendre = (e: Equipe) => peutDecider(e.idCategorie) && e.statut === "En attente de validation";
  const peutRefuser = (e: Equipe) => peutValider(e) || (peutDecider(e.idCategorie) && e.statut === "Validée");

  if (suivi.chargement) return <PageLoader />;

  return (
    <div className="mx-auto w-full max-w-[1550px] space-y-6 p-4 sm:p-7 lg:p-9">

      {/* TITRE */}

      <div>
        <p className="mb-2 font-mono text-[11px] font-bold uppercase tracking-[0.15em] text-[#2F6BF0]">
          Responsable / Organisation
        </p>

        <h1 className="text-2xl font-black tracking-tight text-[#0A1430] sm:text-3xl">
          Équipes à valider
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          Consultez les candidatures et gérez les
          validations des équipes du concours.
        </p>
      </div>

      {suivi.erreur ? (
        <Erreur message={messageBackend(suivi.erreur)} onRetry={suivi.recharger} />
      ) : null}

      {/* STATISTIQUES */}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">

        {[
          {
            label: "Total équipes",
            valeur: total,
            icon: Users,
            color: "text-blue-600",
          },
          {
            label: "En attente",
            valeur: enAttente,
            icon: Clock3,
            color: "text-orange-500",
          },
          {
            label: "Validées",
            valeur: validees,
            icon: CheckCircle2,
            color: "text-emerald-600",
          },
          {
            label: "Brouillons",
            valeur: brouillons,
            icon: AlertCircle,
            color: "text-yellow-600",
          },
        ].map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.label}
              className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5"
            >
              <Icon
                size={22}
                className={item.color}
              />

              <p className="mt-4 font-mono text-3xl font-extrabold text-[#0A1430]">
                {item.valeur}
              </p>

              <p className="mt-1 text-xs font-bold text-slate-500 sm:text-sm">
                {item.label}
              </p>
            </div>
          );
        })}
      </div>

      {/* COMPTEURS PAR CATÉGORIE */}

      {compteurs.length > 0 && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {compteurs.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5"
            >
              <span
                className={`rounded-lg px-3 py-2 text-xs font-extrabold ${categorieStyles[libelleCategorie(c.titre)] ?? "bg-blue-50 text-blue-700"}`}
              >
                {libelleCategorie(c.titre)}
              </span>
              <p className="mt-4 font-mono text-3xl font-extrabold text-[#0A1430]">
                {c.total}
              </p>
              <p className="mt-1 text-xs font-bold text-slate-500">
                {c.soumise} à traiter · {c.attente} en liste d’attente · {c.validee} validées · {c.brouillon} brouillons · {c.refusee} rejetées
              </p>
            </div>
          ))}
        </div>
      )}

      {/* RECHERCHE ET FILTRES */}

      <section className="rounded-[22px] border border-slate-100 bg-white p-4 shadow-sm sm:p-6">

        <div className="mb-5 flex items-center gap-2">
          <Filter
            size={19}
            className="text-[#2F6BF0]"
          />

          <h2 className="text-lg font-black">
            Filtrer les candidatures
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">

          <label className="block">
            <span className="mb-2 block text-xs font-extrabold text-[#0A1430]">
              Rechercher une équipe
            </span>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 focus-within:border-[#2F6BF0]">
              <Search
                size={19}
                className="text-slate-400"
              />

              <input
                type="search"
                value={recherche}
                onChange={(e) =>
                  setRecherche(e.target.value)
                }
                placeholder="Nom, chef d'équipe, filière..."
                className="h-12 w-full min-w-0 bg-transparent text-sm outline-none"
              />
            </div>
          </label>

          <label className="block">
            <span className="mb-2 block text-xs font-extrabold text-[#0A1430]">
              Catégorie
            </span>

            <select
              value={categorie}
              onChange={(e) =>
                setCategorie(e.target.value)
              }
              className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold outline-none focus:border-[#2F6BF0]"
            >
              {categories.map((cat) => (
                <option
                  key={cat}
                  value={cat}
                >
                  {cat === "Toutes"
                    ? "Toutes les catégories"
                    : cat}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* FILTRES DE STATUT */}

        <div className="mt-5 flex flex-wrap gap-2">
          {filtresStatut.map((filtre) => (
            <button
              key={filtre}
              type="button"
              onClick={() => setStatut(filtre)}
              aria-pressed={statut === filtre}
              className={`
                rounded-full px-4 py-2 text-xs font-extrabold
                transition-colors
                ${
                  statut === filtre
                    ? "bg-[#0A1430] text-white"
                    : "bg-[#F6F7FA] text-slate-600 hover:bg-blue-50"
                }
              `}
            >
              {filtre}
            </button>
          ))}

          {conditionsConnues && (
            <button
              type="button"
              onClick={() => setPlacesLibres(!placesLibres)}
              aria-pressed={placesLibres}
              className={`
                rounded-full px-4 py-2 text-xs font-extrabold
                transition-colors
                ${
                  placesLibres
                    ? "bg-[#0A1430] text-white"
                    : "bg-[#F6F7FA] text-slate-600 hover:bg-blue-50"
                }
              `}
            >
              Incomplètes avec places libres
            </button>
          )}
        </div>
        {suivi.donnees && !conditionsConnues && (
          <p className="mt-4 text-xs font-bold text-yellow-700">
            Conditions momentanément indisponibles
          </p>
        )}
      </section>

      {/* NOTIFICATION LOCALE */}

      {message && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-bold ${message.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}
        >
          <span>{message.message}</span>

          <button
            type="button"
            onClick={() => setMessage(null)}
            aria-label="Fermer la notification"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* LISTE DES ÉQUIPES */}

      <section className="overflow-hidden rounded-[22px] border border-slate-100 bg-white shadow-sm">

        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-5 sm:px-6">
          <h2 className="text-lg font-black">
            Liste des équipes
          </h2>

          <span className="rounded-full bg-blue-50 px-3 py-1 font-mono text-xs font-bold text-[#2F6BF0]">
            {equipesFiltrees.length} résultat(s)
          </span>
        </div>

        {/* TABLEAU DESKTOP */}

        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full border-collapse text-left">
            <thead className="bg-[#F6F7FA]">
              <tr>
                {[
                  "Équipe",
                  "Catégorie",
                  "Filière",
                  "Chef d'équipe",
                  "Effectif",
                  "Soumission",
                  "Statut",
                  "Actions",
                ].map((col) => (
                  <th
                    key={col}
                    className="whitespace-nowrap px-4 py-4 text-[11px] font-black uppercase tracking-wide text-slate-500"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {pagination.visibles.map((equipe) => (
                <tr
                  key={equipe.id}
                  className="border-t border-slate-100 transition hover:bg-slate-50"
                >
                  <td className="px-4 py-5">
                    <span className="font-extrabold text-[#0A1430]">
                      {equipe.nom}
                    </span>
                  </td>

                  <td className="px-4 py-5">
                    <span
                      className={`rounded-lg px-3 py-2 text-xs font-extrabold ${categorieStyles[equipe.categorie] ?? "bg-blue-50 text-blue-700"}`}
                    >
                      {equipe.categorie}
                    </span>
                  </td>

                  <td className="px-4 py-5 text-sm font-semibold">
                    {equipe.filiere}
                  </td>

                  <td className="px-4 py-5 text-sm font-semibold">
                    {equipe.chef}
                  </td>

                  <td className="px-4 py-5 font-mono text-sm font-bold">
                    {equipe.membres}/{equipe.minimum ?? "?"}
                  </td>

                  <td className="px-4 py-5 font-mono text-xs text-slate-500">
                    {equipe.date}
                  </td>

                  <td className="px-4 py-5">
                    <span
                      className={`inline-flex rounded-full border px-3 py-1.5 text-[11px] font-extrabold ${statutStyles[equipe.statut]}`}
                    >
                      {equipe.statut}
                    </span>
                  </td>

                  <td className="px-4 py-5">
                    <div className="flex items-center gap-2">

                      {peutValider(equipe) && (
                          <button
                            type="button"
                            onClick={() => ouvrir(equipe, "valider")}
                            className="rounded-lg bg-emerald-500 p-2 text-white hover:bg-emerald-600"
                            title="Valider"
                            aria-label={`Valider ${equipe.nom}`}
                          >
                            <Check size={17} />
                          </button>
                        )}

                      <Link
                        to={`/admin/equipes/${equipe.id}`}
                        className="rounded-lg bg-blue-50 p-2 text-[#2F6BF0] hover:bg-blue-100"
                        title="Fiche"
                        aria-label={`Fiche ${equipe.nom}`}
                      >
                        <ArrowRight size={17} />
                      </Link>

                      {peutAttendre(equipe) && (
                        <button
                          type="button"
                          onClick={() => ouvrir(equipe, "attente")}
                          className="rounded-lg bg-amber-50 p-2 text-amber-700 hover:bg-amber-100"
                          title="Mettre en liste d’attente"
                          aria-label={`Mettre ${equipe.nom} en liste d’attente`}
                        >
                          <Clock3 size={17} />
                        </button>
                      )}

                      {peutRefuser(equipe) && (
                        <button
                          type="button"
                          onClick={() => ouvrir(equipe, "refuser")}
                          className="rounded-lg bg-red-50 p-2 text-red-500 hover:bg-red-100"
                          title="Rejeter"
                          aria-label={`Rejeter ${equipe.nom}`}
                        >
                          <X size={17} />
                        </button>
                      )}

                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* CARTES MOBILE / TABLETTE */}

        <div className="space-y-3 p-3 lg:hidden">
          {pagination.visibles.map((equipe) => (
            <article
              key={equipe.id}
              className="rounded-2xl border border-slate-200 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-[#0A1430]">
                    {equipe.nom}
                  </h3>

                  <p className="mt-1 text-xs text-slate-500">
                    {equipe.filiere} · {equipe.chef}
                  </p>
                </div>

                <span className="font-mono text-sm font-black text-[#2F6BF0]">
                  {equipe.membres}/{equipe.minimum ?? "?"}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${categorieStyles[equipe.categorie] ?? "bg-blue-50 text-blue-700"}`}
                >
                  {equipe.categorie}
                </span>

                <span
                  className={`rounded-full border px-3 py-1.5 text-xs font-extrabold ${statutStyles[equipe.statut]}`}
                >
                  {equipe.statut}
                </span>
              </div>

              <p className="mt-3 font-mono text-xs text-slate-400">
                {equipe.date === "Non soumise" ? equipe.date : `Soumise le ${equipe.date}`}
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {peutValider(equipe) && (
                    <button
                      type="button"
                      onClick={() => ouvrir(equipe, "valider")}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-bold text-white"
                    >
                      <Check size={16} />
                      Valider
                    </button>
                  )}

                <Link
                  to={`/admin/equipes/${equipe.id}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2.5 text-xs font-bold text-blue-700"
                >
                  Fiche
                  <ArrowRight size={16} />
                </Link>

                {peutAttendre(equipe) && (
                  <button
                    type="button"
                    onClick={() => ouvrir(equipe, "attente")}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-800"
                  >
                    <Clock3 size={16} />
                    Mettre en attente
                  </button>
                )}

                {peutRefuser(equipe) && (
                  <button
                    type="button"
                    onClick={() => ouvrir(equipe, "refuser")}
                    className="inline-flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-xs font-bold text-red-600"
                  >
                    <XCircle size={16} />
                    Rejeter
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>

        {/* LISTE VIDE */}

        {equipesFiltrees.length === 0 && (
          <div className="py-16 text-center">
            <Search
              size={35}
              className="mx-auto mb-3 text-slate-300"
            />

            <p className="text-sm font-bold text-slate-500">
              Aucune équipe trouvée.
            </p>
          </div>
        )}

        <Pagination page={pagination.page} pages={pagination.pages} onPage={pagination.allerPage} />

      </section>

      {/* MODALE DE DECISION */}

      {decision && (
        <ModaleDecision
          action={decision.action}
          equipe={decision.equipe.nom}
          motif={motif}
          alerte={alerteQuota(decision.equipe.idCategorie)}
          onMotif={setMotif}
          enCours={enCours}
          onAnnuler={() => setDecision(null)}
          onConfirmer={confirmer}
        />
      )}

    </div>
  );
}
