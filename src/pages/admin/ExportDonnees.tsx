import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Mail, Menu, Check, ArrowDownToLine, FileText, FileSpreadsheet } from "lucide-react";

import { Erreur } from "../../components/ui/EtatRequete";
import { messageBackend, useDroits } from "../../services/droits";
import { messageErreur } from "../../services/api";
import { ETATS_EQUIPE, EtatEquipe, LIBELLES_ETATS } from "../../services/suivi";
import { libelleCategorie, useProfil, useSuivi } from "../../services/donneesAdmin";
import { ContenuExport, FormatExport, telechargerExport } from "../../services/exports";

const CONTENUS: { cle: ContenuExport; titre: string; aide: string }[] = [
  { cle: "equipes", titre: "Équipes", aide: "Une ligne par équipe" },
  { cle: "participants", titre: "Participants", aide: "Nom, prénom, filière, niveau, équipe" },
  { cle: "personnel", titre: "Personnel", aide: "Responsables, bénévoles, formateurs, encadreurs" },
];

const FAMILLES = [
  ["responsables", "PCO, chefs de catégorie et chefs de comité"],
  ["benevoles", "Bénévoles"],
  ["formateurs", "Formateurs"],
  ["encadreurs", "Encadreurs"],
  ["jures", "Jurés"],
  ["partenaires", "Partenaires"],
  ["tous", "Tout le personnel"],
];

const FORMATS: { cle: FormatExport; titre: string }[] = [
  { cle: "pdf", titre: "PDF" },
  { cle: "docx", titre: "Word" },
  { cle: "xlsx", titre: "Excel" },
];

const CHAMP =
  "h-[56px] w-full rounded-[15px] border border-[#D6D2C8] bg-white px-4 text-[15px] font-semibold text-[#0A1430] outline-none focus:border-[#2F6BF0]";

function Case({ actif, onChange, children }: { actif: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label className={`inline-flex min-h-[48px] cursor-pointer items-center gap-[10px] rounded-full border-[1.5px] px-[15px] text-[15px] font-semibold text-[#0A1430] ${actif ? "border-[#0E1E4A]" : "border-[#B5B8C4]"}`}>
      <input type="checkbox" checked={actif} onChange={onChange} className="peer sr-only" />
      <span className={`flex h-[23px] w-[23px] shrink-0 items-center justify-center rounded-[6px] border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-[#2F6BF0] ${actif ? "border-[#0E1E4A] bg-[#0E1E4A] text-white" : "border-[#B5B8C4] bg-white text-transparent"}`}>
        <Check size={16} strokeWidth={3} />
      </span>
      <span>{children}</span>
    </label>
  );
}

