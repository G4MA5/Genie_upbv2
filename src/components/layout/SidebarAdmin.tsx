
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import {
  LayoutGrid,
  CircleDot,
  ListFilter,
  ArrowDownToLine,
  Play,
  CircleGauge,
  ArrowLeft,
  X,
  UsersRound,
  BadgeCheck,
  LogOut,
  ClipboardList,
  HeartHandshake,
  ScanLine,
  Package,
  Newspaper,
  BedDouble,
} from "lucide-react";

import { jeton } from "../../services/api";
import { deconnecter, useDroits } from "../../services/droits";
import { Confirmation } from "../ui/Confirmation";
import { dateLongue, useReferentiel } from "../../services/donneesAdmin";
import logoUpb from "../../assets/images/logo_genie_upb.webp";

type SidebarAdminProps = {
  isOpen: boolean;
  onClose: () => void;
};

const navigation = [
  {
    label: "Tableau de bord",
    path: "/admin/dashboard",
    icon: LayoutGrid,
  },
  {
    label: "Fiche équipe",
    path: "/admin/equipes",
    icon: CircleDot,
  },
  {
    label: "Quotas & attente",
    path: "/admin/quotas",
    icon: ListFilter,
  },
  {
    label: "Export PCO",
    path: "/admin/export",
    icon: ArrowDownToLine,
  },
  {
    label: "Formations",
    path: "/admin/formations",
    icon: Play,
  },
  {
    label: "Assiduité",
    path: "/admin/formations?tab=presence",
    icon: CircleGauge,
  },
];

