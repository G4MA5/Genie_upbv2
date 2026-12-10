import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { exiger, peutGererPostes, peutVoirPostes } from "./permissions.js";
import { valideEntier, valideDateHeure, valideHeure } from "./validation.js";
import { peutScanner } from "./dispositions.js";
import { notifier } from "./notificationsBenevole.js";
import { ouverteAuxPostes } from "./etatSeance.js";

// Postes de scan et plannings. Le comité technique attribue à une personne un
// poste sur une plage horaire (entrée, sortie, repas, matériel, présence
// formation). Une personne n'a qu'un poste à la fois (contrainte de la base).
// Voir docs/api-scan.md et docs/parcours-benevole-scan.md.

const db = () => getSupabaseAdmin();

export const TYPES_POSTE = ["entree", "sortie", "repas", "materiel", "presence_formation"];
export const CONTEXTES_REPAS = ["petit_dejeuner", "dejeuner", "diner"];
const COLONNES_PLAGE =
  "id, id_user, type_poste, contexte_repas, id_seance, debut, fin, rappel_envoye_le, cree_le, annule_le";
const DUREE_MAX_MS = 24 * 3600_000;

function invalide(nom) {
  return new HttpError(400, `Le champ « ${nom} » est invalide.`, "champ_invalide");
}

async function lireSeances(ids) {
  const seances = new Map();
  const liste = [...new Set(ids.filter(Boolean))];
  if (!liste.length) return seances;
  const { data, error } = await db()
    .from("seance")
    .select("id, titre, id_categorie, date_seance, heure_debut, heure_fin, lieu, statut")
    .in("id", liste);
  if (error) throw erreurBase(error, "lecture des formations");
  for (const s of data ?? []) seances.set(s.id, s);
  return seances;
}

const LIBELLE_POSTE = {
  entree: "Entrée",
  sortie: "Sortie",
  repas: "Repas",
  materiel: "Matériel",
  presence_formation: "Présence formation",
};

// Libellé affiché d'une plage : « Entrée », « Repas (déjeuner) », titre de la formation.
function libelleDePlage(p, seances) {
  if (p.type_poste === "presence_formation") {
    return seances?.get(p.id_seance)?.titre ?? LIBELLE_POSTE.presence_formation;
  }
  if (p.type_poste === "repas" && p.contexte_repas) {
    const noms = { petit_dejeuner: "petit-déjeuner", dejeuner: "déjeuner", diner: "dîner" };
    return `${LIBELLE_POSTE.repas} (${noms[p.contexte_repas] ?? p.contexte_repas})`;
  }
  return LIBELLE_POSTE[p.type_poste] ?? p.type_poste;
}

