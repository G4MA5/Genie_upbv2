import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";

import { messageBackend, useDroits } from "../../../services/droits";
import { formationsApi, Seance } from "../../../services/formations";
import { useCategories } from "../../../services/categories";
import { libelleCategorie } from "../../../services/donneesAdmin";
import { useRessource } from "../../../services/cache";
import { hhmm, plageHoraire } from "../../../lib/heures";
import { Chargement, Erreur } from "../../../components/ui/EtatRequete";

const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
// Une couleur par catégorie : fond clair, texte et pastille.
const COULEURS = [
  { fond: "bg-[#E0E9FF]", texte: "text-[#2457D5]", point: "bg-[#2F63D0]", bord: "border-[#2F63D0]" },
  { fond: "bg-[#FFE9D6]", texte: "text-[#C86820]", point: "bg-[#ED7327]", bord: "border-[#ED7327]" },
  { fond: "bg-[#DDF3E8]", texte: "text-[#177A4F]", point: "bg-[#008F72]", bord: "border-[#008F72]" },
  { fond: "bg-[#EBE0FA]", texte: "text-[#5B34A0]", point: "bg-[#7044B7]", bord: "border-[#7044B7]" },
  { fond: "bg-[#FBEFD2]", texte: "text-[#8A5A00]", point: "bg-[#F2C45A]", bord: "border-[#F2C45A]" },
];
const couleurDe = (s: Seance) => COULEURS[Math.abs(s.id_categorie) % COULEURS.length];

