
import { useState } from "react";
import {
  Link,
  useOutletContext,
} from "react-router-dom";
import {
  Search,
  Mail,
  ChevronDown,
  Menu,
  CircleDot,
  Triangle,
  ArrowRight,
} from "lucide-react";

import heroImage from "../../assets/images/admin_hero_etudiantes.webp";
import AffluenceSite from "../../components/admin/AffluenceSite";
import { Erreur } from "../../components/ui/EtatRequete";
import { useRessource } from "../../services/cache";
import { messageBackend, useDroits } from "../../services/droits";
import { personnelApi } from "../../services/personnel";
import { EtatEquipe } from "../../services/suivi";
import {
  dateCourte,
  initiales,
  libelleCategorie,
  dateLongue,
  PAS_DISPONIBLE,
  useProfil,
  useReferentiel,
  useSuivi,
} from "../../services/donneesAdmin";

// TYPES

type StatutEquipe = "Soumise" | "Liste d’attente" | "Validée" | "Brouillon" | "Refusée";

const statutParEtat: Record<EtatEquipe, StatutEquipe> = {
  soumise: "Soumise",
  attente: "Liste d’attente",
  validee: "Validée",
  brouillon: "Brouillon",
  refusee: "Refusée",
};

const statutStyle: Record<StatutEquipe, string> = {
  Soumise: "bg-[#E4EBFB] text-[#2457D5]",
  "Liste d’attente": "bg-[#FFF1E0] text-[#A85A00]",
  Validée: "bg-[#DDF7E9] text-[#08784B]",
  Brouillon: "bg-[#FFF2BE] text-[#916000]",
  Refusée: "bg-[#FBE6E3] text-[#C8372D]",
};

const couleursEquipes = [
  "bg-[#DCE6FF] text-[#2457CD]",
  "bg-[#3263D2] text-white",
  "bg-[#ED7327] text-white",
  "bg-[#0E1E4A] text-white",
];

const couleursFormateurs = ["bg-[#3263D2]", "bg-[#ED7327]", "bg-[#14794E]"];

const SEMAINE = 7 * 24 * 60 * 60 * 1000;

