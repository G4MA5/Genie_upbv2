import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { exiger, peutRepartirBenevoles, peutVoirBenevoles, peutVoirPostes } from "./permissions.js";
import { valideEntier } from "./validation.js";
import { idsParRecherche } from "./benevoles.js";

// Bénévoles acceptés : la Logistique les place à la disposition d'un comité
// (commission) ou d'une catégorie, avec un ou plusieurs rôles (sécurité, repas,
// bénévole de catégorie, scanner). Le comité technique voit tous les scanners
// et leur attribue des postes (lib/scanPostes.js). Voir docs/api-scan.md.

const db = () => getSupabaseAdmin();

export const ROLES_DISPOSITION = ["securite", "repas", "categorie", "scanner"];
const COMMISSIONS = ["securite", "technique", "logistique", "communication"];
const COLONNES_PERSONNE = "id, nom, prenom, email, numero, matricule, genre, filiere, niveau";
const COLONNES_DISPOSITION = "id, id_user, role, commission, id_categorie, actif, cree_le";

function invalide(nom) {
  return new HttpError(400, `Le champ « ${nom} » est invalide.`, "champ_invalide");
}

// Une personne peut recevoir un poste de scan si elle a le rôle "scanner"
// (bénévole) ou une fonction de responsable : PCO, responsable de catégorie,
// comité technique.
export async function peutScanner(idUser) {
  const [dispo, roles] = await Promise.all([
    db()
      .from("benevole_disposition")
      .select("id")
      .eq("id_user", idUser)
      .eq("role", "scanner")
      .eq("actif", true)
      .limit(1),
    db()
      .from("role_utilisateur")
      .select("id")
      .eq("id_user", idUser)
      .eq("actif", true)
      .in("role", ["super_user", "pco", "resp_categorie"])
      .limit(1),
  ]);
  if (dispo.error) throw erreurBase(dispo.error, "lecture des mises à disposition");
  if (roles.error) throw erreurBase(roles.error, "lecture des rôles");
  return (dispo.data?.length ?? 0) > 0 || (roles.data?.length ?? 0) > 0;
}

async function toutesLesDispositionsActives() {
  const { data, error } = await db()
    .from("benevole_disposition")
    .select(COLONNES_DISPOSITION)
    .eq("actif", true)
    .limit(20000);
  if (error) throw erreurBase(error, "lecture des mises à disposition");
  const parUser = new Map();
  for (const d of data ?? []) {
    if (!parUser.has(d.id_user)) parUser.set(d.id_user, []);
    parUser.get(d.id_user).push(d);
  }
  return parUser;
}

async function lirePersonnes(ids) {
  const personnes = new Map();
  if (!ids.length) return personnes;
  const { data, error } = await db().from("user").select(COLONNES_PERSONNE).in("id", ids);
  if (error) throw erreurBase(error, "lecture des personnes");
  for (const u of data ?? []) personnes.set(u.id, u);
  return personnes;
}

function formaterDisposition(d) {
  return { id: d.id, role: d.role, commission: d.commission, id_categorie: d.id_categorie };
}

// ---------------------------------------------------------------------
// Liste des bénévoles acceptés
// ---------------------------------------------------------------------

// disposition : "sans" (aucune mise à disposition) ou un rôle (scanner, repas...).
export async function listerBenevoles(ctx, { q, disposition, page = 1, limite = 50 } = {}) {
  exiger(peutVoirBenevoles(ctx), "Vous n'avez pas accès à la liste des bénévoles.");
  if (disposition && disposition !== "sans" && !ROLES_DISPOSITION.includes(disposition)) {
    throw invalide("disposition");
  }

  const { data: lignes, error } = await db()
    .from("role_utilisateur")
    .select("id_user")
    .eq("role", "benevole")
    .eq("actif", true)
    .order("id_user", { ascending: false })
    .limit(20000);
  if (error) throw erreurBase(error, "lecture des bénévoles");
  let ids = [...new Set((lignes ?? []).map((l) => l.id_user))];

  if (q) {
    const trouves = new Set(await idsParRecherche(q));
    ids = ids.filter((id) => trouves.has(id));
  }

  const dispositions = await toutesLesDispositionsActives();
  if (disposition === "sans") ids = ids.filter((id) => !dispositions.has(id));
  else if (disposition) {
    ids = ids.filter((id) => (dispositions.get(id) ?? []).some((d) => d.role === disposition));
  }

  const debut = (page - 1) * limite;
  const pageIds = ids.slice(debut, debut + limite);
  const personnes = await lirePersonnes(pageIds);

  return {
    status: "ok",
    total: ids.length,
    page,
    limite,
    benevoles: pageIds.map((id) => ({
      personne: personnes.get(id) ?? { id },
      dispositions: (dispositions.get(id) ?? []).map(formaterDisposition),
    })),
  };
}