const cle = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Planning des séances de formation, présenté en calendrier mensuel. */
export default function PlanningFormations() {
  const { droits } = useDroits();
  const { titre: titreCategorie } = useCategories(!!droits?.equipes_suivre);
  const nomCategorie = (x: Seance) => {
    const titre = typeof x.categorie === 'string' ? x.categorie : x.categorie?.titre;
    return titre ? libelleCategorie(titre) : titreCategorie(x.id_categorie);
  };
  const aujourdhui = new Date();
  const [mois, setMois] = useState(new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), 1));
  const [choisi, setChoisi] = useState<string>(cle(aujourdhui));
  const [seanceId, setSeanceId] = useState<number | null>(null);

  const du = cle(mois);
  const au = cle(new Date(mois.getFullYear(), mois.getMonth() + 1, 0));
  const liste = useRessource(
    droits?.formations_voir ? `planning:${du}` : null,
    () => formationsApi.lister({ du, au, page: 1, limite: 200 }),
    20_000
  );

  const parJour = useMemo(() => {
    const m = new Map<string, Seance[]>();
    for (const s of liste.donnees?.formations ?? []) {
      m.set(s.date_seance, [...(m.get(s.date_seance) ?? []), s]);
    }
    for (const v of m.values()) v.sort((a, b) => (a.heure_debut ?? '99').localeCompare(b.heure_debut ?? '99'));
    return m;
  }, [liste.donnees]);

  // Cases du mois, en commençant le lundi
  const decalage = (mois.getDay() + 6) % 7;
  const nbJours = new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate();
  const cases: (Date | null)[] = [
    ...Array(decalage).fill(null),
    ...Array.from({ length: nbJours }, (_, i) => new Date(mois.getFullYear(), mois.getMonth(), i + 1)),
  ];
  while (cases.length % 7 !== 0) cases.push(null);

  const titreMois = mois.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  const duJour = parJour.get(choisi) ?? [];
  const detail = duJour.find((x) => x.id === seanceId) ?? null;

  return (
    <div className="mx-auto mt-[32px] w-full max-w-[1550px] pb-10 text-[#0E1E4A]">
      <Link
        to="/admin/formations"
        className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#34476B] hover:text-[#2F6BF0]"
      >
        <ArrowLeft size={18} />
        Retour aux formations
      </Link>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-[14px] text-[#2F6BF0]">R2a</span>
          <h1 className="mt-2 text-[35px] font-black tracking-[-0.035em] sm:text-[43px] lg:text-[46px]">Planning</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Mois précédent"
            onClick={() => setMois(new Date(mois.getFullYear(), mois.getMonth() - 1, 1))}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F5F6FA] hover:bg-[#E7EDF7]"
          >
            <ChevronLeft size={20} />
          </button>
          <span className="min-w-[150px] text-center text-[18px] font-black capitalize">{titreMois}</span>
          <button
            type="button"
            aria-label="Mois suivant"
            onClick={() => setMois(new Date(mois.getFullYear(), mois.getMonth() + 1, 1))}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F5F6FA] hover:bg-[#E7EDF7]"
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </div>

      {droits && !droits.formations_voir && (
        <p className="mt-8 text-[15px] font-medium text-[#7783A0]">Le planning est réservé aux responsables des formations.</p>
      )}
      {liste.erreur != null && <div className="mt-6"><Erreur message={messageBackend(liste.erreur)} onRetry={liste.recharger} /></div>}
      {liste.chargement && !liste.donnees && <div className="mt-6"><Chargement /></div>}

      {droits?.formations_voir && (
        <div className="mt-6 grid grid-cols-1 gap-[34px] lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-black uppercase tracking-wide text-[#8993AE]">
              {JOURS.map((j) => <span key={j} className="py-2">{j}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cases.map((d, i) => {
                if (!d) return <div key={i} className="min-h-[64px] sm:min-h-[92px]" />;
                const k = cle(d);
                const seances = parJour.get(k) ?? [];
                const estChoisi = k === choisi;
                const estAujourdhui = k === cle(aujourdhui);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => { setChoisi(k); setSeanceId(null); }}
                    className={`flex min-h-[64px] flex-col items-start gap-1 rounded-[14px] border-2 p-1.5 text-left transition-colors sm:min-h-[92px] sm:p-2 ${
                      estChoisi
                        ? "border-[#0E1E4A] bg-[#0E1E4A] text-white"
                        : seances.length > 0
                          ? "border-[#BFD0F5] bg-[#EEF3FF] hover:bg-[#E0E9FF]"
                          : "border-transparent bg-[#F6F7FA] hover:bg-[#E7EDF7]"
                    }`}
                  >
                    <span className={`text-[13px] font-extrabold ${estAujourdhui && !estChoisi ? "rounded-full bg-[#2457D5] px-1.5 text-white" : ""}`}>
                      {d.getDate()}
                    </span>
                    {seances.slice(0, 2).map((x) => (
                      <span
                        key={x.id}
                        className={`hidden w-full truncate rounded-md px-1.5 py-0.5 text-[10px] font-extrabold sm:block ${couleurDe(x).fond} ${couleurDe(x).texte}`}
                      >
                        {hhmm(x.heure_debut)} {x.titre}
                      </span>
                    ))}
                    {seances.length > 0 && (
                      <span className="mt-auto flex flex-wrap items-center gap-1">
                        {seances.slice(0, 4).map((x) => (
                          <span key={x.id} className={`h-2 w-2 rounded-full ${couleurDe(x).point} sm:hidden`} />
                        ))}
                        <span className={`text-[10px] font-extrabold sm:text-[11px] ${estChoisi ? "text-[#F2C45A]" : "text-[#2457D5]"}`}>
                          {seances.length > 2 ? `+${seances.length - 2} · ` : ""}{seances.length} séance{seances.length > 1 ? "s" : ""}
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <aside className="min-w-0">
            <h2 className="mb-4 text-[20px] font-black capitalize tracking-[-0.02em]">
              {new Date(`${choisi}T00:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
            </h2>
            <div className="border-t border-[#ECECE7]">
              {duJour.length === 0 && (
                <p className="border-b border-[#ECECE7] py-[24px] text-[15px] font-medium text-[#7783A0]">Aucune séance ce jour.</p>
              )}
              {duJour.map((x) => {
                const c = couleurDe(x);
                const actif = x.id === seanceId;
                return (
                  <button
                    key={x.id}
                    type="button"
                    onClick={() => setSeanceId(actif ? null : x.id)}
                    className={`flex w-full gap-3 border-b border-[#ECECE7] py-[16px] pl-3 text-left transition-colors hover:bg-[#F6F7FA] ${actif ? "bg-[#F6F7FA]" : ""}`}
                  >
                    <span className={`w-1.5 shrink-0 self-stretch rounded-full ${c.point}`} />
                    <span className="min-w-0">
                      <span className="block font-mono text-[13px] font-bold text-[#2E67FF]">
                        {plageHoraire(x.heure_debut, x.heure_fin)}
                      </span>
                      <span className="mt-1 block text-[17px] font-black tracking-[-0.01em]">{x.titre}</span>
                      <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${c.fond} ${c.texte}`}>
                        {nomCategorie(x)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {detail && (
              <div className="mt-5 rounded-[27px] bg-[#0E1E4A] p-6 text-white">
                <p className="font-mono text-[12px] font-bold uppercase tracking-[0.025em] text-[#F2C45A]">
                  {nomCategorie(detail)}
                </p>
                <h3 className="mt-2 text-[24px] font-black leading-tight tracking-[-0.02em]">{detail.titre}</h3>
                <dl className="mt-4 space-y-3 text-[15px]">
                  <div>
                    <dt className="text-[12px] font-bold uppercase text-[#A9B8E0]">Date</dt>
                    <dd className="font-semibold capitalize">
                      {new Date(`${detail.date_seance}T00:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] font-bold uppercase text-[#A9B8E0]">Horaire</dt>
                    <dd className="font-semibold">{plageHoraire(detail.heure_debut, detail.heure_fin)}</dd>
                  </div>
                  <div>
                    <dt className="text-[12px] font-bold uppercase text-[#A9B8E0]">Lieu</dt>
                    <dd className="font-semibold">{detail.lieu ?? "Non précisé"}</dd>
                  </div>
                  <div>
                    <dt className="text-[12px] font-bold uppercase text-[#A9B8E0]">Formateur</dt>
                    <dd className="font-semibold">
                      {detail.formateur ? `${detail.formateur.prenom ?? ""} ${detail.formateur.nom ?? ""}`.trim() : "Non désigné"}
                    </dd>
                  </div>
                </dl>
                {detail.lien_visio && (
                  <a
                    href={detail.lien_visio}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 flex min-h-[48px] items-center justify-center rounded-[14px] bg-gradient-to-b from-[#FF9A3D] to-[#E8621A] px-4 font-extrabold text-white no-underline"
                  >
                    Rejoindre en visio
                  </a>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