export default function AdminDashboard() {
  const { openAdminMenu } = useOutletContext<{
    openAdminMenu: () => void;
  }>();

  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState("Toutes");

  const suivi = useSuivi();
  const profil = useProfil();
  const { droits } = useDroits();
  const referentiel = useReferentiel().donnees;
  const formateursApi = useRessource(
    droits?.personnel_gerer ? "formateurs" : null,
    () => personnelApi.lister({ role: "formateur", actif: true, limite: 3 })
  );

  const connu = suivi.autorise && suivi.donnees !== null;
  const compteurs = suivi.donnees?.categories ?? [];
  const aValider = compteurs.reduce((n, c) => n + c.soumise, 0);
  const inscrites = compteurs.reduce((n, c) => n + c.total, 0);
  const portee =
    compteurs.length === 1
      ? `Catégorie ${libelleCategorie(compteurs[0].titre)}`
      : "Toutes les catégories";
  const cloture = dateLongue(referentiel?.inscriptions_cloture);

  const equipesFiltrees = [...suivi.equipes]
    .sort((a, b) =>
      String(b.soumise_le ?? b.cree_le ?? "").localeCompare(
        String(a.soumise_le ?? a.cree_le ?? "")
      )
    )
    .filter((equipe) =>
      [equipe.nom, ...equipe.membres.map((m) => `${m.prenom} ${m.nom} ${m.matricule ?? ""}`)]
        .join(" ")
        .toLocaleLowerCase("fr")
        .includes(recherche.toLocaleLowerCase("fr"))
    )
    .filter(
      (equipe) => filtre === "Toutes" || statutParEtat[equipe.etat] === filtre
    )
    .slice(0, 4);

  // Soumissions des quatre dernieres semaines (de la plus ancienne a la plus recente)
  const maintenant = Date.now();
  const semaines = [3, 2, 1, 0].map(
    (rang) =>
      suivi.equipes.filter((e) => {
        if (!e.soumise_le) return false;
        const age = maintenant - new Date(e.soumise_le).getTime();
        return age >= rang * SEMAINE && age < (rang + 1) * SEMAINE;
      }).length
  );
  const maxSemaine = Math.max(...semaines);

  return (
    <div className="min-h-full bg-white px-4 pb-10 pt-5 text-[#0A1430] sm:px-7 lg:px-[38px] lg:pt-[31px] w-full">
      <div className="w-full max-w-[1600px] mx-auto">

      {/* BARRE SUPÉRIEURE */}

      <header className="flex flex-wrap items-center justify-between gap-4">

        <div className="flex min-w-0 flex-1 items-center gap-3">

          <button
            type="button"
            onClick={openAdminMenu}
            aria-label="Ouvrir la navigation"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3F5FA] lg:hidden"
          >
            <Menu size={21} />
          </button>

          <label className="flex h-[57px] w-full max-w-[450px] items-center gap-3 rounded-full bg-[#F5F6FA] px-[22px]">
            <span className="sr-only">
              Rechercher une équipe ou un étudiant
            </span>

            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher une équipe, un étudiant..."
              className="min-w-0 flex-1 bg-transparent text-[15px] font-medium text-[#0A1430] outline-none placeholder:text-[#8C98B5]"
            />

            <Search
              size={17}
              className="shrink-0 text-[#8996B5]"
            />
          </label>
        </div>

        <div className="flex items-center gap-[15px]">

          {/* MESSAGERIE */}

          <Link
            to="/admin"
            aria-label="Messagerie"
            className="relative flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#F6F7FB]"
          >
            <Mail size={20} strokeWidth={2.5} />
          </Link>

          {/* PROFIL */}

          <div className="flex items-center gap-3 rounded-[22px] bg-white px-[9px] py-[8px] shadow-[0_12px_35px_rgba(18,38,81,0.08)]">

            <div className="flex h-[47px] w-[47px] shrink-0 items-center justify-center rounded-full bg-[#E0E9FF] font-mono text-[17px] font-bold text-[#2457D5]">
              {profil.initiales}
            </div>

            <div className="hidden pr-[8px] sm:block">
              <p className="text-[17px] font-extrabold leading-tight">
                {profil.nom}
              </p>

              <p className="mt-1 text-[12px] text-[#8290AF]">
                {profil.role}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* TITRE */}

      <h1 className="mb-[27px] mt-[34px] text-[27px] font-black tracking-[-0.03em] sm:text-[30px]">
        Vue d'ensemble
      </h1>

      {suivi.erreur ? (
        <div className="mb-4">
          <Erreur message={messageBackend(suivi.erreur)} onRetry={suivi.recharger} />
        </div>
      ) : null}

      {/* BANNIÈRE BLEUE */}

      {suivi.autorise && (
        <section
          className="relative min-h-[275px] overflow-visible rounded-[35px] bg-[#3163D0] text-white"
          aria-label="Résumé des inscriptions"
        >

          {/* GRILLE DE FOND */}

          <div
            className="absolute inset-0 overflow-hidden rounded-[35px]"
            style={{
              backgroundImage: `
                linear-gradient(
                  rgba(255,255,255,0.17) 1px,
                  transparent 1px
                ),
                linear-gradient(
                  90deg,
                  rgba(255,255,255,0.17) 1px,
                  transparent 1px
                )
              `,
              backgroundSize: "47px 47px",
            }}
          />

          {/* CONTENU BANNIÈRE */}

          <div className="relative z-10 flex min-h-[275px] flex-col justify-center px-[24px] py-[30px] sm:px-[43px]">

            <div className="max-w-[620px]">

              <span className="inline-flex max-w-full items-center rounded-full bg-white px-[20px] py-[9px] text-[25px] font-black leading-tight tracking-tight text-[#2457D5] sm:text-[34px]">
                {!suivi.autorise
                  ? "Équipes non accessibles"
                  : connu
                    ? `${aValider} équipe${aValider > 1 ? "s" : ""} à valider`
                    : "Chargement..."}
              </span>

              <p className="mt-[20px] max-w-[470px] text-[16px] font-semibold leading-[1.55] sm:text-[17px]">
                {!suivi.autorise
                  ? "Votre rôle ne donne pas accès au suivi des équipes."
                  : `${portee}${cloture ? ` · inscriptions jusqu'au ${cloture}` : ""}.`}
              </p>

              {/* INFOS ÉQUIPES / PLACES */}

              <div className="mt-[19px] flex flex-wrap items-center gap-[26px]">

                <div className="flex items-center gap-[12px]">

                  <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#F47725] text-white">
                    <CircleDot size={19} strokeWidth={3} />
                  </span>

                  <div>
                    <p className="text-[17px] font-extrabold">
                      Équipes
                    </p>
                    <p className="text-[13px] font-medium">
                      {connu ? `${inscrites} inscrite${inscrites > 1 ? "s" : ""}` : "–"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-[12px]">

                  <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#DBE6FF] text-[#2457D5]">
                    <Triangle
                      size={19}
                      fill="currentColor"
                      strokeWidth={0}
                    />
                  </span>

                  <div>
                    <p className="text-[17px] font-extrabold">
                      Places
                    </p>
                    <p className="text-[13px] font-medium">
                      Pas encore disponible
                    </p>
                  </div>
                </div>

              </div>
            </div>
          </div>

          {/* IMAGE DE TON DOSSIER ASSETS */}

          <div className="absolute -top-[22px] bottom-0 right-[3%] hidden w-[33%] overflow-hidden rounded-t-[27px] lg:block">
            <img
              src={heroImage}
              alt="Participantes Génie UPB"
              className="h-full w-full object-cover object-center"
            />
          </div>

        </section>
      )}

      {/* PERSONNES SUR LE SITE */}
      <AffluenceSite />
      {!suivi.autorise && droits?.formations_voir && (
        <Link
          to="/admin/formations"
          className="mt-[28px] inline-flex items-center gap-2 rounded-xl bg-[#E1EAFF] px-5 py-3 text-sm font-extrabold text-[#2457D5]"
        >
          Voir les formations
        </Link>
      )}

      {/* TROIS COLONNES */}

      {suivi.autorise && (
        <div className="mt-[28px] grid grid-cols-1 items-start gap-[25px] lg:grid-cols-3">

          {/* COLONNE 1 : ÉQUIPES */}

          <section className="min-w-0">

            <div className="mb-[14px] flex h-[45px] items-center justify-between gap-3">

              <h2 className="text-[21px] font-black tracking-tight">
                Équipes à valider
              </h2>

              <div className="relative">
                <select
                  value={filtre}
                  onChange={(e) => setFiltre(e.target.value)}
                  aria-label="Filtrer les équipes"
                  className="h-[38px] appearance-none rounded-xl border border-[#E1E6F0] bg-white py-2 pl-4 pr-8 text-[13px] font-semibold text-[#34476B]"
                >
                  <option value="Toutes">Toutes</option>
                  <option value="Soumise">Soumises</option>
                <option value="Liste d’attente">Liste d’attente</option>
                  <option value="Validée">Validées</option>
                  <option value="Brouillon">Brouillons</option>
                  <option value="Refusée">Refusées</option>
                </select>

                <ChevronDown
                  size={13}
                  className="pointer-events-none absolute right-3 top-3 text-[#34476B]"
                />
              </div>

            </div>

            <div className="space-y-[7px] rounded-[25px] bg-[#F5F6FA] p-[10px]">

              {equipesFiltrees.map((equipe, index) => (

                <Link
                  key={equipe.id}
                  to={`/admin/equipes/${equipe.id}`}
                  className="flex min-h-[91px] items-center gap-[14px] rounded-[20px] bg-white px-[14px] py-[13px] transition hover:shadow-md"
                >

                  <span
                    className={`flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[13px] font-mono text-[17px] font-extrabold ${couleursEquipes[index % couleursEquipes.length]}`}
                  >
                    {initiales(equipe.nom)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-extrabold">
                      {equipe.nom}
                    </p>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px] leading-[1.4] text-[#8793B1]">
                      <span>
                        {equipe.nombre_membres} membre{equipe.nombre_membres > 1 ? "s" : ""}
                        {dateCourte(equipe.soumise_le ?? equipe.cree_le) &&
                          ` · ${dateCourte(equipe.soumise_le ?? equipe.cree_le)}`}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-[12px] px-[13px] py-[8px] text-[12px] font-extrabold ${statutStyle[statutParEtat[equipe.etat]]}`}
                  >
                    {statutParEtat[equipe.etat]}
                  </span>

                </Link>

              ))}

              {equipesFiltrees.length === 0 && (
                <p className="p-6 text-center text-sm text-[#8793B1]">
                  {!suivi.autorise
                    ? "Non accessible avec votre rôle."
                    : suivi.chargement
                      ? "Chargement..."
                      : "Aucune équipe trouvée."}
                </p>
              )}
            </div>

          </section>

          {/* COLONNE 2 : ACTIVITÉ */}

          <section className="min-w-0">

            <h2 className="mb-[14px] flex h-[45px] items-center text-[21px] font-black tracking-tight">
              Activité
            </h2>

            {/* GRAPHIQUE */}

            <div className="flex h-[223px] flex-col overflow-hidden rounded-[27px] bg-[#0A1430] px-[22px] pb-[21px] pt-[21px] text-white">

              <h3 className="text-[18px] font-extrabold">
                Soumissions par semaine
              </h3>

              <p className="mt-[8px] text-[13px] text-[#C3D1F9]">
                {!connu
                  ? PAS_DISPONIBLE
                  : maxSemaine === 0
                    ? "Aucune soumission sur les quatre dernières semaines."
                    : "Sur les quatre dernières semaines"}
              </p>

              <div
                className="mt-auto flex h-[112px] items-end gap-[10px]"
                role="img"
                aria-label={`Soumissions par semaine : ${semaines.join(", ")}`}
              >
                {semaines.map((nombre, index) => (
                  <div
                    key={index}
                    className={`flex-1 rounded-t-[11px] ${
                      index === 3
                        ? "bg-[#5897F7]"
                        : "bg-[#3B4560]"
                    }`}
                    title={`${nombre} soumission(s)`}
                    style={{ height: `${maxSemaine ? Math.max(4, (nombre / maxSemaine) * 100) : 4}%` }}
                  />
                ))}
              </div>
            </div>

            {/* STATISTIQUES */}

            <div className="mt-[13px] grid grid-cols-2 gap-[12px]">

              <div className="flex min-h-[111px] flex-col justify-center rounded-[26px] bg-[#E1EAFF] px-[19px]">

                <strong className="font-mono text-[33px] font-extrabold leading-none">
                  {connu ? compteurs.reduce((n, c) => n + c.attente, 0) : '–'}
                </strong>

                <span className="mt-[12px] text-[13px] font-semibold text-[#725100]">
                  Équipes en liste d’attente
                </span>
              </div>

              <div className="flex min-h-[111px] flex-col justify-center rounded-[26px] bg-[#ED7327] px-[19px] text-white">

                <strong className="font-mono text-[33px] font-extrabold leading-none">
                  –
                </strong>

                <span className="mt-[12px] text-[13px] font-semibold">
                  Assiduité : pas encore disponible
                </span>
              </div>

            </div>

          </section>

          {/* COLONNE 3 : FORMATEURS */}

          <section className="min-w-0">

            <div className="mb-[14px] flex h-[45px] items-center justify-between gap-3">

              <h2 className="text-[21px] font-black tracking-tight">
                Formateurs
              </h2>

              <Link
                to="/admin/formations"
                className="text-[13px] font-semibold text-[#2F6BF0] underline"
              >
                Voir tout
              </Link>
            </div>

            <div className="space-y-[7px] rounded-[25px] bg-[#F5F6FA] p-[9px]">

              {!formateursApi.donnees?.personnel.length && (
                <p className="p-6 text-center text-sm text-[#8793B1]">
                  {!droits?.personnel_gerer
                    ? "Liste réservée aux PCO et au comité technique."
                    : formateursApi.erreur
                      ? messageBackend(formateursApi.erreur)
                      : formateursApi.chargement
                        ? "Chargement..."
                        : "Aucun formateur enregistré."}
                </p>
              )}

              {formateursApi.donnees?.personnel.map((ligne, index) => {
                const nom = `${ligne.personne.prenom ?? ""} ${ligne.personne.nom ?? ""}`.trim();
                return (
                  <div
                    key={ligne.id_role}
                    className="flex min-h-[84px] items-center gap-[12px] rounded-[19px] bg-white px-[12px] py-[11px]"
                  >

                    <span
                      className={`flex h-[47px] w-[47px] shrink-0 items-center justify-center rounded-full font-mono text-[15px] font-extrabold text-white ${couleursFormateurs[index % couleursFormateurs.length]}`}
                    >
                      {initiales(nom)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-extrabold">
                        {nom}
                      </p>

                      <p className="mt-1 text-[12px] leading-[1.35] text-[#8793B1]">
                        Spécialité : pas encore disponible
                      </p>
                    </div>

                    <Link
                      to="/admin/formations"
                      className="shrink-0 rounded-xl border border-[#E0E6F0] px-[11px] py-[9px] text-[12px] font-semibold text-[#233457] hover:bg-[#F5F6FA]"
                    >
                      Séances
                    </Link>
                  </div>
                );
              })}

            </div>
          </section>

        </div>
      )}

      </div>
    </div>
  );
}