// ---------------------------------------------------------------------
// Mise à disposition (Logistique, comité technique)
// ---------------------------------------------------------------------

function exigerRepartition(ctx) {
  exiger(
    peutRepartirBenevoles(ctx),
    "Seule la commission Logistique (avec le droit de modifier) ou le comité technique répartit les bénévoles."
  );
}

// Corps : { role: securite|repas|categorie|scanner, commission? | id_categorie? }
// Exactement un rattachement : une commission OU une catégorie.
export async function ajouterDisposition(ctx, idUser, corps = {}) {
  exigerRepartition(ctx);
  const role = corps.role;
  if (!ROLES_DISPOSITION.includes(role)) throw invalide("role");

  const commission = corps.commission ?? null;
  if (commission !== null && !COMMISSIONS.includes(commission)) throw invalide("commission");
  const idCategorie =
    corps.id_categorie === undefined || corps.id_categorie === null
      ? null
      : valideEntier(corps.id_categorie, "id_categorie");
  if ((commission === null) === (idCategorie === null)) {
    throw new HttpError(400, "Indiquez soit une commission, soit une catégorie.", "rattachement_invalide");
  }
  if (role === "categorie" && idCategorie === null) {
    throw new HttpError(400, "Le rôle « bénévole de catégorie » demande une catégorie.", "rattachement_invalide");
  }

  const base = db();
  const { data: benevole, error: errBenevole } = await base
    .from("role_utilisateur")
    .select("id")
    .eq("id_user", idUser)
    .eq("role", "benevole")
    .eq("actif", true)
    .limit(1);
  if (errBenevole) throw erreurBase(errBenevole, "lecture des rôles");
  if (!benevole?.length) {
    throw new HttpError(409, "Cette personne n'est pas un bénévole accepté.", "pas_benevole");
  }

  if (idCategorie !== null) {
    const { data: cat, error: errCat } = await base.from("categorie").select("id").eq("id", idCategorie).limit(1);
    if (errCat) throw erreurBase(errCat, "lecture des catégories");
    if (!cat?.length) throw new HttpError(404, "Catégorie introuvable.", "categorie_introuvable");
  }

  const { data, error } = await base
    .from("benevole_disposition")
    .insert({ id_user: idUser, role, commission, id_categorie: idCategorie, cree_par: ctx.user.id })
    .select(COLONNES_DISPOSITION)
    .single();

  if (error) {
    if (error.code !== "23505") throw erreurBase(error, "enregistrement de la mise à disposition");
    // Déjà présente : réactivée si elle avait été retirée.
    let requete = base
      .from("benevole_disposition")
      .select(COLONNES_DISPOSITION)
      .eq("id_user", idUser)
      .eq("role", role);
    requete = commission === null ? requete.is("commission", null) : requete.eq("commission", commission);
    requete = idCategorie === null ? requete.is("id_categorie", null) : requete.eq("id_categorie", idCategorie);
    const { data: existante, error: errExistante } = await requete.limit(1);
    if (errExistante) throw erreurBase(errExistante, "lecture des mises à disposition");
    const ligne = existante?.[0];
    if (!ligne) throw erreurBase(error, "enregistrement de la mise à disposition");
    if (ligne.actif) {
      throw new HttpError(409, "Cette mise à disposition existe déjà.", "disposition_existante");
    }
    return reactiver(ctx, ligne);
  }

  return {
    status: "ok",
    message: "Mise à disposition enregistrée.",
    disposition: formaterDisposition(data),
  };
}

async function lireDisposition(id) {
  const { data, error } = await db()
    .from("benevole_disposition")
    .select(COLONNES_DISPOSITION)
    .eq("id", id)
    .limit(1);
  if (error) throw erreurBase(error, "lecture de la mise à disposition");
  if (!data?.length) throw new HttpError(404, "Mise à disposition introuvable.", "disposition_introuvable");
  return data[0];
}