export default function ExportDonnees() {
  const { openAdminMenu } = useOutletContext<{
    openAdminMenu: () => void;
  }>();

  const suivi = useSuivi();
  const profil = useProfil();
  const { droits } = useDroits();
  const categories = suivi.donnees?.categories ?? [];
  const contenus = CONTENUS.filter((c) => c.cle !== "personnel" || droits?.personnel_gerer);

  const [contenu, setContenu] = useState<ContenuExport>("participants");
  const [categorie, setCategorie] = useState("");
  const [etats, setEtats] = useState<EtatEquipe[]>(ETATS_EQUIPE);
  const [parEquipe, setParEquipe] = useState(true);
  const [sansEquipe, setSansEquipe] = useState(true);
  const [famille, setFamille] = useState("responsables");
  const [enCours, setEnCours] = useState<FormatExport | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  const personnel = contenu === "personnel";
  // Les participants sans équipe ne figurent que dans l'export complet.
  const proposeSansEquipe =
    contenu === "participants" && !categorie && etats.length === ETATS_EQUIPE.length && droits?.categories_suivies === null;

  const basculer = (e: EtatEquipe) =>
    setEtats((actuels) => (actuels.includes(e) ? actuels.filter((x) => x !== e) : [...actuels, e]));

  async function exporter(format: FormatExport) {
    setMessage(null);
    setEnCours(format);
    try {
      await telechargerExport(
        personnel
          ? { contenu, format, famille }
          : {
              contenu,
              format,
              categorie: categorie ? Number(categorie) : undefined,
              etats: etats.join(","),
              par_equipe: parEquipe ? 1 : 0,
              sans_equipe: proposeSansEquipe && sansEquipe ? 1 : 0,
            }
      );
      setMessage({ ok: true, texte: "Le fichier a été téléchargé." });
    } catch (e) {
      setMessage({ ok: false, texte: messageErreur(e) });
    } finally {
      setEnCours(null);
    }
  }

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
      <header className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={openAdminMenu}
          aria-label="Ouvrir la navigation"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5F6FA] lg:invisible"
        >
          <Menu size={21} />
        </button>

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
              <p className="text-[17px] font-extrabold leading-tight text-[#0A1430]">
                {profil.nom}
              </p>

              <p className="mt-1 text-[12px] text-[#8290AF]">
                {profil.role}
              </p>
            </div>
          </div>

        </div>
      </header>

      <main className="mx-auto mt-10 w-full max-w-[900px]">
        <h1 className="text-[34px] font-black leading-[1.15] tracking-[-0.035em] text-[#0E1E4A] sm:text-[43px]">
          Exporter les listes
        </h1>

        <section className="mt-[27px] flex flex-col gap-[22px]">
          <fieldset>
            <legend className="mb-2 text-[15px] font-semibold">Que voulez-vous exporter ?</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {contenus.map((c) => (
                <label key={c.cle} className={`cursor-pointer rounded-[18px] border-2 p-4 ${contenu === c.cle ? "border-[#0E1E4A] bg-[#F1F5FC]" : "border-[#E1E6F0]"}`}>
                  <input type="radio" name="contenu" checked={contenu === c.cle} onChange={() => { setContenu(c.cle); setMessage(null); }} className="peer sr-only" />
                  <span className="block text-[17px] font-black peer-focus-visible:underline">{c.titre}</span>
                  <span className="mt-1 block text-[13px] font-medium text-[#6A7189]">{c.aide}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {personnel ? (
            <label className="flex flex-col gap-[7px]">
              <span className="text-[15px] font-semibold">Qui ?</span>
              <select value={famille} onChange={(e) => setFamille(e.target.value)} className={CHAMP}>
                {FAMILLES.map(([cle, libelle]) => <option key={cle} value={cle}>{libelle}</option>)}
              </select>
            </label>
          ) : (
            <>
              <label className="flex flex-col gap-[7px]">
                <span className="text-[15px] font-semibold">Catégorie</span>
                <select value={categorie} onChange={(e) => setCategorie(e.target.value)} className={CHAMP}>
                  <option value="">Toutes les catégories</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{libelleCategorie(c.titre)}</option>)}
                </select>
              </label>

              <fieldset>
                <legend className="mb-2 text-[15px] font-semibold">Statuts des équipes</legend>
                <div className="flex flex-wrap gap-2">
                  {ETATS_EQUIPE.map((e) => (
                    <Case key={e} actif={etats.includes(e)} onChange={() => basculer(e)}>{LIBELLES_ETATS[e]}</Case>
                  ))}
                </div>
              </fieldset>
            </>
          )}

          {contenu === "participants" && (
            <div className="flex flex-wrap gap-2">
              <Case actif={parEquipe} onChange={() => setParEquipe((v) => !v)}>Ranger par équipe</Case>
              {proposeSansEquipe && (
                <Case actif={sansEquipe} onChange={() => setSansEquipe((v) => !v)}>Ajouter les participants sans équipe</Case>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            {FORMATS.map((f) => (
              <button
                key={f.cle}
                type="button"
                onClick={() => exporter(f.cle)}
                disabled={enCours !== null || (!personnel && etats.length === 0)}
                className="flex min-h-[60px] items-center justify-center gap-2 rounded-full bg-[#0E1E4A] px-4 text-[16px] font-extrabold text-white hover:bg-[#1D3573] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {f.cle === "xlsx" ? <FileSpreadsheet size={19} /> : f.cle === "docx" ? <FileText size={19} /> : <ArrowDownToLine size={19} />}
                {enCours === f.cle ? "Préparation..." : f.titre}
              </button>
            ))}
          </div>

          {suivi.erreur ? <Erreur message={messageBackend(suivi.erreur)} onRetry={suivi.recharger} /> : null}

          {message && (
            <p role="status" className={`rounded-xl px-4 py-3 text-[14px] font-semibold ${message.ok ? "bg-[#F1F5FC] text-[#0E1E4A]" : "bg-[#FCE9E7] text-[#B3261E]"}`}>
              {message.texte}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