const heureAbidjan = (iso) =>
  new Date(iso).toLocaleTimeString("fr-FR", { timeZone: "Africa/Abidjan", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function formaterPlage(p, seances) {
  return {
    id: p.id,
    id_user: p.id_user,
    type_poste: p.type_poste,
    contexte_repas: p.contexte_repas,
    formation: p.id_seance ? (seances.get(p.id_seance) ?? { id: p.id_seance }) : null,
    debut: p.debut,
    fin: p.fin,
    rappel_envoye_le: p.rappel_envoye_le ?? null,
    annule_le: p.annule_le ?? null,
  };
}

// ---------------------------------------------------------------------
// Attribution (comité technique)
// ---------------------------------------------------------------------

// Corps : { id_user, type_poste, contexte_repas? (repas), id_seance? (presence_formation),
//           debut, fin }
export { libelleDePlage, lireSeances, formaterPlage, COLONNES_PLAGE };

export async function creerPlage(ctx, corps = {}) {
  exiger(peutGererPostes(ctx), "Seul le comité technique attribue les postes de scan.");

  const idUser = valideEntier(corps.id_user, "id_user");
  const type = corps.type_poste;
  if (!TYPES_POSTE.includes(type)) throw invalide("type_poste");

  let contexte = null;
  if (type === "repas") {
    if (!CONTEXTES_REPAS.includes(corps.contexte_repas)) throw invalide("contexte_repas");
    contexte = corps.contexte_repas;
  } else if (corps.contexte_repas !== undefined && corps.contexte_repas !== null) {
    throw invalide("contexte_repas");
  }

  let idSeance = null;
  if (type === "presence_formation") {
    idSeance = valideEntier(corps.id_seance, "id_seance");
    const seances = await lireSeances([idSeance]);
    if (!seances.has(idSeance)) throw new HttpError(404, "Formation introuvable.", "formation_introuvable");
    if (!ouverteAuxPostes(seances.get(idSeance))) {
      throw new HttpError(409, "Cette formation est annulée ou clôturée : aucun poste de présence ne peut lui être attribué.", "formation_close");
    }
  } else if (corps.id_seance !== undefined && corps.id_seance !== null) {
    throw invalide("id_seance");
  }

  const debut = valideDateHeure(corps.debut, "debut");
  const fin = valideDateHeure(corps.fin, "fin");
  if (fin <= debut) {
    throw new HttpError(400, "La fin doit être après le début.", "plage_invalide");
  }
  if (fin - debut > DUREE_MAX_MS) {
    throw new HttpError(400, "Une plage ne dépasse pas 24 heures.", "plage_invalide");
  }

  const base = db();
  const { data: users, error: errUser } = await base.from("user").select("id").eq("id", idUser).limit(1);
  if (errUser) throw erreurBase(errUser, "lecture de la personne");
  if (!users?.length) throw new HttpError(404, "Personne introuvable.", "personne_introuvable");
  if (!(await peutScanner(idUser))) {
    throw new HttpError(
      409,
      "Cette personne n'a pas le rôle « scanner ». La commission Logistique doit d'abord la mettre à disposition.",
      "pas_scanner"
    );
  }

  const { data, error } = await base
    .from("planning_scan")
    .insert({
      id_user: idUser,
      type_poste: type,
      contexte_repas: contexte,
      id_seance: idSeance,
      debut: debut.toISOString(),
      fin: fin.toISOString(),
      cree_par: ctx.user.id,
    })
    .select(COLONNES_PLAGE)
    .single();
  if (error) {
    // 23P01 : contrainte d'exclusion, la personne a déjà un poste sur cette plage.
    if (error.code === "23P01") {
      throw new HttpError(409, "Cette personne a déjà un poste sur cette plage.", "plage_en_conflit");
    }
    throw erreurBase(error, "attribution du poste");
  }

  const seancesPlage = await lireSeances([idSeance]);
  await notifier(
    idUser,
    "Nouveau poste de scan",
    `${libelleDePlage(data, seancesPlage)} de ${heureAbidjan(data.debut)} à ${heureAbidjan(data.fin)}.`
  );
  return {
    status: "ok",
    message: "Poste attribué.",
    plage: formaterPlage(data, seancesPlage),
  };
}

export async function annulerPlage(ctx, idPlage) {
  exiger(peutGererPostes(ctx), "Seul le comité technique retire les postes de scan.");
  const base = db();
  const { data, error } = await base.from("planning_scan").select(COLONNES_PLAGE).eq("id", idPlage).limit(1);
  if (error) throw erreurBase(error, "lecture de la plage");
  const plage = data?.[0];
  if (!plage) throw new HttpError(404, "Plage introuvable.", "plage_introuvable");
  if (plage.annule_le) throw new HttpError(409, "Cette plage est déjà annulée.", "statut_invalide");
  if (Date.parse(plage.fin) <= Date.now()) {
    throw new HttpError(409, "Cette plage est terminée.", "statut_invalide");
  }

  const { error: errMaj } = await base
    .from("planning_scan")
    .update({ annule_le: new Date().toISOString(), annule_par: ctx.user.id })
    .eq("id", idPlage);
  if (errMaj) throw erreurBase(errMaj, "annulation de la plage");
  await notifier(
    plage.id_user,
    "Poste retiré",
    `Votre poste ${libelleDePlage(plage, await lireSeances([plage.id_seance]))} de ${heureAbidjan(plage.debut)} à ${heureAbidjan(plage.fin)} a été retiré.`
  );
  return { status: "ok", message: "Poste retiré.", id_plage: idPlage };
}

// ---------------------------------------------------------------------
// Consultation
// ---------------------------------------------------------------------

// Filtres : id_user, type_poste, du / au (dates ISO, plages qui chevauchent
// l'intervalle), annulees (true pour les inclure).
export async function listerPlages(
  ctx,
  { idUser, typePoste, du, au, annulees = false, page = 1, limite = 50 } = {}
) {
  exiger(peutVoirPostes(ctx), "Seuls les PCO et le comité technique voient les plannings.");
  if (typePoste && !TYPES_POSTE.includes(typePoste)) throw invalide("type_poste");

  let requete = db()
    .from("planning_scan")
    .select(COLONNES_PLAGE, { count: "exact" })
    .order("debut", { ascending: true });
  if (!annulees) requete = requete.is("annule_le", null);
  if (idUser) requete = requete.eq("id_user", valideEntier(idUser, "id_user"));
  if (typePoste) requete = requete.eq("type_poste", typePoste);
  if (du) requete = requete.gt("fin", valideDateHeure(du, "du").toISOString());
  if (au) requete = requete.lt("debut", valideDateHeure(au, "au").toISOString());

  const debut = (page - 1) * limite;
  const { data, count, error } = await requete.range(debut, debut + limite - 1);
  if (error) throw erreurBase(error, "lecture des plannings");

  const ids = [...new Set((data ?? []).map((p) => p.id_user))];
  const personnes = new Map();
  if (ids.length) {
    const { data: users, error: errUsers } = await db()
      .from("user")
      .select("id, nom, prenom")
      .in("id", ids);
    if (errUsers) throw erreurBase(errUsers, "lecture des personnes");
    for (const u of users ?? []) personnes.set(u.id, u);
  }
  const seances = await lireSeances((data ?? []).map((p) => p.id_seance));

  return {
    status: "ok",
    total: count ?? 0,
    page,
    limite,
    plages: (data ?? []).map((p) => ({
      ...formaterPlage(p, seances),
      personne: personnes.get(p.id_user) ?? { id: p.id_user },
    })),
  };
}

// Le poste de la personne connectée : ce qu'elle voit à l'ouverture de l'écran de scan.
// quand : l'instant à considérer (le moment réel d'un scan fait hors ligne, rejoué
// à la synchronisation) ; par défaut, maintenant.
export async function monPoste(ctx, quand = new Date()) {
  if (!(await peutScanner(ctx.user.id))) {
    return {
      status: "ok",
      poste: null,
      prochaines: [],
      code: "pas_scanner",
      message: "Vous n'avez pas de poste de scan. Passez voir la commission Logistique.",
    };
  }

  const maintenant = quand.getTime();
  const { data, error } = await db()
    .from("planning_scan")
    .select(COLONNES_PLAGE)
    .eq("id_user", ctx.user.id)
    .is("annule_le", null)
    .gt("fin", quand.toISOString())
    .order("debut", { ascending: true })
    .limit(20);
  if (error) throw erreurBase(error, "lecture du planning");

  const plages = data ?? [];
  const seances = await lireSeances(plages.map((p) => p.id_seance));
  const actuelle = plages.find((p) => Date.parse(p.debut) <= maintenant);
  const prochaines = plages
    .filter((p) => Date.parse(p.debut) > maintenant)
    .slice(0, 5)
    .map((p) => formaterPlage(p, seances));

  if (!actuelle) {
    return {
      status: "ok",
      poste: null,
      prochaines,
      code: "pas_de_poste",
      message: "Vous n'avez pas de poste de scan en ce moment. Passez voir le comité technique.",
    };
  }

  const poste = formaterPlage(actuelle, seances);
  if (actuelle.type_poste === "repas") {
    const { data: horaires, error: errHoraire } = await db()
      .from("horaire_repas")
      .select("contexte, heure_debut, heure_fin")
      .eq("contexte", actuelle.contexte_repas)
      .limit(1);
    if (errHoraire) throw erreurBase(errHoraire, "lecture des horaires de repas");
    poste.horaire_repas = horaires?.[0] ?? null;
  }
  return { status: "ok", poste, prochaines };
}

// ---------------------------------------------------------------------
// Horaires des repas (les mêmes pour tous)
// ---------------------------------------------------------------------

export async function listerHorairesRepas(ctx) {
  exiger(ctx.roles.length > 0, "Vous n'avez pas accès aux horaires des repas.");
  const { data, error } = await db()
    .from("horaire_repas")
    .select("contexte, heure_debut, heure_fin")
    .limit(10);
  if (error) throw erreurBase(error, "lecture des horaires de repas");
  const parContexte = new Map((data ?? []).map((h) => [h.contexte, h]));
  return {
    status: "ok",
    horaires: CONTEXTES_REPAS.map((c) => parContexte.get(c) ?? { contexte: c, heure_debut: null, heure_fin: null }),
  };
}

// Corps : { contexte, heure_debut: "07:00", heure_fin: "09:00" }
export async function definirHoraireRepas(ctx, corps = {}) {
  exiger(peutGererPostes(ctx), "Seul le comité technique fixe les horaires des repas.");
  if (!CONTEXTES_REPAS.includes(corps.contexte)) throw invalide("contexte");
  const heureDebut = valideHeure(corps.heure_debut, "heure_debut");
  const heureFin = valideHeure(corps.heure_fin, "heure_fin");
  if (heureFin <= heureDebut) {
    throw new HttpError(400, "La fin doit être après le début.", "plage_invalide");
  }

  const { error } = await db()
    .from("horaire_repas")
    .upsert(
      {
        contexte: corps.contexte,
        heure_debut: heureDebut,
        heure_fin: heureFin,
        modifie_par: ctx.user.id,
        modifie_le: new Date().toISOString(),
      },
      { onConflict: "contexte" }
    );
  if (error) throw erreurBase(error, "enregistrement de l'horaire");
  return {
    status: "ok",
    message: "Horaire enregistré.",
    horaire: { contexte: corps.contexte, heure_debut: heureDebut, heure_fin: heureFin },
  };
}