async function reactiver(ctx, ligne) {
  const { error } = await db()
    .from("benevole_disposition")
    .update({ actif: true, desactive_le: null, cree_par: ctx.user.id })
    .eq("id", ligne.id);
  if (error) throw erreurBase(error, "réactivation de la mise à disposition");
  return {
    status: "ok",
    message: "Mise à disposition réactivée.",
    disposition: formaterDisposition({ ...ligne, actif: true }),
  };
}

export async function reactiverDisposition(ctx, idDisposition) {
  exigerRepartition(ctx);
  const ligne = await lireDisposition(idDisposition);
  if (ligne.actif) throw new HttpError(409, "Cette mise à disposition est déjà active.", "statut_invalide");
  return reactiver(ctx, ligne);
}

// Retire une mise à disposition. Si c'était le dernier moyen de scanner de la
// personne, ses plages de poste à venir sont annulées.
export async function retirerDisposition(ctx, idDisposition) {
  exigerRepartition(ctx);
  const ligne = await lireDisposition(idDisposition);
  if (!ligne.actif) throw new HttpError(409, "Cette mise à disposition est déjà retirée.", "statut_invalide");

  const base = db();
  const { error } = await base
    .from("benevole_disposition")
    .update({ actif: false, desactive_le: new Date().toISOString() })
    .eq("id", idDisposition);
  if (error) throw erreurBase(error, "retrait de la mise à disposition");

  let plagesAnnulees = 0;
  if (ligne.role === "scanner" && !(await peutScanner(ligne.id_user))) {
    const maintenant = new Date().toISOString();
    const { data, error: errPlages } = await base
      .from("planning_scan")
      .update({ annule_le: maintenant, annule_par: ctx.user.id })
      .eq("id_user", ligne.id_user)
      .is("annule_le", null)
      .gt("fin", maintenant)
      .select("id");
    if (errPlages) throw erreurBase(errPlages, "annulation des plages de poste");
    plagesAnnulees = data?.length ?? 0;
  }

  return {
    status: "ok",
    message: plagesAnnulees
      ? `Mise à disposition retirée. ${plagesAnnulees} plage(s) de poste à venir annulée(s).`
      : "Mise à disposition retirée.",
    plages_annulees: plagesAnnulees,
  };
}

// ---------------------------------------------------------------------
// Scanners (comité technique, PCO)
// ---------------------------------------------------------------------

// Tous les bénévoles qui ont le rôle "scanner", quel que soit leur rattachement
// (comité ou catégorie), avec leur poste actuel et leurs prochaines plages.
export async function listerScanners(ctx, { q, page = 1, limite = 50 } = {}) {
  exiger(peutVoirPostes(ctx), "Seuls les PCO et le comité technique voient les scanners.");

  const dispositions = await toutesLesDispositionsActives();
  let ids = [...dispositions.entries()]
    .filter(([, lignes]) => lignes.some((l) => l.role === "scanner"))
    .map(([id]) => id)
    .sort((a, b) => b - a);

  if (q) {
    const trouves = new Set(await idsParRecherche(q));
    ids = ids.filter((id) => trouves.has(id));
  }

  const debut = (page - 1) * limite;
  const pageIds = ids.slice(debut, debut + limite);
  const personnes = await lirePersonnes(pageIds);

  const plages = new Map();
  if (pageIds.length) {
    const { data, error } = await db()
      .from("planning_scan")
      .select("id, id_user, type_poste, contexte_repas, id_seance, debut, fin")
      .in("id_user", pageIds)
      .is("annule_le", null)
      .gt("fin", new Date().toISOString())
      .order("debut", { ascending: true })
      .limit(5000);
    if (error) throw erreurBase(error, "lecture des plannings");
    for (const p of data ?? []) {
      if (!plages.has(p.id_user)) plages.set(p.id_user, []);
      plages.get(p.id_user).push(p);
    }
  }

  const maintenant = Date.now();
  return {
    status: "ok",
    total: ids.length,
    page,
    limite,
    scanners: pageIds.map((id) => {
      const mesPlages = plages.get(id) ?? [];
      return {
        personne: personnes.get(id) ?? { id },
        dispositions: (dispositions.get(id) ?? []).map(formaterDisposition),
        poste_actuel:
          mesPlages.find((p) => Date.parse(p.debut) <= maintenant && Date.parse(p.fin) > maintenant) ?? null,
        prochaines_plages: mesPlages.filter((p) => Date.parse(p.debut) > maintenant).slice(0, 5),
      };
    }),
  };
}
