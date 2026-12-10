import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { valideDateHeure } from "./validation.js";
import { COLONNES_PLAGE, libelleDePlage, lireSeances } from "./scanPostes.js";
import { debutJour } from "./scans.js";

// Planning et statistiques de la personne connectée (application bénévole) :
// toute la journée, plages terminées comprises, avec les compteurs de scans.
// Les heures restent en UTC (Abidjan est en UTC+0). La journée de concours
// commence à 5 h. Voir docs/api-scan.md.

const db = () => getSupabaseAdmin();
const JOUR_MS = 86_400_000;

// Fenêtre par défaut : la journée de concours en cours.
function fenetre({ du, au }, maintenant = new Date()) {
  const debut = du ? valideDateHeure(du, "du") : debutJour(maintenant);
  const fin = au ? valideDateHeure(au, "au") : new Date(debut.getTime() + JOUR_MS);
  if (fin <= debut) throw new HttpError(400, "La fin doit être après le début.", "plage_invalide");
  if (fin - debut > 31 * JOUR_MS) throw new HttpError(400, "La période ne dépasse pas 31 jours.", "plage_invalide");
  return { debut, fin };
}

async function plagesDe(idUser, debut, fin) {
  const { data, error } = await db()
    .from("planning_scan")
    .select(COLONNES_PLAGE)
    .eq("id_user", idUser)
    .is("annule_le", null)
    .gt("fin", debut.toISOString())
    .lt("debut", fin.toISOString())
    .order("debut", { ascending: true })
    .limit(200);
  if (error) throw erreurBase(error, "lecture du planning");
  return data ?? [];
}

// Compteurs par plage : valides (scans acceptés et mouvements de matériel),
// deja_scannes et refuses (scan_tentative).
async function compteurs(idsPlages) {
  const parPlage = new Map(idsPlages.map((id) => [id, { valides: 0, deja_scannes: 0, refuses: 0 }]));
  if (!idsPlages.length) return parPlage;
  const [scans, mouvements, tentatives] = await Promise.all([
    db().from("activite").select("id_planning").in("id_planning", idsPlages).is("annule_le", null).limit(50000),
    db().from("materiel_mouvement").select("id_planning").in("id_planning", idsPlages).limit(50000),
    db().from("scan_tentative").select("id_planning, resultat").in("id_planning", idsPlages).limit(50000),
  ]);
  if (scans.error) throw erreurBase(scans.error, "lecture des scans");
  if (mouvements.error) throw erreurBase(mouvements.error, "lecture des mouvements");
  if (tentatives.error) throw erreurBase(tentatives.error, "lecture des tentatives");
  for (const l of [...(scans.data ?? []), ...(mouvements.data ?? [])]) parPlage.get(l.id_planning).valides += 1;
  for (const t of tentatives.data ?? []) {
    const c = parPlage.get(t.id_planning);
    if (t.resultat === "deja_scanne") c.deja_scannes += 1;
    else c.refuses += 1;
  }
  return parPlage;
}

function totaux(plages, parPlage) {
  const heures = plages.reduce((s, p) => s + (Date.parse(p.fin) - Date.parse(p.debut)) / 3_600_000, 0);
  const scans = [...parPlage.values()].reduce((s, c) => s + c.valides, 0);
  return { postes: plages.length, heures: Math.round(heures * 10) / 10, scans };
}

// Plages de la personne sur la période (?du=&au= en ISO ; par défaut, la journée
// de concours en cours), du plus tôt au plus tard.
export async function monPlanning(ctx, { du, au } = {}) {
  const maintenant = Date.now();
  const { debut, fin } = fenetre({ du, au });
  const plages = await plagesDe(ctx.user.id, debut, fin);
  const seances = await lireSeances(plages.map((p) => p.id_seance));
  const parPlage = await compteurs(plages.map((p) => p.id));

  const contextes = [...new Set(plages.filter((p) => p.type_poste === "repas").map((p) => p.contexte_repas))];
  const horaires = new Map();
  if (contextes.length) {
    const { data, error } = await db()
      .from("horaire_repas")
      .select("contexte, heure_debut, heure_fin")
      .in("contexte", contextes);
    if (error) throw erreurBase(error, "lecture des horaires de repas");
    for (const h of data ?? []) horaires.set(h.contexte, h);
  }

  return {
    status: "ok",
    du: debut.toISOString(),
    au: fin.toISOString(),
    stats: totaux(plages, parPlage),
    plages: plages.map((p) => {
      const seance = p.id_seance ? (seances.get(p.id_seance) ?? null) : null;
      const horaire = p.type_poste === "repas" ? (horaires.get(p.contexte_repas) ?? null) : null;
      const statut =
        Date.parse(p.fin) <= maintenant ? "termine" : Date.parse(p.debut) <= maintenant ? "en_cours" : "a_venir";
      return {
        id: p.id,
        debut: p.debut,
        fin: p.fin,
        type_poste: p.type_poste,
        libelle: libelleDePlage(p, seances),
        contexte_repas: p.contexte_repas,
        formation: seance,
        lieu: seance?.lieu ?? null,
        horaire_repas: horaire,
        statut,
        stats: parPlage.get(p.id),
      };
    }),
  };
}

// Postes, heures et scans validés d'un jour (?jour=AAAA-MM-JJ, journée de
// concours de 5 h à 5 h ; par défaut, aujourd'hui).
export async function mesStats(ctx, { jour } = {}) {
  let debut;
  if (jour) {
    if (typeof jour !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(jour.trim())) {
      throw new HttpError(400, "Le champ « jour » est invalide.", "champ_invalide");
    }
    debut = new Date(`${jour.trim()}T05:00:00Z`);
    if (Number.isNaN(debut.getTime())) throw new HttpError(400, "Le champ « jour » est invalide.", "champ_invalide");
  } else {
    debut = debutJour(new Date());
  }
  const fin = new Date(debut.getTime() + JOUR_MS);
  const plages = await plagesDe(ctx.user.id, debut, fin);
  const parPlage = await compteurs(plages.map((p) => p.id));
  return { status: "ok", jour: debut.toISOString().slice(0, 10), ...totaux(plages, parPlage) };
}
