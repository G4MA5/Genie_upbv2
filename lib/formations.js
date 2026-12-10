import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { categoriesFormations, categoriesModifiables, categoriesSuivies, peutModifierCategorie } from "./permissions.js";
import { valideEntier, valideTexte, valideHeure } from "./validation.js";
import { etatEquipe } from "./suivi.js";
import { envoyerEmail } from "./brevo.js";
import { emailFormation, emailFormationAnnulee } from "./emails.js";
import { etatSeance } from "./etatSeance.js";
import { notifier } from "./notificationsBenevole.js";
import { filtreRecherche } from "./recherche.js";

// Formations : créées par les responsables de catégorie pour leur catégorie
// (ou par le comité technique et les PCO). Les participants de la catégorie sont
// notifiés par e-mail ; le SMS ou WhatsApp pourra s'ajouter plus tard (colonne
// canal de alerte_scan). Le poste « présence formation » s'y rattache
// (lib/scanPostes.js). Voir docs/api-scan.md.

const db = () => getSupabaseAdmin();

const COLONNES =
  "id, id_categorie, id_formateur, titre, date_seance, heure_debut, heure_fin, lieu, lien_visio, cree_par, cree_le, statut, motif_statut, statut_le, demarree_le";

// Ajoute l'état déduit (a_venir, en_cours, terminee, cloturee, annulee), voir lib/etatSeance.js.
const avecEtat = (s) => ({ ...s, etat: etatSeance(s) });
const LOT = 200;
const ENVOIS_PARALLELES = 20;

function invalide(nom) {
  return new HttpError(400, `Le champ « ${nom} » est invalide.`, "champ_invalide");
}

