import { useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Search,
  Mail,
  Menu,
  Check,
  X,
  CircleCheck,
  AlertCircle,
  FileText,
} from "lucide-react";

import { PageLoader } from "../../components/ui/PageLoader";
import { Erreur } from "../../components/ui/EtatRequete";
import { messageBackend } from "../../services/droits";
import { EtatEquipe } from "../../services/suivi";
import {
  DECISION_INDISPONIBLE,
  initiales,
  libelleCategorie,
  dateLongue,
  PAS_DISPONIBLE,
  useProfil,
  useSuivi,
} from "../../services/donneesAdmin";

type StatutEquipe =
  | "Brouillon"
  | "Soumise"
  | "Validée"
  | "Refusée";

const statutParEtat: Record<EtatEquipe, StatutEquipe> = {
  brouillon: "Brouillon",
  soumise: "Soumise",
  validee: "Validée",
  refusee: "Refusée",
};

const couleursMembres = ["#CE671F", "#3E7CD5", "#009577", "#A74591", "#6A7189"];

const couleursStatut: Record<StatutEquipe, string> = {
  Brouillon: "bg-[#FBEFD2] text-[#8A5A00]",
  Soumise: "bg-[#E3EAFB] text-[#2153CB]",
  Validée: "bg-[#DFF2E7] text-[#17744B]",
  Refusée: "bg-[#FBE6E3] text-[#C8372D]",
};

