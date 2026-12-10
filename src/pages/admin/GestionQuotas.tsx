
import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Search,
  Mail,
  Menu,
} from "lucide-react";

import { Erreur } from "../../components/ui/EtatRequete";
import { messageBackend } from "../../services/droits";
import { Link } from "react-router-dom";
import { chefDe, dateCourte, libelleCategorie, useProfil, useReferentiel, useSuivi } from "../../services/donneesAdmin";

// ==========================================
// COMPOSANT PRINCIPAL
// ==========================================

export default function GestionQuotas() {
  const { openAdminMenu } = useOutletContext<{
    openAdminMenu: () => void;
  }>();

  const [recherche, setRecherche] = useState("");
  const suivi = useSuivi();
  const profil = useProfil();

  // Places par categorie : donnees par le service des inscriptions, absentes tant qu'elles ne sont pas decidees.
  const referentiel = useReferentiel().donnees;
  const categories = suivi.donnees?.categories ?? [];
  const placesDe = (titre: string) =>
    referentiel?.concours.find((c) => libelleCategorie(c.categorie) === libelleCategorie(titre))?.max_equipes ?? null;
  const toutesConnues = categories.length > 0 && categories.every((c) => placesDe(c.titre) !== null);
  const placesTotales = toutesConnues ? String(categories.reduce((n, c) => n + (placesDe(c.titre) ?? 0), 0)) : "–";
  const total = (cle: "validee" | "attente" | "soumise") =>
    suivi.donnees ? String(categories.reduce((n, c) => n + c[cle], 0)) : "–";
  const validees = total("validee");
  const texte = recherche.trim().toLocaleLowerCase("fr");
  const enAttente = suivi.equipes
    .filter((e) => e.etat === "attente")
    .filter((e) =>
      [e.nom, ...e.membres.map((m) => `${m.prenom} ${m.nom} ${m.matricule ?? ""}`)]
        .join(" ")
        .toLocaleLowerCase("fr")
        .includes(texte)
    )
    .sort((a, b) => String(a.soumise_le ?? "").localeCompare(String(b.soumise_le ?? "")));

  return (
    <div
      className="
        min-h-full bg-white
        px-4 pb-12 pt-5
        font-sans text-[#0E1E4A]
        sm:px-7
        lg:px-[38px] lg:pt-[31px]
      "
    >
      {/* =====================================
          BARRE SUPÉRIEURE
      ===================================== */}

      <header className="flex flex-wrap items-center justify-between gap-4">
        {/* RECHERCHE */}

        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={openAdminMenu}
            aria-label="Ouvrir la navigation"
            className="
              flex h-11 w-11 shrink-0
              items-center justify-center
              rounded-xl bg-[#F5F6FA]
              lg:hidden
            "
          >
            <Menu size={21} />
          </button>

          <label
            className="
              flex h-[57px] w-full max-w-[450px]
              items-center gap-3
              rounded-full bg-[#F5F6FA]
              px-[22px]
            "
          >
            <span className="sr-only">
              Rechercher une équipe
            </span>

            <input
              type="search"
              value={recherche}
              onChange={(event) =>
                setRecherche(event.target.value)
              }
              placeholder="Rechercher une équipe, un étudiant..."
              className="
                min-w-0 flex-1
                bg-transparent text-[15px]
                font-medium text-[#0E1E4A]
                outline-none
                placeholder:text-[#8993AE]
              "
            />

            <Search
              size={17}
              className="shrink-0 text-[#8993AE]"
            />
          </label>
        </div>

        {/* MESSAGERIE ET PROFIL */}

        <div className="flex items-center gap-[15px]">
          <div
            aria-label="Messagerie"
            className="
              relative flex h-[52px] w-[52px]
              items-center justify-center
              rounded-full bg-[#F6F7FB]
            "
          >
            <Mail size={20} strokeWidth={2.5} />
          </div>

          <div
            className="
              flex items-center gap-3
              rounded-[22px] bg-white
              px-[9px] py-[8px]
              shadow-[0_12px_35px_rgba(18,38,81,0.08)]
            "
          >
            <div
              className="
                flex h-[47px] w-[47px]
                shrink-0 items-center justify-center
                rounded-full bg-[#E0E9FF]
                font-mono text-[17px]
                font-bold text-[#2457D5]
              "
            >
              {profil.initiales}
            </div>

            <div className="hidden pr-[8px] sm:block">
              <p
                className="
                  text-[17px] font-extrabold
                  leading-tight text-[#0A1430]
                "
              >
                {profil.nom}
              </p>

              <p
                className="
                  mt-1 text-[12px]
                  text-[#8290AF]
                "
              >
                {profil.role}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* =====================================
          CONTENU PRINCIPAL
      ===================================== */}

      <main
        className="
          mx-auto mt-[63px]
          w-full max-w-[1550px]
          lg:mt-[67px]
        "
      >
        {/* TITRE */}

        <h1
          className="
            text-[32px] font-black
            leading-[1.16]
            tracking-[-0.035em]
            text-[#0E1E4A]
            sm:text-[40px]
            lg:text-[46px]
          "
        >
          Quotas et liste d'attente
        </h1>

        {suivi.erreur ? (
          <div className="mt-6">
            <Erreur message={messageBackend(suivi.erreur)} onRetry={suivi.recharger} />
          </div>
        ) : null}

        {/* =====================================
            STATISTIQUES DES QUOTAS
        ===================================== */}

        <section
          className="
            mt-[33px] flex flex-col
            items-center gap-[32px]
            rounded-[24px] bg-white
            py-[22px]
            md:flex-row md:gap-[42px]
            lg:gap-[48px]
          "
          aria-label="Statistiques des quotas"
        >
          {/* GRAPHIQUE CIRCULAIRE */}

          <div
            className="
              relative flex h-[213px] w-[213px]
              shrink-0 items-center
              justify-center rounded-full
            "
            style={{
              background: "#EEECE6",
              transform: "rotate(-90deg)",
            }}
            role="img"
            aria-label={`Équipes validées : ${validees}`}
          >
            {/* CENTRE BLANC */}

            <div
              className="
                flex h-[165px] w-[165px]
                flex-col items-center justify-center
                rounded-full bg-white
              "
              style={{
                transform: "rotate(90deg)",
              }}
            >
              <strong
                className="
                  font-mono text-[44px]
                  font-extrabold leading-none
                  tracking-[-0.045em]
                  text-[#0E1E4A]
                "
              >
                {validees}
              </strong>

              <span
                className="
                  mt-[6px] text-[14px]
                  font-semibold text-[#6A7189]
                "
              >
                équipes validées
              </span>
            </div>
          </div>

          {/* CHIFFRES */}

          <div
            className="
              grid w-full grid-cols-3
              gap-3 sm:gap-6
              md:flex-1 md:gap-[20px]
            "
          >
            {/* A TRAITER */}

            <div className="flex min-w-0 flex-col gap-[5px]">
              <strong className="font-mono text-[34px] font-extrabold leading-none text-[#D3661F] sm:text-[44px]">
                {total("soumise")}
              </strong>
              <span className="text-[12px] font-semibold leading-[1.5] text-[#6A7189] sm:text-[15px]">
                dossiers à traiter
              </span>
            </div>

            {/* LISTE D'ATTENTE */}

            <div className="flex min-w-0 flex-col gap-[5px]">
              <strong className="font-mono text-[34px] font-extrabold leading-none text-[#8A5A00] sm:text-[44px]">
                {total("attente")}
              </strong>
              <span className="text-[12px] font-semibold leading-[1.5] text-[#6A7189] sm:text-[15px]">
                en liste d'attente
              </span>
            </div>

            {/* PLACES */}

            <div className="flex min-w-0 flex-col gap-[5px]">
              <strong className="font-mono text-[34px] font-extrabold leading-none text-[#0E1E4A] sm:text-[44px]">
                {placesTotales}
              </strong>
              <span className="text-[12px] font-semibold leading-[1.5] text-[#6A7189] sm:text-[15px]">
                {toutesConnues ? "places au total" : "places au total : pas encore toutes définies"}
              </span>
            </div>
          </div>
        </section>

        {/* PAR CATEGORIE */}

        {categories.length > 0 && (
          <section className="mt-[25px] grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Équipes par catégorie">
            {categories.map((c) => (
              <div key={c.id} className="rounded-2xl border border-[#EEF1F7] bg-white p-4 shadow-sm">
                <p className="text-sm font-extrabold">{libelleCategorie(c.titre)}</p>
                <p className="mt-2 text-xs font-semibold leading-[1.7] text-[#6A7189]">
                  {c.validee} validées · {c.soumise} à traiter · {c.attente} en attente
                </p>
                <p className={`mt-1 text-xs font-extrabold ${c.validee > (placesDe(c.titre) ?? Infinity) ? "text-[#C8372D]" : "text-[#0E1E4A]"}`}>
                  {placesDe(c.titre) === null
                    ? "Places pas encore définies"
                    : c.validee > (placesDe(c.titre) ?? 0)
                      ? `Quota dépassé : ${c.validee} validées pour ${placesDe(c.titre)} places`
                      : `${placesDe(c.titre)} places, ${(placesDe(c.titre) ?? 0) - c.validee} restantes`}
                </p>
              </div>
            ))}
          </section>
        )}

        {/* =====================================
            LISTE D'ATTENTE
        ===================================== */}

        <section className="mt-[35px] rounded-[20px] bg-[#F5F6FA] p-[10px]" aria-label="Équipes en liste d'attente">
          {enAttente.map((e) => {
            const chef = chefDe(e);
            return (
              <Link
                key={e.id}
                to={`/admin/equipes/${e.id}`}
                className="mb-[7px] flex flex-wrap items-center justify-between gap-2 rounded-[18px] bg-white px-4 py-3 last:mb-0 hover:shadow-md"
              >
                <span className="min-w-0 break-words text-[15px] font-extrabold">{e.nom}</span>
                <span className="text-[13px] font-semibold text-[#6A7189]">
                  {[libelleCategorie(e.categorie.titre), chef ? `${chef.prenom} ${chef.nom}` : null, dateCourte(e.soumise_le)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            );
          })}
          {enAttente.length === 0 && (
            <p className="px-5 py-12 text-center text-[14px] font-semibold text-[#6A7189]">
              {suivi.chargement ? "Chargement..." : "Aucune équipe en liste d'attente."}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