function valideDate(valeur, nom) {
  if (typeof valeur !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valeur.trim())) throw invalide(nom);
  const d = new Date(`${valeur.trim()}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== valeur.trim()) throw invalide(nom);
  return valeur.trim();
}

function valideLien(valeur) {
  if (typeof valeur !== "string" || valeur.length > 300 || !/^https?:\/\/[^\s]+$/i.test(valeur.trim())) {
    throw invalide("lien_visio");
  }
  return valeur.trim();
}

// Valide les champs fournis. Avec { complet: true }, titre et date sont obligatoires.
function validerChamps(corps, { complet }) {
  const champs = {};
  if (complet || corps.titre !== undefined) champs.titre = valideTexte(corps.titre, "titre", { max: 150 });
  if (complet || corps.date_seance !== undefined) champs.date_seance = valideDate(corps.date_seance, "date_seance");
  for (const cle of ["heure_debut", "heure_fin"]) {
    if (corps[cle] !== undefined) champs[cle] = corps[cle] === null ? null : valideHeure(corps[cle], cle);
  }
  if (corps.lieu !== undefined) champs.lieu = corps.lieu === null ? null : valideTexte(corps.lieu, "lieu", { max: 200 });
  if (corps.lien_visio !== undefined) champs.lien_visio = corps.lien_visio === null ? null : valideLien(corps.lien_visio);
  if (corps.id_formateur !== undefined) {
    champs.id_formateur = corps.id_formateur === null ? null : valideEntier(corps.id_formateur, "id_formateur");
  }
  return champs;
}

async function verifierFormateur(idFormateur) {
  const { data, error } = await db()
    .from("role_utilisateur")
    .select("id")
    .eq("id_user", idFormateur)
    .eq("role", "formateur")
    .eq("actif", true)
    .limit(1);
  if (error) throw erreurBase(error, "lecture des rôles");
  if (!data?.length) {
    throw new HttpError(409, "Cette personne n'a pas le rôle de formateur.", "pas_formateur");
  }
}

async function lireCategorie(idCategorie) {
  const { data, error } = await db().from("categorie").select("id, titre").eq("id", idCategorie).limit(1);
  if (error) throw erreurBase(error, "lecture des catégories");
  if (!data?.length) throw new HttpError(404, "Catégorie introuvable.", "categorie_introuvable");
  return data[0];
}

async function lireFormation(id) {
  const { data, error } = await db().from("seance").select(COLONNES).eq("id", id).limit(1);
  if (error) throw erreurBase(error, "lecture de la formation");
  if (!data?.length) throw new HttpError(404, "Formation introuvable.", "formation_introuvable");
  return data[0];
}

function verifierHeures(heureDebut, heureFin) {
  if (heureDebut && heureFin && heureFin <= heureDebut) {
    throw new HttpError(400, "La fin doit être après le début.", "plage_invalide");
  }
}

// ---------------------------------------------------------------------
// Création et modification
// ---------------------------------------------------------------------

// Corps : { id_categorie?, titre, date_seance: "2027-01-27", heure_debut?: "09:00",
//           heure_fin?: "11:00", lieu?, lien_visio?, id_formateur?, notifier?: true }
// id_categorie est facultatif pour un responsable d'une seule catégorie.
export async function creerFormation(ctx, corps = {}) {
  const modifiables = categoriesModifiables(ctx);
  if (modifiables !== null && modifiables.length === 0) {
    throw new HttpError(
      403,
      "Seuls les responsables de catégorie (avec le droit de modifier), les PCO et le comité technique créent des formations.",
      "acces_refuse"
    );
  }

  let idCategorie;
  if (corps.id_categorie !== undefined && corps.id_categorie !== null) {
    idCategorie = valideEntier(corps.id_categorie, "id_categorie");
  } else if (modifiables !== null && modifiables.length === 1) {
    idCategorie = modifiables[0];
  } else {
    throw new HttpError(400, "Indiquez la catégorie de la formation.", "categorie_requise");
  }
  if (!peutModifierCategorie(ctx, idCategorie)) {
    throw new HttpError(403, "Vous ne pouvez créer des formations que pour vos catégories.", "acces_refuse");
  }
  const categorie = await lireCategorie(idCategorie);

  const champs = validerChamps(corps, { complet: true });
  verifierHeures(champs.heure_debut, champs.heure_fin);
  if (champs.id_formateur) await verifierFormateur(champs.id_formateur);

  const { data, error } = await db()
    .from("seance")
    .insert({ ...champs, id_categorie: idCategorie, cree_par: ctx.user.id })
    .select(COLONNES)
    .single();
  if (error) throw erreurBase(error, "création de la formation");

  const notification =
    corps.notifier === false ? null : await notifierParticipants(data, categorie.titre, { modifiee: false });
  return { status: "ok", message: "Formation créée.", formation: avecEtat(data), notification };
}

// Corps : les mêmes champs, tous facultatifs, plus notifier (par défaut : vrai
// si la date, l'heure, le lieu ou le lien changent). notifier: true sans autre
// changement renvoie l'annonce aux participants.
export async function modifierFormation(ctx, id, corps = {}) {
  const formation = await lireFormation(id);
  if (!peutModifierCategorie(ctx, formation.id_categorie)) {
    throw new HttpError(403, "Vous ne pouvez modifier que les formations de vos catégories.", "acces_refuse");
  }
  const champs = validerChamps(corps, { complet: false });
  const heureDebut = "heure_debut" in champs ? champs.heure_debut : formation.heure_debut?.slice(0, 5);
  const heureFin = "heure_fin" in champs ? champs.heure_fin : formation.heure_fin?.slice(0, 5);
  verifierHeures(heureDebut, heureFin);
  if (champs.id_formateur) await verifierFormateur(champs.id_formateur);

  let courante = formation;
  if (Object.keys(champs).length) {
    const { data, error } = await db().from("seance").update(champs).eq("id", id).select(COLONNES).single();
    if (error) throw erreurBase(error, "modification de la formation");
    courante = data;
  }

  const planning = ["date_seance", "heure_debut", "heure_fin", "lieu", "lien_visio"].some((c) => c in champs);
  const notifier = corps.notifier ?? planning;
  const categorie = await lireCategorie(courante.id_categorie);
  const notification = notifier ? await notifierParticipants(courante, categorie.titre, { modifiee: true }) : null;
  return { status: "ok", message: "Formation modifiée.", formation: avecEtat(courante), notification };
}

// ---------------------------------------------------------------------
// Statut : annuler, clôturer, rouvrir
// ---------------------------------------------------------------------

async function changerStatut(ctx, id, statut, motif) {
  const maintenant = new Date().toISOString();
  const { data, error } = await db()
    .from("seance")
    .update({
      statut,
      motif_statut: motif,
      statut_le: maintenant,
      statut_par: ctx.user.id,
      ...(statut === "en_cours" ? { demarree_le: maintenant } : {}),
    })
    .eq("id", id)
    .select(COLONNES)
    .single();
  if (error) throw erreurBase(error, "changement de statut de la formation");
  return data;
}

// Annule une formation (motif obligatoire). Les postes de présence à venir de cette séance
// sont retirés (les bénévoles sont prévenus dans l'application), les participants reçoivent
// un e-mail sauf si corps.notifier vaut false. Réservé aux responsables de la catégorie
// (avec le droit de modifier), aux PCO et au comité technique.
export async function annulerFormation(ctx, id, corps = {}) {
  const formation = await lireFormation(id);
  if (!peutModifierCategorie(ctx, formation.id_categorie)) {
    throw new HttpError(403, "Vous ne pouvez annuler que les formations de vos catégories.", "acces_refuse");
  }
  if (formation.statut === "annulee") throw new HttpError(409, "Cette formation est déjà annulée.", "statut_invalide");
  if (formation.statut === "cloturee") {
    throw new HttpError(409, "Cette formation est clôturée : rouvrez-la avant de l'annuler.", "statut_invalide");
  }
  const motif = valideTexte(corps.motif, "motif", { min: 3, max: 300 });

  const courante = await changerStatut(ctx, id, "annulee", motif);

  // Postes de présence qui n'ont pas encore pris fin : retirés.
  const { data: plages, error: errPlages } = await db()
    .from("planning_scan")
    .update({ annule_le: new Date().toISOString(), annule_par: ctx.user.id })
    .eq("type_poste", "presence_formation")
    .eq("id_seance", id)
    .is("annule_le", null)
    .gt("fin", new Date().toISOString())
    .select("id, id_user");
  if (errPlages) throw erreurBase(errPlages, "retrait des postes de présence");
  for (const p of plages ?? []) {
    await notifier(p.id_user, "Poste retiré", `La formation « ${courante.titre} » est annulée : votre poste de présence est retiré.`);
  }

  const categorie = await lireCategorie(courante.id_categorie);
  const notification =
    corps.notifier === false ? null : await notifierParticipants(courante, categorie.titre, { modifiee: true, annulee: true, motif });
  return {
    status: "ok",
    message: "Formation annulée.",
    formation: avecEtat(courante),
    postes_retires: plages?.length ?? 0,
    notification,
  };
}

// Démarre une formation à la main : c'est à partir de là que la présence se scanne.
// Le formateur de la séance peut la démarrer, ainsi que les responsables de la catégorie
// (avec le droit de modifier), les PCO et le comité technique.
export async function demarrerFormation(ctx, id) {
  const formation = await lireFormation(id);
  const sonFormateur = estFormateur(ctx) && formation.id_formateur === ctx.user.id;
  if (!sonFormateur && !peutModifierCategorie(ctx, formation.id_categorie)) {
    throw new HttpError(403, "Vous ne pouvez démarrer que vos formations.", "acces_refuse");
  }
  if (formation.statut === "annulee") throw new HttpError(409, "Cette formation est annulée.", "statut_invalide");
  if (formation.statut === "cloturee") {
    throw new HttpError(409, "Cette formation est clôturée : rouvrez-la pour reprendre.", "statut_invalide");
  }
  if (formation.statut === "en_cours") throw new HttpError(409, "Cette formation est déjà démarrée.", "statut_invalide");
  const courante = await changerStatut(ctx, id, "en_cours", null);
  return { status: "ok", message: "Formation démarrée : la présence peut être scannée.", formation: avecEtat(courante) };
}

// Clôture une formation démarrée : elle compte comme terminée tout de suite et ne reçoit
// plus de scan. Le formateur de la séance peut la clôturer, ainsi que les responsables.
export async function cloturerFormation(ctx, id) {
  const formation = await lireFormation(id);
  const sonFormateur = estFormateur(ctx) && formation.id_formateur === ctx.user.id;
  if (!sonFormateur && !peutModifierCategorie(ctx, formation.id_categorie)) {
    throw new HttpError(403, "Vous ne pouvez clôturer que vos formations.", "acces_refuse");
  }
  if (formation.statut === "annulee") throw new HttpError(409, "Cette formation est annulée.", "statut_invalide");
  if (formation.statut === "cloturee") throw new HttpError(409, "Cette formation est déjà clôturée.", "statut_invalide");
  if (formation.statut !== "en_cours") {
    throw new HttpError(409, "Cette formation n'a pas été démarrée : démarrez-la avant de la clôturer.", "statut_invalide");
  }
  const courante = await changerStatut(ctx, id, "cloturee", null);
  return { status: "ok", message: "Formation clôturée.", formation: avecEtat(courante) };
}

// Remet une formation annulée ou clôturée à l'état normal. Si elle était annulée, les
// participants sont prévenus (annonce de modification), sauf si corps.notifier vaut false.
// Les postes de présence retirés à l'annulation ne reviennent pas : à réattribuer.
export async function rouvrirFormation(ctx, id, corps = {}) {
  const formation = await lireFormation(id);
  if (!peutModifierCategorie(ctx, formation.id_categorie)) {
    throw new HttpError(403, "Vous ne pouvez rouvrir que les formations de vos catégories.", "acces_refuse");
  }
  if (formation.statut !== "annulee" && formation.statut !== "cloturee") {
    throw new HttpError(409, "Cette formation n'est ni annulée ni clôturée.", "statut_invalide");
  }
  // Une séance clôturée reprend là où elle s'était arrêtée ; une séance annulée repart de zéro.
  const courante = await changerStatut(ctx, id, formation.statut === "cloturee" ? "en_cours" : "prevue", null);
  let notification = null;
  if (formation.statut === "annulee" && corps.notifier !== false) {
    const categorie = await lireCategorie(courante.id_categorie);
    notification = await notifierParticipants(courante, categorie.titre, { modifiee: true });
  }
  return { status: "ok", message: "Formation rouverte.", formation: avecEtat(courante), notification };
}

// ---------------------------------------------------------------------
// Liste
// ---------------------------------------------------------------------

// Filtres : idCategorie, du / au (dates AAAA-MM-JJ), page, limite.
// Voient les formations : comité technique et PCO (toutes), responsables de
// catégorie (leurs catégories), comités Communication et Sécurité (toutes, en
// consultation).
export async function listerFormations(ctx, { idCategorie, du, au, page = 1, limite = 50 } = {}) {
  const suivies = categoriesFormations(ctx);
  if (suivies !== null && suivies.length === 0) {
    throw new HttpError(403, "Vous n'avez pas accès aux formations.", "acces_refuse");
  }

  let requete = db()
    .from("seance")
    .select(COLONNES, { count: "exact" })
    .order("date_seance", { ascending: true })
    .order("heure_debut", { ascending: true });
  if (suivies !== null) requete = requete.in("id_categorie", suivies);
  if (idCategorie) {
    const id = valideEntier(idCategorie, "id_categorie");
    if (suivies !== null && !suivies.includes(id)) {
      throw new HttpError(403, "Vous n'avez pas accès à cette catégorie.", "acces_refuse");
    }
    requete = requete.eq("id_categorie", id);
  }
  if (du) requete = requete.gte("date_seance", valideDate(du, "du"));
  if (au) requete = requete.lte("date_seance", valideDate(au, "au"));

  const debut = (page - 1) * limite;
  const { data, count, error } = await requete.range(debut, debut + limite - 1);
  if (error) throw erreurBase(error, "lecture des formations");

  const idsCategories = [...new Set((data ?? []).map((s) => s.id_categorie))];
  const categories = new Map();
  if (idsCategories.length) {
    const { data: cats, error: errCats } = await db().from("categorie").select("id, titre").in("id", idsCategories);
    if (errCats) throw erreurBase(errCats, "lecture des catégories");
    for (const c of cats ?? []) categories.set(c.id, c.titre);
  }
  const idsFormateurs = [...new Set((data ?? []).map((s) => s.id_formateur).filter(Boolean))];
  const formateurs = new Map();
  if (idsFormateurs.length) {
    const { data: users, error: errUsers } = await db().from("user").select("id, nom, prenom").in("id", idsFormateurs);
    if (errUsers) throw erreurBase(errUsers, "lecture des formateurs");
    for (const u of users ?? []) formateurs.set(u.id, { nom: u.nom, prenom: u.prenom });
  }

  return {
    status: "ok",
    total: count ?? 0,
    page,
    limite,
    formations: (data ?? []).map((s) => ({
      ...avecEtat(s),
      categorie: categories.get(s.id_categorie) ?? null,
      formateur: s.id_formateur ? (formateurs.get(s.id_formateur) ?? null) : null,
    })),
  };
}

// ---------------------------------------------------------------------
// Liste des formateurs (menu de choix du formateur d'une séance)
// ---------------------------------------------------------------------

// Les responsables de catégorie, les PCO et le comité technique choisissent le
// formateur d'une séance : ils n'ont pas le droit de gérer le personnel, d'où
// cette liste réduite (id, nom, prénom). ?q= filtre par nom ou prénom.
export async function listerFormateurs(ctx, { q, limite = 50 } = {}) {
  const suivies = categoriesSuivies(ctx);
  if (suivies !== null && suivies.length === 0) {
    throw new HttpError(403, "Vous n'avez pas accès à la liste des formateurs.", "acces_refuse");
  }

  const { data: roles, error } = await db()
    .from("role_utilisateur")
    .select("id_user")
    .eq("role", "formateur")
    .eq("actif", true)
    .limit(2000);
  if (error) throw erreurBase(error, "lecture des formateurs");
  const ids = [...new Set((roles ?? []).map((r) => r.id_user))];
  if (!ids.length) return { status: "ok", total: 0, formateurs: [] };

  let requete = db().from("user").select("id, nom, prenom").in("id", ids).order("nom", { ascending: true }).limit(limite);
  if (q) requete = requete.or(filtreRecherche(q, ["nom", "prenom"]));
  const { data, error: errUsers } = await requete;
  if (errUsers) throw erreurBase(errUsers, "lecture des formateurs");
  return { status: "ok", total: data?.length ?? 0, formateurs: data ?? [] };
}

// ---------------------------------------------------------------------
// Espace formateur
// ---------------------------------------------------------------------

function estFormateur(ctx) {
  return ctx.roles.some((r) => r.role === "formateur");
}

function exigerFormateur(ctx) {
  if (!estFormateur(ctx)) {
    throw new HttpError(403, "Cet espace est réservé aux formateurs.", "acces_refuse");
  }
}

// Séances dont la personne connectée est le formateur désigné, avec le nombre de
// présences déjà enregistrées. Filtres : du / au (AAAA-MM-JJ). Pas de pagination :
// un formateur a peu de séances ; limite de sécurité à 500.
export async function mesSeances(ctx, { du, au } = {}) {
  exigerFormateur(ctx);

  let requete = db()
    .from("seance")
    .select(COLONNES)
    .eq("id_formateur", ctx.user.id)
    .order("date_seance", { ascending: true })
    .order("heure_debut", { ascending: true })
    .limit(500);
  if (du) requete = requete.gte("date_seance", valideDate(du, "du"));
  if (au) requete = requete.lte("date_seance", valideDate(au, "au"));
  const { data, error } = await requete;
  if (error) throw erreurBase(error, "lecture de vos séances");
  const seances = data ?? [];

  const categories = new Map();
  const presents = new Map();
  if (seances.length) {
    const idsCategories = [...new Set(seances.map((s) => s.id_categorie))];
    const { data: cats, error: errCats } = await db().from("categorie").select("id, titre").in("id", idsCategories);
    if (errCats) throw erreurBase(errCats, "lecture des catégories");
    for (const c of cats ?? []) categories.set(c.id, c.titre);

    const { data: lignes, error: errPres } = await db()
      .from("activite")
      .select("id_seance")
      .eq("type_event", "presence_formation")
      .in("id_seance", seances.map((s) => s.id))
      .is("annule_le", null)
      .limit(50000);
    if (errPres) throw erreurBase(errPres, "lecture des présences");
    for (const l of lignes ?? []) presents.set(l.id_seance, (presents.get(l.id_seance) ?? 0) + 1);
  }

  return {
    status: "ok",
    total: seances.length,
    seances: seances.map((s) => ({
      ...avecEtat(s),
      // La base renvoie 09:00:00 ; le format de saisie et d'affichage est 09:00.
      heure_debut: s.heure_debut ? s.heure_debut.slice(0, 5) : null,
      heure_fin: s.heure_fin ? s.heure_fin.slice(0, 5) : null,
      categorie: categories.get(s.id_categorie) ?? null,
      presents: presents.get(s.id) ?? 0,
    })),
  };
}

// Présences d'une séance. Le formateur de la séance les voit ; les responsables
// de la catégorie, les PCO et le comité technique aussi.
export async function presencesSeance(ctx, id) {
  const seance = await lireFormation(id);
  const estSonFormateur = estFormateur(ctx) && seance.id_formateur === ctx.user.id;
  if (!estSonFormateur) {
    const suivies = categoriesSuivies(ctx);
    if (suivies !== null && !suivies.includes(seance.id_categorie)) {
      throw new HttpError(403, "Vous n'avez pas accès à cette séance.", "acces_refuse");
    }
  }

  const { data, error } = await db()
    .from("activite")
    .select("id, id_qrcode, date_heure")
    .eq("type_event", "presence_formation")
    .eq("id_seance", id)
    .is("annule_le", null)
    .order("date_heure", { ascending: true })
    .limit(5000);
  if (error) throw erreurBase(error, "lecture des présences");
  const lignes = data ?? [];

  const personnes = new Map();
  if (lignes.length) {
    const { data: badges, error: errBadges } = await db()
      .from("qrcode")
      .select("id, id_user")
      .in("id", [...new Set(lignes.map((l) => l.id_qrcode))]);
    if (errBadges) throw erreurBase(errBadges, "lecture des badges");
    const parBadge = new Map((badges ?? []).map((b) => [b.id, b.id_user]));
    const idsUsers = [...new Set([...parBadge.values()].filter(Boolean))];
    if (idsUsers.length) {
      const { data: users, error: errUsers } = await db().from("user").select("id, nom, prenom, matricule").in("id", idsUsers);
      if (errUsers) throw erreurBase(errUsers, "lecture des participants");
      const parUser = new Map((users ?? []).map((u) => [u.id, u]));
      for (const [badge, idUser] of parBadge) {
        const u = parUser.get(idUser);
        if (u) personnes.set(badge, { id: u.id, nom: u.nom, prenom: u.prenom, matricule: u.matricule });
      }
    }
  }

  return {
    status: "ok",
    seance: { id: seance.id, titre: seance.titre, date_seance: seance.date_seance },
    total: lignes.length,
    presences: lignes.map((l) => ({
      id: l.id,
      date_heure: l.date_heure,
      personne: personnes.get(l.id_qrcode) ?? null,
    })),
  };
}

// ---------------------------------------------------------------------
// Notification des participants
// ---------------------------------------------------------------------

async function parLots(ids, fonction) {
  const resultats = [];
  for (let i = 0; i < ids.length; i += LOT) resultats.push(...(await fonction(ids.slice(i, i + LOT))));
  return resultats;
}

// Les membres des équipes soumises ou validées des concours de la catégorie.
async function destinatairesCategorie(idCategorie) {
  const base = db();
  const { data: concours, error: errConcours } = await base
    .from("concours")
    .select("id")
    .eq("id_categorie", idCategorie)
    .limit(1000);
  if (errConcours) throw erreurBase(errConcours, "lecture des concours");
  const idsConcours = (concours ?? []).map((c) => c.id);
  if (!idsConcours.length) return [];

  const equipes = await parLots(idsConcours, async (lot) => {
    const { data, error } = await base.from("equipe").select("id, statut, soumise_le").in("id_concours", lot).limit(5000);
    if (error) throw erreurBase(error, "lecture des équipes");
    return data ?? [];
  });
  const idsEquipes = equipes.filter((e) => ["soumise", "validee"].includes(etatEquipe(e))).map((e) => e.id);
  if (!idsEquipes.length) return [];

  const membres = await parLots(idsEquipes, async (lot) => {
    const { data, error } = await base
      .from("membre")
      .select("id_user, email, nom_prenom")
      .in("id_equipe", lot)
      .is("retire_le", null)
      .limit(10000);
    if (error) throw erreurBase(error, "lecture des membres");
    return data ?? [];
  });

  const idsUsers = [...new Set(membres.map((m) => m.id_user).filter(Boolean))];
  const users = new Map();
  for (const u of await parLots(idsUsers, async (lot) => {
    const { data, error } = await base.from("user").select("id, nom, prenom, email").in("id", lot);
    if (error) throw erreurBase(error, "lecture des personnes");
    return data ?? [];
  })) {
    users.set(u.id, u);
  }

  const parEmail = new Map();
  for (const m of membres) {
    const u = m.id_user ? users.get(m.id_user) : null;
    const email = (u?.email ?? m.email ?? "").trim().toLowerCase();
    if (!email || parEmail.has(email)) continue;
    parEmail.set(email, {
      id_user: u?.id ?? null,
      email,
      prenom: u?.prenom ?? (m.nom_prenom ? m.nom_prenom.split(" ")[0] : ""),
      nom: u ? `${u.prenom ?? ""} ${u.nom ?? ""}`.trim() : (m.nom_prenom ?? ""),
    });
  }
  return [...parEmail.values()];
}

function quand(seance) {
  const jour = new Date(`${seance.date_seance}T00:00:00Z`).toLocaleDateString("fr-FR", {
    timeZone: "UTC",
    dateStyle: "full",
  });
  const debut = seance.heure_debut?.slice(0, 5);
  const fin = seance.heure_fin?.slice(0, 5);
  if (debut && fin) return `${jour}, de ${debut} à ${fin}`;
  if (debut) return `${jour}, à ${debut}`;
  return jour;
}

// Envoie l'annonce par e-mail à tous les participants de la catégorie et garde
// la trace de chaque envoi (alerte_scan). Une adresse en échec n'arrête pas les autres.
async function notifierParticipants(seance, titreCategorie, { modifiee, annulee = false, motif = null }) {
  const destinataires = await destinatairesCategorie(seance.id_categorie);
  const resultats = [];

  for (let i = 0; i < destinataires.length; i += ENVOIS_PARALLELES) {
    const lot = destinataires.slice(i, i + ENVOIS_PARALLELES);
    const envois = await Promise.allSettled(
      lot.map((d) => {
        const mail = annulee
          ? emailFormationAnnulee({ prenom: d.prenom, titre: seance.titre, categorie: titreCategorie, quand: quand(seance), motif })
          : emailFormation({
              prenom: d.prenom,
              titre: seance.titre,
              categorie: titreCategorie,
              quand: quand(seance),
              lieu: seance.lieu,
              lienVisio: seance.lien_visio,
              modifiee,
            });
        return envoyerEmail({ a: d.email, nom: d.nom, sujet: mail.sujet, html: mail.html, texte: mail.texte });
      })
    );
    envois.forEach((e, j) => {
      if (e.status === "rejected") console.error("E-mail de formation non envoyé :", e.reason);
      resultats.push({ destinataire: lot[j], envoye: e.status === "fulfilled" });
    });
  }

  const maintenant = new Date().toISOString();
  const lignes = resultats
    .filter((r) => r.destinataire.id_user)
    .map((r) => ({
      type: "formation",
      canal: "email",
      id_user: r.destinataire.id_user,
      id_seance: seance.id,
      detail: annulee ? "Formation annulée" : modifiee ? "Formation modifiée" : "Nouvelle formation",
      envoye_le: r.envoye ? maintenant : null,
    }));
  for (let i = 0; i < lignes.length; i += 500) {
    const { error } = await db().from("alerte_scan").insert(lignes.slice(i, i + 500));
    if (error) console.error("Trace des notifications de formation non enregistrée :", error);
  }

  const envoyes = resultats.filter((r) => r.envoye).length;
  return { destinataires: destinataires.length, envoyes, echecs: destinataires.length - envoyes };
}