export default function SidebarAdmin({
  isOpen,
  onClose,
}: SidebarAdminProps) {
  const location = useLocation();
  const { droits } = useDroits();
  const cloture = dateLongue(useReferentiel().donnees?.inscriptions_cloture);
  const navigate = useNavigate();
  const [aConfirmer, setAConfirmer] = useState(false);

  const seDeconnecter = () => {
    setAConfirmer(false);
    deconnecter();
    onClose();
    navigate("/admin/connexion", { replace: true });
  };

  // Chaque entree de base n'apparait que si le role y donne acces
  const visible: Record<string, boolean> = {
    "Fiche équipe": !!droits?.equipes_suivre,
    "Quotas & attente": !!droits?.equipes_suivre,
    "Export PCO": !!droits?.equipes_suivre,
    "Formations": !!droits?.formations_voir,
    "Assiduité": !!droits?.formations_presences,
  };

  const entrees = [
    ...navigation.filter((n) => visible[n.label] ?? true),
    ...(droits?.personnel_gerer ? [{ label: "Personnel", path: "/admin/personnel", icon: UsersRound }] : []),
    ...(droits?.badges_voir_benevoles ? [{ label: "Badges", path: "/admin/badges", icon: BadgeCheck }] : []),
    ...(droits?.benevoles_voir_demandes ? [{ label: "Candidatures", path: "/admin/candidatures", icon: ClipboardList }] : []),
    ...(droits?.benevoles_voir ? [{ label: "Bénévoles", path: "/admin/benevoles", icon: HeartHandshake }] : []),
    ...(droits?.scan_postes_voir ? [{ label: "Postes de scan", path: "/admin/postes-scan", icon: ScanLine }] : []),
    ...(droits?.materiel_voir ? [{ label: "Matériel", path: "/admin/materiel", icon: Package }] : []),
  ];

  // Lignes annoncees mais pas encore ouvertes (grisees) : actualites pour le comite
  // Communication, hebergement pour les PCO, la securite et le comite technique.
  const voitActualites =
    !!droits?.comite_technique || !!droits?.roles.some((r) => r.commission === "communication");
  const aVenir = [
    ...(droits?.hebergement_voir ? [{ label: "Hébergement", icon: BedDouble }] : []),
    ...(voitActualites ? [{ label: "Actualités", icon: Newspaper }] : []),
  ];

  const pathname =
    location.pathname.replace(/\/+$/, "") || "/";

  const searchParams = new URLSearchParams(
    location.search
  );

  const activeTab = searchParams.get("tab");

  const estActif = (label: string): boolean => {
    switch (label) {
      case "Tableau de bord":
        return pathname === "/admin" || pathname === "/admin/dashboard";

      case "Fiche équipe":
        return pathname === "/admin/equipes" || /^\/admin\/equipes(\/.*)?$/.test(pathname);

      case "Quotas & attente":
        return pathname === "/admin/quotas";

      case "Export PCO":
        return pathname === "/admin/export";

      case "Formations":
        return (
          pathname === "/admin/formations" &&
          activeTab !== "presence"
        );

      case "Assiduité":
        return (
          pathname === "/admin/formations" &&
          activeTab === "presence"
        );

      case "Personnel":
        return pathname === "/admin/personnel";

      case "Badges":
        return pathname === "/admin/badges";

      case "Candidatures":
        return pathname === "/admin/candidatures";

      case "Bénévoles":
        return pathname === "/admin/benevoles";

      case "Postes de scan":
        return pathname === "/admin/postes-scan";

      case "Matériel":
        return pathname === "/admin/materiel";

      case "Séances":
        return pathname === "/admin/seances";

      default:
        return false;
    }
  };

  return (
    <>
      {/* FOND SOMBRE MOBILE */}
      {isOpen && (
        <button
          type="button"
          aria-label="Fermer le menu"
          onClick={onClose}
          className="
            fixed inset-0 z-40
            bg-[#0A1430]/50
            lg:hidden
          "
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50
          flex h-screen w-[284px]
          shrink-0 flex-col

          overflow-y-auto
          overscroll-contain

          [scrollbar-width:none]
          [-ms-overflow-style:none]
          [&::-webkit-scrollbar]:hidden

          bg-[#F5F6FA]
          px-[22px] py-[28px]

          transition-transform duration-300

          lg:relative
          lg:inset-auto
          lg:z-auto
          lg:h-full
          lg:translate-x-0

          ${
            isOpen
              ? "translate-x-0"
              : "-translate-x-full"
          }
        `}
      >
        {/* LOGO */}
        <div className="mb-[34px] flex shrink-0 items-center justify-between px-1">
          <Link
            to="/"
            onClick={onClose}
            className="flex items-center gap-2.5 px-1 cursor-pointer select-none"
          >
            <img
              src={logoUpb}
              alt="GÉNIE UPB"
              className="h-10 w-auto block"
            />
            <span className="font-extrabold text-[12px] tracking-[0.1em] uppercase text-[#6A7189] leading-[1.15]">
              Espace
              <br />
              responsable
            </span>
          </Link>

          <button
            type="button"
            aria-label="Fermer la navigation"
            onClick={onClose}
            className="
              rounded-lg p-2
              text-[#0A1430]
              lg:hidden
            "
          >
            <X size={20} />
          </button>
        </div>

        {/* NAVIGATION */}
        <nav
          aria-label="Navigation responsable"
          className="flex shrink-0 flex-col gap-[7px]"
        >
          {entrees.map((item) => {
            const Icon = item.icon;
            const active = estActif(item.label);

            return (
              <Link
                key={item.label}
                to={item.path}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
                className={`
                  flex h-[54px]
                  shrink-0 items-center
                  gap-[15px]
                  rounded-[20px]
                  px-[18px]
                  text-[16px]
                  transition-all duration-200

                  ${
                    active
                      ? `
                        bg-white
                        font-extrabold
                        text-[#0A1430]
                        shadow-[0_10px_22px_rgba(13,29,71,0.05)]
                      `
                      : `
                        font-semibold
                        text-[#283657]
                        hover:bg-white/70
                      `
                  }
                `}
              >
                {/* ICÔNE */}
                <span
                  className={`
                    flex h-[34px] w-[34px]
                    shrink-0 items-center
                    justify-center rounded-xl
                    transition-colors

                    ${
                      active
                        ? "bg-[#2F6BF0] text-white"
                        : "bg-[#E8ECF5] text-[#213765]"
                    }
                  `}
                >
                  <Icon
                    size={16}
                    strokeWidth={2.2}
                  />
                </span>

                {/* NOM DU MENU */}
                <span>{item.label}</span>
              </Link>
            );
          })}

          {aVenir.map(({ label, icon: Icone }) => (
            <span
              key={label}
              aria-disabled="true"
              title="Bientôt disponible"
              className="flex h-[54px] shrink-0 cursor-not-allowed select-none items-center gap-[15px] rounded-[20px] px-[18px] text-[16px] font-semibold text-[#283657] opacity-40"
            >
              <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-xl bg-[#E8ECF5] text-[#213765]">
                <Icone size={16} strokeWidth={2.2} />
              </span>
              <span>{label}</span>
            </span>
          ))}
        </nav>

        {jeton.lire() && (
          <button
            type="button"
            onClick={() => setAConfirmer(true)}
            className="mt-[18px] flex h-[48px] shrink-0 items-center gap-[15px] rounded-[20px] px-[18px] text-[15px] font-semibold text-[#283657] hover:bg-white/70 cursor-pointer"
          >
            <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-xl bg-[#E8ECF5] text-[#213765]">
              <LogOut size={16} />
            </span>
            Se déconnecter
          </button>
        )}

        <Confirmation
          ouverte={aConfirmer}
          titre="Se déconnecter ?"
          libelle="Se déconnecter"
          onAnnuler={() => setAConfirmer(false)}
          onConfirmer={seDeconnecter}
        >
          <p>Il faudra saisir à nouveau votre e-mail et votre mot de passe.</p>
        </Confirmation>

        {/* PARTIE INFÉRIEURE */}
        <div className="mt-auto shrink-0 pt-10">

          {/* CARTE ORANGE */}
          <div
            className="
              relative overflow-hidden
              rounded-[27px]
              bg-[#ED7327]
              px-[21px] py-[23px]
              text-[#0A1430]
            "
          >
            {/* CERCLE DÉCORATIF */}
            <div
              className="
                pointer-events-none
                absolute -right-8 -top-7
                h-[125px] w-[125px]
                rounded-full bg-white/20
              "
            />

            <div className="relative">
              <h3 className="text-[19px] font-black leading-[1.25]">
                Clôture des
                <br />
                inscriptions
              </h3>

              <p className="mt-[14px] text-[15px] font-semibold">
                {cloture || "Date pas encore disponible"}
              </p>

              <Link
                to="/admin/export"
                onClick={onClose}
                className="
                  mt-[14px]
                  inline-flex min-h-[47px]
                  items-center justify-center
                  rounded-[14px]
                  bg-white px-[19px]
                  text-[14px] font-extrabold
                  text-[#0A1430]
                  transition hover:bg-[#F6F7FA]
                "
              >
                Préparer l'export
              </Link>
            </div>
          </div>

          {/* RETOUR AU SITE */}
          <Link
            to="/"
            onClick={onClose}
            className="
              mt-[32px]
              flex items-center gap-2
              px-4 text-[15px]
              font-semibold text-[#34476B]
              transition hover:text-[#2F6BF0]
            "
          >
            <ArrowLeft size={17} />
            Retour au site
          </Link>
        </div>
      </aside>
    </>
  );
}
