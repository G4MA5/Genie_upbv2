import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { aRole } from "./permissions.js";
import { debutJour } from "./scans.js";

// Affluence sur le site, en temps réel : ce qu'on attend (badges actifs) face à
// ce qu'on a réellement (scans d'entrée et de sortie de la journée de concours).
//
//   attendus   badges actifs de cette catégorie de personnes (une personne = un badge actif)
//   entres     personnes qui ont au moins une entrée valide aujourd'hui
//   sur_place  entrées dont le dernier passage du jour est une entrée (pas de sortie après)
//   sortis     entrés puis ressortis
//   absents    attendus qui ne sont pas encore entrés
//
// Un scan annulé n'est pas compté. La journée repart à zéro à 5 h (debutJour).
//
// cumul : personnes DIFFÉRENTES entrées sur toute la compétition (quelqu'un qui
// vient quatre jours compte une fois), avec le détail jour par jour. À partir du
// premier jour (EVENEMENT_DEBUT) ; avant cette date, tous les scans sont comptés
// pour pouvoir essayer.

const TYPES = [
  ["participant", "Participants"],
  ["invite", "Invités"],
  ["jure", "Jurés"],
  ["encadreur", "Encadreurs"],
  ["formateur", "Formateurs"],
  ["organisateur", "Organisateurs"],
  ["partenaire", "Partenaires"],
  ["benevole", "Bénévoles"],
];
const PAGE = 1000;
const LOT = 200;
const DUREE_CACHE = 15_000;
const ROLES_RESPONSABLES = ["super_user", "pco", "resp_categorie", "resp_commission"];

let cache = null; // { jusqua, jour, corps }

export function peutVoirAffluence(ctx) {
  return aRole(ctx, ...ROLES_RESPONSABLES);
}

async function derniersPassages(base, depuis) {
  const dernier = new Map(); // id_qrcode -> type du dernier passage
  for (let debut = 0; ; debut += PAGE) {
    const { data, error } = await base
      .from("activite")
      .select("id_qrcode, type_event")
      .in("type_event", ["entree", "sortie"])
      .is("annule_le", null)
      .gte("date_heure", depuis.toISOString())
      .order("date_heure", { ascending: true })
      .order("id", { ascending: true })
      .range(debut, debut + PAGE - 1);
    if (error) throw erreurBase(error, "lecture des passages du jour");
    for (const l of data ?? []) dernier.set(l.id_qrcode, l.type_event);
    if ((data?.length ?? 0) < PAGE) return dernier;
  }
}

async function toutesLesEntrees(base, depuis) {
  const lignes = [];
  for (let debut = 0; ; debut += PAGE) {
    let requete = base
      .from("activite")
      .select("id_qrcode, date_heure")
      .eq("type_event", "entree")
      .is("annule_le", null);
    if (depuis) requete = requete.gte("date_heure", depuis.toISOString());
    const { data, error } = await requete.order("id", { ascending: true }).range(debut, debut + PAGE - 1);
    if (error) throw erreurBase(error, "lecture des entrées de la compétition");
    lignes.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return lignes;
  }
}

// Une personne = un id_user : un badge réémis ne la compte pas deux fois.
function cumuler(entrees, badges, depuis) {
  const personnes = new Map(); // id_user -> type de badge
  const jours = new Map(); // jour -> ensemble de personnes
  for (const e of entrees) {
    const badge = badges.get(e.id_qrcode);
    if (!badge?.id_user || !TYPES.some(([type]) => type === badge.type)) continue;
    personnes.set(badge.id_user, badge.type);
    const jour = debutJour(new Date(e.date_heure)).toISOString().slice(0, 10);
    if (!jours.has(jour)) jours.set(jour, new Set());
    jours.get(jour).add(badge.id_user);
  }
  const types = [...personnes.values()];
  return {
    depuis: depuis ? depuis.toISOString().slice(0, 10) : null,
    total: personnes.size,
    par_type: TYPES.map(([type, libelle]) => ({ type, libelle, personnes: types.filter((t) => t === type).length })),
    par_jour: [...jours].sort().map(([jour, ids]) => ({ jour, personnes: ids.size })),
  };
}

export async function affluence(ctx, maintenant = new Date()) {
  if (!peutVoirAffluence(ctx)) {
    throw new HttpError(403, "Vous n'avez pas le droit de voir l'affluence.", "acces_refuse");
  }
  const depuis = debutJour(maintenant);
  if (cache && cache.jusqua > maintenant.getTime() && cache.jour === depuis.getTime()) return cache.corps;

  const base = getSupabaseAdmin();
  const premierJour = new Date(`${process.env.EVENEMENT_DEBUT?.trim() || "2027-01-27"}T05:00:00Z`);
  const debutCompetition = maintenant >= premierJour ? premierJour : null;
  const [dernier, entrees, attendusParType] = await Promise.all([
    derniersPassages(base, depuis),
    toutesLesEntrees(base, debutCompetition),
    Promise.all(
      TYPES.map(async ([type]) => {
        const { count, error } = await base
          .from("qrcode")
          .select("id", { count: "exact", head: true })
          .eq("type", type)
          .eq("actif", true)
          .not("id_user", "is", null);
        if (error) throw erreurBase(error, "comptage des badges");
        return count ?? 0;
      })
    ),
  ]);

  const ids = [...new Set([...dernier.keys(), ...entrees.map((e) => e.id_qrcode)])];
  const badges = new Map();
  for (let i = 0; i < ids.length; i += LOT) {
    const { data, error } = await base.from("qrcode").select("id, type, id_user").in("id", ids.slice(i, i + LOT));
    if (error) throw erreurBase(error, "lecture des badges scannés");
    for (const q of data ?? []) badges.set(q.id, q);
  }

  const lignes = TYPES.map(([type, libelle], i) => ({ type, libelle, attendus: attendusParType[i], entres: 0, sur_place: 0, sortis: 0 }));
  const parType = new Map(lignes.map((l) => [l.type, l]));
  for (const [idQr, evenement] of dernier) {
    const ligne = parType.get(badges.get(idQr)?.type);
    if (!ligne) continue; // badge de matériel ou type inconnu : pas une personne
    ligne.entres += 1;
    if (evenement === "entree") ligne.sur_place += 1;
    else ligne.sortis += 1;
  }
  for (const l of lignes) l.absents = Math.max(l.attendus - l.entres, 0);

  const somme = (cle) => lignes.reduce((n, l) => n + l[cle], 0);
  const corps = {
    status: "ok",
    mis_a_jour_le: maintenant.toISOString(),
    depuis: depuis.toISOString(),
    total: {
      attendus: somme("attendus"),
      entres: somme("entres"),
      sur_place: somme("sur_place"),
      sortis: somme("sortis"),
      absents: somme("absents"),
    },
    par_type: lignes,
    cumul: cumuler(entrees, badges, debutCompetition),
  };
  cache = { jusqua: maintenant.getTime() + DUREE_CACHE, jour: depuis.getTime(), corps };
  return corps;
}
