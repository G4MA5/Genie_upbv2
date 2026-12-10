import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { estSuperUser } from "./permissions.js";
import { joursAutorises } from "./validation.js";
import { texteRecherche } from "./recherche.js";

// Présence des personnes sur toute la durée du concours (comité technique seulement).
//
// Une personne est « présente » un jour de concours si elle a au moins UNE entrée
// valide ce jour-là. « Présente tous les jours » = présente chaque jour demandé.
// Le jour de concours repart à zéro à 5 h, heure d'Abidjan (UTC+0) : le jour
// AAAA-MM-JJ va de AAAA-MM-JJ 05:00 à AAAA-MM-JJ+1 05:00.
// Un scan annulé n'est pas compté. Plusieurs badges successifs d'une même
// personne (badge réémis) comptent comme une seule personne.

const TYPES = ["participant", "invite", "jure", "encadreur", "formateur", "organisateur", "partenaire"];
const LOT = 200;
const PAGE = 1000;
const DECALAGE_MS = 5 * 3_600_000;
const JOUR_MS = 86_400_000;

function jourDe(date) {
  return new Date(new Date(date).getTime() - DECALAGE_MS).toISOString().slice(0, 10);
}
const debutDuJour = (jour) => new Date(`${jour}T05:00:00.000Z`);
const hm = (date) =>
  new Date(date).toLocaleTimeString("fr-FR", { timeZone: "Africa/Abidjan", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function validerJours(valeur) {
  const liste = valeur
    ? String(valeur).split(",").map((j) => j.trim()).filter(Boolean)
    : joursAutorises();
  if (liste.length === 0 || liste.length > 31) {
    throw new HttpError(400, "Indiquez entre 1 et 31 jours (AAAA-MM-JJ).", "champ_invalide");
  }
  for (const j of liste) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(j) || Number.isNaN(Date.parse(`${j}T00:00:00Z`)) || new Date(`${j}T00:00:00Z`).toISOString().slice(0, 10) !== j) {
      throw new HttpError(400, `Le jour « ${j} » est invalide (format AAAA-MM-JJ).`, "champ_invalide");
    }
  }
  return [...new Set(liste)].sort();
}

async function lireTout(requete, contexte) {
  const lignes = [];
  for (let debut = 0; ; debut += PAGE) {
    const { data, error } = await requete().range(debut, debut + PAGE - 1);
    if (error) throw erreurBase(error, contexte);
    lignes.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return lignes;
  }
}

