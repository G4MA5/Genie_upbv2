
import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Search,
  Mail,
  Menu,
} from "lucide-react";

import { Erreur } from "../../components/ui/EtatRequete";
import { messageBackend } from "../../services/droits";
import { PAS_DISPONIBLE, useProfil, useSuivi } from "../../services/donneesAdmin";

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

  // Seules les equipes validees sont connues : le quota et la liste d'attente ne le sont pas.
  const validees = suivi.donnees
    ? String(suivi.donnees.categories.reduce((n, c) => n + c.validee, 0))
    : "–";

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
            {/* TOTAL */}

            <div className="flex min-w-0 flex-col gap-[5px]">
              <strong
                className="
                  font-mono text-[34px]
                  font-extrabold leading-none
                  text-[#0E1E4A]
                  sm:text-[44px]
                "
              >
                –
              </strong>

              <span
                className="
                  text-[12px] font-semibold
                  leading-[1.5] text-[#6A7189]
                  sm:text-[15px]
                "
              >
                places au total : pas encore disponible
              </span>
            </div>

            {/* RESTANTES */}

            <div className="flex min-w-0 flex-col gap-[5px]">
              <strong
                className="
                  font-mono text-[34px]
                  font-extrabold leading-none
                  text-[#D3661F]
                  sm:text-[44px]
                "
              >
                –
              </strong>

              <span
                className="
                  text-[12px] font-semibold
                  leading-[1.5] text-[#6A7189]
                  sm:text-[15px]
                "
              >
                places restantes : pas encore disponible
              </span>
            </div>

            {/* LISTE D'ATTENTE */}

            <div className="flex min-w-0 flex-col gap-[5px]">
              <strong
                className="
                  font-mono text-[34px]
                  font-extrabold leading-none
                  text-[#8A5A00]
                  sm:text-[44px]
                "
              >
                –
              </strong>

              <span
                className="
                  text-[12px] font-semibold
                  leading-[1.5] text-[#6A7189]
                  sm:text-[15px]
                "
              >
                liste d'attente : pas encore disponible
              </span>
            </div>
          </div>
        </section>

        {/* =====================================
            LISTE D'ATTENTE
        ===================================== */}

        <section
          className="
            mt-[35px] overflow-hidden
            rounded-[20px] bg-white
          "
          aria-label="Équipes en liste d'attente"
        >
          <div
            className="
              px-5 py-12 text-center
              text-[14px] font-semibold
              text-[#6A7189]
            "
          >
            Liste d'attente : {PAS_DISPONIBLE.toLowerCase()}
          </div>
        </section>
      </main>
    </div>
  );
}
