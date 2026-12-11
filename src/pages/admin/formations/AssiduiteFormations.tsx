
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Users,
  CheckCircle2,
  AlertTriangle,
  Search,
  ArrowRight,
} from "lucide-react";

import { Erreur } from "../../../components/ui/EtatRequete";
import { useRessource } from "../../../services/cache";
import { messageBackend, useDroits } from "../../../services/droits";
import { formationsApi } from "../../../services/formations";
import { initiales } from "../../../services/donneesAdmin";
import { Pagination, usePagination } from "../../../components/ui/Pagination";

// ======================================
// TYPES
// ======================================

type Filtre = "Toutes" | "Conformes" | "Sous 70 %";

const couleurs = [
  "bg-[#DCE6FF] text-[#2457D5]",
  "bg-[#3263D2] text-white",
  "bg-[#ED7327] text-white",
  "bg-[#0E1E4A] text-white",
  "bg-[#7044B7] text-white",
  "bg-[#008F72] text-white",
];

// ======================================
// COMPOSANT PRINCIPAL
// ======================================

export default function AssiduiteFormations() {
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("Toutes");

  const { droits } = useDroits();
  const assiduite = useRessource(
    droits?.equipes_suivre ? "assiduite:toutes" : null,
    () => formationsApi.assiduite(),
    30_000
  );
  const seuil = 70;

  // Présences réelles : badges scannés au poste de présence, séances terminées seulement.
  const toutes = (assiduite.donnees?.equipes ?? []).map((e, index) => ({
    id: e.id,
    nom: e.nom || 'Équipe sans nom',
    initiales: initiales(e.nom || 'Équipe'),
    membres: e.nombre_membres,
    seances: e.nombre_seances,
    taux: e.taux,
    presents: e.membres.reduce((n, m) => n + m.presents, 0),
    couleur: couleurs[index % couleurs.length],
  }));
  const avecTaux = toutes.filter((e) => e.taux !== null);
  const conformes = avecTaux.filter((e) => (e.taux ?? 0) >= seuil).length;
  const sousSeuil = avecTaux.length - conformes;
  const attendues = toutes.reduce((n, e) => n + e.seances * e.membres, 0);
  const presentes = toutes.reduce((n, e) => n + e.presents, 0);
  const tauxGlobal = attendues > 0 ? Math.round((100 * presentes) / attendues) : null;
  const nbSeances = Math.max(0, ...(assiduite.donnees?.categories ?? []).map((c) => c.nombre_seances));

  const equipesFiltrees = toutes
    .filter((e) => filtre === "Toutes" || (e.taux !== null && (filtre === "Conformes" ? e.taux >= seuil : e.taux < seuil)))
    .filter((equipe) => equipe.nom.toLocaleLowerCase("fr").includes(recherche.toLocaleLowerCase("fr")));

  const pagination = usePagination(equipesFiltrees, `${recherche}|${filtre}`);

  return (
    <div className="mx-auto mt-[32px] w-full max-w-[1550px] pb-10 text-[#0E1E4A]">

      {/* RETOUR */}

      <Link
        to="/admin/formations"
        className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#34476B] hover:text-[#2F6BF0]"
      >
        <ArrowLeft size={18} />
        Retour aux formations
      </Link>

      {/* TITRE */}

      <div className="mt-6">
        <span className="font-mono text-[14px] text-[#2F6BF0]">
          R2c
        </span>

        <h1 className="mt-2 text-[35px] font-black tracking-[-0.035em] sm:text-[43px] lg:text-[46px]">
          Suivi de l'assiduité
        </h1>

        <p className="mt-2 text-[15px] text-[#7783A0]">
          Analysez la participation des équipes aux séances de formation.
        </p>
      </div>

      {assiduite.erreur ? (
        <div className="mt-6">
          <Erreur message={messageBackend(assiduite.erreur)} onRetry={assiduite.recharger} />
        </div>
      ) : null}

      {/* STATISTIQUES */}

      <section className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-[1.4fr_1fr_1fr]">

        {/* TAUX GLOBAL */}

        <div className="rounded-[25px] bg-[#0E1E4A] p-7 text-white">
          <span className="font-mono text-[12px] font-bold uppercase tracking-wide text-[#F2C45A]">
            ASSIDUITÉ DE LA CATÉGORIE
          </span>

          <strong className="mt-3 block font-mono text-[62px] font-extrabold leading-none">
            {tauxGlobal === null ? "–" : `${tauxGlobal} %`}
          </strong>

          <div className="mt-5 h-[9px] overflow-hidden rounded-full bg-[#364468]">
            <div className="h-full rounded-full bg-[#F2C45A]" style={{ width: `${tauxGlobal ?? 0}%` }} />
          </div>

          <p className="mt-3 text-[13px] text-[#D4DDF5]">
            Objectif minimum : {seuil} %
            {assiduite.chargement ? " · chargement..." : tauxGlobal === null ? " · aucune séance terminée" : ` · ${nbSeances} séance${nbSeances > 1 ? "s" : ""} terminée${nbSeances > 1 ? "s" : ""}`}
          </p>
        </div>

        {/* ÉQUIPES CONFORMES */}

        <div className="flex flex-col justify-center rounded-[25px] bg-[#E6F5EC] p-7">
          <CheckCircle2
            size={25}
            className="text-[#177A4F]"
          />

          <strong className="mt-4 font-mono text-[42px] font-black text-[#177A4F]">
            {tauxGlobal === null ? "–" : conformes}
          </strong>

          <p className="mt-1 text-[14px] font-semibold text-[#177A4F]">
            Équipes conformes
          </p>
        </div>

        {/* SOUS LE SEUIL */}

        <div className="flex flex-col justify-center rounded-[25px] bg-[#FFF0DE] p-7">
          <AlertTriangle
            size={25}
            className="text-[#C86820]"
          />

          <strong className="mt-4 font-mono text-[42px] font-black text-[#C86820]">
            {tauxGlobal === null ? "–" : sousSeuil}
          </strong>

          <p className="mt-1 text-[14px] font-semibold text-[#94601A]">
            Équipes sous 70 %
          </p>
        </div>
      </section>

      {/* LISTE DES ÉQUIPES */}

      <section className="mt-10">
        <h2 className="text-[22px] font-black">
          Assiduité par équipe
        </h2>

        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

          {/* FILTRES */}

          <div className="flex flex-wrap gap-2">
            {(
              [
                "Toutes",
                "Conformes",
                "Sous 70 %",
              ] as Filtre[]
            ).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setFiltre(item)}
                aria-pressed={filtre === item}
                className={`
                  rounded-full px-4 py-2.5
                  text-[13px] font-extrabold
                  transition-colors
                  ${
                    filtre === item
                      ? "bg-[#0E1E4A] text-white"
                      : "border border-[#DFE3EB] bg-white text-[#52617E]"
                  }
                `}
              >
                {item}
              </button>
            ))}
          </div>

          {/* RECHERCHE */}

          <label className="flex min-h-[45px] items-center gap-3 rounded-full bg-[#F5F6FA] px-4">
            <Search
              size={17}
              className="text-[#8993AE]"
            />

            <input
              type="search"
              value={recherche}
              onChange={(event) =>
                setRecherche(event.target.value)
              }
              placeholder="Rechercher une équipe..."
              aria-label="Rechercher une équipe"
              className="w-full bg-transparent text-[13px] outline-none sm:w-[190px]"
            />
          </label>
        </div>

        {/* TABLEAU ORDINATEUR */}

        <div className="mt-5 hidden overflow-hidden rounded-[22px] border border-[#E9EDF4] lg:block">
          <table className="w-full border-collapse text-left">
            <thead className="bg-[#F5F6FA]">
              <tr>
                {[
                  "Équipe",
                  "Membres",
                  "Séances",
                  "Taux d'assiduité",
                  "Statut",
                  "Fiche",
                ].map((titre) => (
                  <th
                    key={titre}
                    className="px-5 py-4 text-[11px] font-extrabold uppercase tracking-wide text-[#7783A0]"
                  >
                    {titre}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {pagination.visibles.map((equipe) => {
                return (
                  <tr
                    key={equipe.id}
                    className="border-t border-[#E9EDF4] hover:bg-[#FAFBFE]"
                  >
                    {/* ÉQUIPE */}

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span
                          className={`
                            flex h-[43px] w-[43px]
                            items-center justify-center
                            rounded-[13px]
                            font-mono text-[13px]
                            font-extrabold
                            ${equipe.couleur}
                          `}
                        >
                          {equipe.initiales}
                        </span>

                        <strong className="text-[14px]">
                          {equipe.nom}
                        </strong>
                      </div>
                    </td>

                    <td className="px-5 py-4 font-mono text-[14px]">
                      {equipe.membres}
                    </td>

                    <td className="px-5 py-4 font-mono text-[14px]">
                      {equipe.seances}
                    </td>

                    {/* PROGRESSION */}

                    <td className="min-w-[185px] px-5 py-4 text-[12px] text-[#8993AE]">
                      {equipe.taux === null ? (
                        "Aucune séance terminée"
                      ) : (
                        <div className="flex items-center gap-3">
                          <div className="h-[8px] flex-1 overflow-hidden rounded-full bg-[#EEF1F7]">
                            <div className={`h-full rounded-full ${equipe.taux >= seuil ? "bg-[#177A4F]" : "bg-[#C86820]"}`} style={{ width: `${equipe.taux}%` }} />
                          </div>
                          <span className="font-mono text-[13px] font-bold text-[#0E1E4A]">{equipe.taux} %</span>
                        </div>
                      )}
                    </td>

                    {/* STATUT */}

                    <td className="px-5 py-4 text-[12px] font-bold">
                      {equipe.taux === null ? (
                        <span className="text-[#8993AE]">–</span>
                      ) : equipe.taux >= seuil ? (
                        <span className="rounded-full bg-[#E6F5EC] px-3 py-1 text-[#177A4F]">Conforme</span>
                      ) : (
                        <span className="rounded-full bg-[#FFF0DE] px-3 py-1 text-[#C86820]">Sous {seuil} %</span>
                      )}
                    </td>

                    <td className="px-5 py-4">
                      <Link
                        to={`/admin/equipes/${equipe.id}`}
                        aria-label={`Voir ${equipe.nom}`}
                        className="inline-flex rounded-lg p-2 text-[#2F6BF0] hover:bg-[#E1EAFF]"
                      >
                        <ArrowRight size={19} />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* CARTES MOBILE */}

        <div className="mt-5 space-y-3 lg:hidden">
          {pagination.visibles.map((equipe) => {
            return (
              <article
                key={equipe.id}
                className="rounded-[20px] border border-[#E9EDF4] p-5"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`
                      flex h-[44px] w-[44px]
                      items-center justify-center
                      rounded-[12px] font-mono
                      text-[13px] font-extrabold
                      ${equipe.couleur}
                    `}
                  >
                    {equipe.initiales}
                  </span>

                  <div className="flex-1">
                    <h3 className="font-extrabold">
                      {equipe.nom}
                    </h3>

                    <p className="mt-1 text-[12px] text-[#7783A0]">
                      {equipe.membres} membres
                    </p>
                  </div>

                </div>

                <div className="mt-3 flex items-center justify-between">
                  <span className="text-[12px] font-bold text-[#34476B]">
                    {equipe.taux === null ? "Aucune séance terminée" : `${equipe.taux} % · ${equipe.seances} séance${equipe.seances > 1 ? "s" : ""}`}
                  </span>

                  <Link
                    to={`/admin/equipes/${equipe.id}`}
                    className="inline-flex items-center gap-1 text-[12px] font-bold text-[#2F6BF0]"
                  >
                    Fiche équipe
                    <ArrowRight size={15} />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>

        {equipesFiltrees.length === 0 && (
          <p className="mt-5 rounded-xl bg-[#F5F6FA] p-10 text-center text-sm text-[#7783A0]">
            {assiduite.chargement ? "Chargement..." : "Aucune équipe ne correspond aux filtres."}
          </p>
        )}

        <Pagination page={pagination.page} pages={pagination.pages} onPage={pagination.allerPage} />
      </section>
    </div>
  );
}