// filtres : { type = "invite", filiere?, niveau?, jours? ("AAAA-MM-JJ,AAAA-MM-JJ") }
export async function presencesParJours(ctx, { type = "invite", filiere, niveau, jours } = {}) {
  if (!estSuperUser(ctx)) {
    throw new HttpError(403, "Seul le comité technique peut consulter les présences.", "acces_refuse");
  }
  if (!TYPES.includes(type)) {
    throw new HttpError(400, `Le type doit être : ${TYPES.join(", ")}.`, "champ_invalide");
  }
  const listeJours = validerJours(jours);
  const filiereTexte = filiere ? texteRecherche(filiere) : null;
  const niveauTexte = niveau ? texteRecherche(niveau) : null;

  const base = getSupabaseAdmin();

  // 1. Badges de ce type (actifs ou non : un badge réémis ne fait pas perdre l'historique).
  const badges = await lireTout(
    () => base.from("qrcode").select("id, id_user").eq("type", type).not("id_user", "is", null).order("id"),
    "lecture des badges"
  );
  const idsUsers = [...new Set(badges.map((b) => b.id_user))];

  // 2. Personnes, avec les filtres filière et niveau (comparaison exacte, sans tenir compte de la casse).
  const personnes = new Map();
  for (let i = 0; i < idsUsers.length; i += LOT) {
    let requete = base
      .from("user")
      .select("id, nom, prenom, matricule, filiere, niveau, email")
      .in("id", idsUsers.slice(i, i + LOT));
    if (filiereTexte) requete = requete.ilike("filiere", filiereTexte);
    if (niveauTexte) requete = requete.ilike("niveau", niveauTexte);
    const { data, error } = await requete;
    if (error) throw erreurBase(error, "lecture des personnes");
    for (const u of data ?? []) personnes.set(u.id, u);
  }
  const parBadge = new Map(); // id_qrcode -> id_user (seulement les personnes retenues)
  for (const b of badges) if (personnes.has(b.id_user)) parBadge.set(b.id, b.id_user);

  // 3. Entrées et sorties de la période demandée.
  const debut = debutDuJour(listeJours[0]);
  const fin = new Date(debutDuJour(listeJours[listeJours.length - 1]).getTime() + JOUR_MS);
  const idsBadges = [...parBadge.keys()];
  const passages = [];
  for (let i = 0; i < idsBadges.length; i += LOT) {
    const lot = idsBadges.slice(i, i + LOT);
    passages.push(
      ...(await lireTout(
        () =>
          base
            .from("activite")
            .select("id, id_qrcode, type_event, date_heure")
            .in("id_qrcode", lot)
            .in("type_event", ["entree", "sortie"])
            .is("annule_le", null)
            .gte("date_heure", debut.toISOString())
            .lt("date_heure", fin.toISOString())
            .order("id"),
        "lecture des passages"
      ))
    );
  }

  const demandes = new Set(listeJours);
  const parPersonne = new Map(); // id_user -> Map(jour -> { entree, sortie })
  for (const p of passages) {
    const jour = jourDe(p.date_heure);
    if (!demandes.has(jour)) continue;
    const idUser = parBadge.get(p.id_qrcode);
    if (!parPersonne.has(idUser)) parPersonne.set(idUser, new Map());
    const parJour = parPersonne.get(idUser);
    const j = parJour.get(jour) ?? { entree: null, sortie: null };
    const t = new Date(p.date_heure).getTime();
    if (p.type_event === "entree" && (j.entree === null || t < j.entree)) j.entree = t;
    if (p.type_event === "sortie" && (j.sortie === null || t > j.sortie)) j.sortie = t;
    parJour.set(jour, j);
  }

  const lignes = [...personnes.values()].map((u) => {
    const parJour = parPersonne.get(u.id) ?? new Map();
    // Une journée ne compte que s'il y a une entrée (une sortie seule ne prouve rien).
    const presents = listeJours.filter((j) => parJour.get(j)?.entree != null);
    return {
      id: u.id,
      nom: u.nom,
      prenom: u.prenom,
      matricule: u.matricule ?? null,
      filiere: u.filiere ?? null,
      niveau: u.niveau ?? null,
      email: u.email ?? null,
      nombre_jours_presents: presents.length,
      present_tous_les_jours: presents.length === listeJours.length,
      jours: listeJours.map((j) => {
        const e = parJour.get(j);
        return {
          jour: j,
          present: e?.entree != null,
          premiere_entree: e?.entree != null ? new Date(e.entree).toISOString() : null,
          derniere_sortie: e?.sortie != null ? new Date(e.sortie).toISOString() : null,
        };
      }),
    };
  });
  lignes.sort(
    (a, b) =>
      Number(b.present_tous_les_jours) - Number(a.present_tous_les_jours) ||
      b.nombre_jours_presents - a.nombre_jours_presents ||
      String(a.nom ?? "").localeCompare(String(b.nom ?? ""), "fr")
  );

  return {
    status: "ok",
    type,
    filiere: filiereTexte,
    niveau: niveauTexte,
    jours: listeJours,
    total: lignes.length,
    presents_tous_les_jours: lignes.filter((l) => l.present_tous_les_jours).length,
    personnes: lignes,
  };
}

// Une cellule qui commence par = + - @ serait lue comme une formule par un tableur.
function cellule(valeur) {
  let t = String(valeur ?? "");
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

// Fichier CSV (séparateur « ; », lisible directement par Excel en français).
export function presencesEnCsv(resultat) {
  const entetes = [
    "Nom", "Prénom", "Matricule", "Filière", "Niveau", "Jours présents", "Présent tous les jours",
    ...resultat.jours.map((j) => `Entrée ${j}`),
  ];
  const lignes = resultat.personnes.map((p) => [
    p.nom, p.prenom, p.matricule, p.filiere, p.niveau, `${p.nombre_jours_presents}/${resultat.jours.length}`,
    p.present_tous_les_jours ? "oui" : "non",
    ...p.jours.map((j) => (j.present ? hm(j.premiere_entree) : "")),
  ]);
  const texte = [entetes, ...lignes].map((l) => l.map(cellule).join(";")).join("\r\n");
  return `\uFEFF${texte}\r\n`;
}