export default function FicheEquipeAdmin() {
  const { id } = useParams<{ id: string }>();

  const { openAdminMenu } = useOutletContext<{
    openAdminMenu: () => void;
  }>();

  const suivi = useSuivi();
  const profil = useProfil();

  const [recherche, setRecherche] = useState("");
  const [modal, setModal] = useState<
    "valider" | "refuser" | "attente" | null
  >(null);
  const [motifRefus, setMotifRefus] = useState("");
  const [notification, setNotification] = useState("");

  if (suivi.chargement) return <PageLoader />;

  const equipe = suivi.equipes.find((e) => e.id === Number(id));

  if (!equipe) {
    return (
      <div className="min-h-full bg-white px-4 pb-12 pt-5 font-sans text-[#0A1430] sm:px-7 lg:px-[38px] lg:pt-[31px]">
        <button
          type="button"
          onClick={openAdminMenu}
          aria-label="Ouvrir la navigation"
          className="mb-5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5F6FA] lg:hidden"
        >
          <Menu size={21} />
        </button>
        <Link
          to="/admin/equipes"
          className="inline-flex items-center gap-2 text-[16px] font-semibold text-[#0E1E4A] transition hover:text-[#2F6BF0]"
        >
          <ArrowLeft size={18} />
          Équipes à valider
        </Link>
        <div className="mt-6">
          {suivi.erreur ? (
            <Erreur message={messageBackend(suivi.erreur)} onRetry={suivi.recharger} />
          ) : (
            <p className="text-sm font-bold text-slate-500">Équipe introuvable.</p>
          )}
        </div>
      </div>
    );
  }

  const statut = statutParEtat[equipe.etat];

  const membres = equipe.membres.map((m, index) => ({
    id: m.id_user,
    nom: `${m.prenom} ${m.nom}`,
    initiales: initiales(`${m.prenom} ${m.nom}`),
    filiere: m.filiere ?? "Non renseignée",
    niveau: m.niveau ?? "–",
    matricule: m.matricule ?? "",
    email: m.email,
    numero: m.numero,
    chef: m.est_chef,
    couleur: couleursMembres[index % couleursMembres.length],
  }));

  const texte = recherche.trim().toLocaleLowerCase("fr");
  const membresFiltres = membres.filter((membre) =>
    `${membre.nom} ${membre.filiere} ${membre.niveau} ${membre.matricule}`
      .toLocaleLowerCase("fr")
      .includes(texte)
  );

  const verifications = equipe.conditions?.map((condition) => ({
    code: condition.code,
    titre: condition.libelle,
    description: condition.detail || (condition.ok ? "Conforme" : "Manquant"),
    conforme: condition.ok,
  }));

  const dateAffichee = equipe.soumise_le
    ? `SOUMISE LE ${dateLongue(equipe.soumise_le).toUpperCase()}`
    : equipe.cree_le
      ? `CRÉÉE LE ${dateLongue(equipe.cree_le).toUpperCase()}`
      : "NON SOUMISE";

  function confirmerDecision() {
    setModal(null);
    setMotifRefus("");
    setNotification(DECISION_INDISPONIBLE);
  }

  return (
    <div className="min-h-full bg-white px-4 pb-12 pt-5 font-sans text-[#0A1430] sm:px-7 lg:px-[38px] lg:pt-[31px]">

      {/* =========== HEADER =========== */}

      <header className="flex flex-wrap items-center justify-between gap-4">

        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={openAdminMenu}
            aria-label="Ouvrir la navigation"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5F6FA] lg:hidden"
          >
            <Menu size={21} />
          </button>

          <label className="flex h-[57px] w-full max-w-[450px] items-center gap-3 rounded-full bg-[#F5F6FA] px-[22px]">
            <span className="sr-only">
              Rechercher un membre
            </span>

            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher un membre..."
              className="min-w-0 flex-1 bg-transparent text-[15px] font-medium text-[#0A1430] outline-none placeholder:text-[#8C98B5]"
            />

            <Search
              size={17}
              className="shrink-0 text-[#8996B5]"
            />
          </label>
        </div>

        <div className="flex items-center gap-[15px]">
          <span
            aria-label="Messagerie"
            className="relative flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#F6F7FB]"
          >
            <Mail size={20} strokeWidth={2.5} />
          </span>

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

      {/* =========== CONTENU =========== */}

      <main className="mx-auto mt-[56px] w-full max-w-[1550px] lg:mt-[59px]">

        {/* RETOUR */}

        <Link
          to="/admin/equipes"
          className="inline-flex items-center gap-2 text-[16px] font-semibold text-[#0E1E4A] transition hover:text-[#2F6BF0]"
        >
          <ArrowLeft size={18} />
          Équipes à valider
        </Link>

        {/* TITRE DE L'ÉQUIPE + BADGES */}

        <div className="mt-[23px]">
          <p className="text-[15px] font-semibold uppercase tracking-[0.01em] text-[#D95613]">
            {libelleCategorie(equipe.categorie.titre)} · {dateAffichee}
          </p>

          <div className="mt-[6px] flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-[37px] font-black leading-[1.15] tracking-[-0.035em] text-[#0E1E4A] sm:text-[50px]">
              {equipe.nom}
            </h1>

            <div className="flex flex-wrap items-center gap-3">
              {/* Badge Statut */}
              <span
                className={`inline-flex items-center gap-2 rounded-full px-[17px] py-[9px] text-[15px] font-bold ${couleursStatut[statut]}`}
              >
                <span className="h-[10px] w-[10px] rounded-full bg-current" />
                {statut}
              </span>
            </div>
          </div>
        </div>

        {/* =========== CARTE DOSSIER PROJET =========== */}

        <section aria-labelledby="section-projet" className="mt-[26px]">
          <div className="overflow-hidden rounded-[26px] border border-[#E1E7F3] bg-gradient-to-br from-[#FAFCFF] via-white to-[#F5F8FE] p-6 shadow-sm transition hover:shadow-md sm:p-7">
            {/* Entête du bloc projet */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E9EFF9] pb-5">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFEFE5] text-[#D95613] shadow-sm">
                  <FileText size={24} strokeWidth={2.4} />
                </div>
                <div>
                  <h2 id="section-projet" className="text-[20px] font-extrabold text-[#0E1E4A]">
                    Dossier de projet de l'équipe
                  </h2>
                  <p className="mt-0.5 text-[13px] text-[#6A7189]">
                    Fichier officiel soumis par l'équipe pour examen et évaluation par le jury
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-[#E6EDF8] bg-white p-4 text-[14px] font-medium text-[#7180A0] shadow-sm sm:p-5">
              {PAS_DISPONIBLE}
            </div>

            {statut === "Refusée" && (
              <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-[#FCDAD7] bg-[#FFF5F5] p-4 text-[13px] text-[#C8372D]">
                <AlertCircle size={20} className="shrink-0" />
                <div>
                  <p className="font-extrabold">Équipe actuellement refusée</p>
                  <p className="text-[12px] text-[#8C231C]">
                    {equipe.motif_refus ? `Motif : ${equipe.motif_refus}` : "Aucun motif renseigné."}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* TABLEAU + CONFORMITÉ */}

        <div className="mt-[27px] grid grid-cols-1 items-start gap-[40px] xl:grid-cols-[minmax(0,1.85fr)_minmax(270px,1fr)] xl:gap-[45px]">

          {/* TABLEAU MEMBRES */}

          <div className="min-w-0">
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[570px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E5E5E5]">
                    <th className="pb-[14px] pl-[24px] pr-3 font-mono text-[12px] font-medium uppercase text-[#67799E]">
                      MEMBRE
                    </th>
                    <th className="pb-[14px] pr-3 font-mono text-[12px] font-medium uppercase text-[#67799E]">
                      FILIÈRE
                    </th>
                    <th className="pb-[14px] pr-3 font-mono text-[12px] font-medium uppercase text-[#67799E]">
                      NIVEAU
                    </th>
                    <th className="pb-[14px] font-mono text-[12px] font-medium uppercase text-[#67799E]">
                      CHARTES
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {membresFiltres.map((membre) => (
                    <tr
                      key={membre.id}
                      className="h-[66px] border-b border-[#E9E9E9]"
                    >
                      <td className="py-[11px] pl-[24px] pr-3">
                        <div className="flex items-center gap-[11px]">
                          <span
                            className="flex h-[37px] w-[37px] shrink-0 items-center justify-center rounded-full font-mono text-[13px] font-bold text-white"
                            style={{
                              backgroundColor: membre.couleur,
                            }}
                          >
                            {membre.initiales}
                          </span>

                          <span className="flex min-w-0 flex-col">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="text-[15px] font-extrabold leading-[1.3] text-[#0A1430]">
                                {membre.nom}
                              </span>

                              {membre.chef && (
                                <span className="shrink-0 rounded-full bg-[#FFF1CE] px-[10px] py-[4px] text-[12px] font-bold text-[#956200]">
                                  Chef
                                </span>
                              )}
                            </span>

                            <span className="flex flex-wrap gap-x-3 text-[12px] font-medium text-[#2F6BF0]">
                              {membre.email && (
                                <a href={`mailto:${membre.email}`} className="break-all underline">
                                  {membre.email}
                                </a>
                              )}
                              {membre.numero && (
                                <a href={`tel:${membre.numero.replace(/\s+/g, "")}`} className="underline">
                                  {membre.numero}
                                </a>
                              )}
                            </span>
                          </span>
                        </div>
                      </td>

                      <td className="py-[11px] pr-3 text-[15px] font-medium text-[#354565]">
                        {membre.filiere}
                      </td>

                      <td className="py-[11px] pr-3 text-[15px] font-bold">
                        {membre.niveau}
                      </td>

                      <td className="whitespace-nowrap py-[11px] text-[14px] font-medium text-[#8793B1]">
                        Non disponible
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {membresFiltres.length === 0 && (
                <p className="p-7 text-center text-sm text-[#8793B1]">
                  Aucun membre trouvé.
                </p>
              )}
            </div>
          </div>

          {/* VÉRIFICATIONS */}

          <aside aria-label="Vérification de conformité">
            {!verifications && (
              <p className="py-[13px] text-[14px] font-medium text-[#8A5A00]">
                Conditions momentanément indisponibles
              </p>
            )}
            {verifications?.map((verification) => (
              <div
                key={verification.code}
                className="flex min-h-[81px] items-start gap-[14px] border-b border-[#EBEBEB] py-[13px]"
              >
                <span
                  className={`mt-[3px] flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-white ${
                    verification.conforme
                      ? "bg-[#177A4F]"
                      : "bg-[#DC2626]"
                  }`}
                >
                  {verification.conforme ? (
                    <Check size={22} strokeWidth={2.7} />
                  ) : (
                    <X size={20} strokeWidth={2.7} />
                  )}
                </span>

                <div>
                  <h3 className="text-[15px] font-extrabold text-[#0A1430]">
                    {verification.titre}
                  </h3>

                  <p
                    className={`mt-[3px] text-[14px] font-medium ${
                      verification.conforme
                        ? "text-[#008455]"
                        : "text-[#DC2626]"
                    }`}
                  >
                    {verification.description}
                  </p>
                </div>
              </div>
            ))}
          </aside>
        </div>

        {/* =========== ACTIONS =========== */}

        <div className="mt-[22px] flex flex-wrap items-center gap-[12px]">
          <button
            type="button"
            onClick={() => setModal("valider")}
            disabled={statut !== "Soumise"}
            className="min-h-[59px] rounded-full bg-[#177A4F] px-[28px] text-[16px] font-extrabold text-white transition hover:bg-[#10653F] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Valider l'équipe
          </button>

          <button
            type="button"
            onClick={() => setModal("refuser")}
            disabled={statut !== "Soumise"}
            className="min-h-[59px] rounded-full border border-[#E12F25] bg-white px-[28px] text-[16px] font-bold text-[#CB2720] transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Refuser
          </button>

          <button
            type="button"
            onClick={() => setModal("attente")}
            disabled={statut !== "Soumise"}
            className="min-h-[59px] rounded-full border border-[#0E1E4A] bg-white px-[28px] text-[16px] font-semibold text-[#0E1E4A] transition hover:bg-[#F6F7FA] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Mettre en liste d'attente
          </button>
        </div>

        {notification && (
          <div
            role="status"
            className="mt-5 flex items-center gap-3 rounded-xl bg-[#FBEFD2] p-4 text-sm font-semibold text-[#8A5A00]"
          >
            <CircleCheck size={20} />
            {notification}

            <button
              type="button"
              className="ml-auto"
              onClick={() => setNotification("")}
              aria-label="Fermer le message"
            >
              <X size={18} />
            </button>
          </div>
        )}

      </main>

      {/* =========== MODALE DE DÉCISION =========== */}

      {modal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0A1430]/65 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setModal(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="decision-title"
            className="w-full max-w-[450px] rounded-[25px] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div
                className={`flex h-[49px] w-[49px] items-center justify-center rounded-full ${
                  modal === "valider"
                    ? "bg-[#E6F5EC] text-[#177A4F]"
                    : modal === "refuser"
                      ? "bg-[#FDE8E8] text-[#DC2626]"
                      : "bg-[#FFF2CE] text-[#956200]"
                }`}
              >
                {modal === "valider" ? (
                  <CircleCheck size={26} />
                ) : (
                  <AlertCircle size={26} />
                )}
              </div>

              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Fermer"
                className="rounded-lg p-2 hover:bg-gray-100"
              >
                <X size={21} />
              </button>
            </div>

            <h2
              id="decision-title"
              className="mt-5 text-[23px] font-black text-[#0E1E4A]"
            >
              {modal === "valider"
                ? "Valider l'équipe"
                : modal === "refuser"
                  ? "Refuser la candidature"
                  : "Mettre en liste d'attente"}
            </h2>

            <p className="mt-2 text-[14px] text-[#6A7189]">
              Vous êtes sur le point de modifier le statut
              de l'équipe <strong>{equipe.nom}</strong>.
            </p>

            {modal === "refuser" && (
              <label className="mt-5 block">
                <span className="mb-2 block text-[14px] font-bold">
                  Motif du refus
                </span>

                <textarea
                  value={motifRefus}
                  onChange={(event) =>
                    setMotifRefus(event.target.value)
                  }
                  rows={4}
                  placeholder="Précisez le motif du refus..."
                  className="w-full resize-none rounded-xl border border-[#DFE3EB] p-3 text-sm outline-none focus:border-[#2F6BF0]"
                />
              </label>
            )}

            <p className="mt-4 text-xs text-[#8793B1]">
              La validation et le refus ne sont pas encore
              disponibles : rien ne sera enregistré.
            </p>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-xl bg-[#F2F4F8] px-5 py-3 text-sm font-bold"
              >
                Annuler
              </button>

              <button
                type="button"
                onClick={confirmerDecision}
                disabled={
                  modal === "refuser" &&
                  !motifRefus.trim()
                }
                className={`rounded-xl px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40 ${
                  modal === "valider"
                    ? "bg-[#177A4F]"
                    : modal === "refuser"
                      ? "bg-[#DC2626]"
                      : "bg-[#0E1E4A]"
                }`}
              >
                Confirmer
              </button>
            </div>
          </section>
        </div>
      )}

    </div>
  );
}
