import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { attribuerBadge } from "./badgesClient.js";
import { userParEmail } from "./invites.js";
import { envoyerEmail } from "./brevo.js";
import { emailIdentifiants } from "./emails.js";
import { genererMotDePasseProvisoire } from "./motDePasse.js";
import { estSuperUser } from "./permissions.js";
import { valideTexte, valideEmail, valideNumero, valideEntier } from "./validation.js";

// Création et liste du personnel : organisateurs, formateurs, encadreurs,
// jurés, partenaires. Voir docs/api-personnel.md.
//
// Créer une personne = sa fiche (table user), son rôle (role_utilisateur), un
// compte de connexion si besoin avec un mot de passe provisoire, et son badge.
// Les identifiants et le badge partent dans deux e-mails.

const COMMISSIONS = ["securite", "technique", "logistique", "communication"];

// Pour chaque rôle : le type de badge, si un compte de connexion est
// obligatoire (rôles qui ont une interface de gestion), et ce qu'il faut préciser.
const ROLES = {
  super_user: { badge: "organisateur", compteObligatoire: true, reserveSuperUser: true },
  pco: { badge: "organisateur", compteObligatoire: true },
  resp_categorie: { badge: "organisateur", compteObligatoire: true, categorieObligatoire: true },
  resp_commission: { badge: "organisateur", compteObligatoire: true, commissionObligatoire: true },
  formateur: { badge: "formateur" },
  encadreur: { badge: "encadreur" },
  jure: { badge: "jure" },
  partenaire: { badge: "partenaire" },
};

export const ROLES_PERSONNEL = Object.keys(ROLES);

// Domaines qui sont presque toujours une faute de frappe. Le badge et le lien de
// mot de passe partiraient chez un inconnu : on refuse avant de rien créer.
const DOMAINES_CORRIGES = {
  "gmail.com": ["gmil.com", "gmai.com", "gmal.com", "gamil.com", "gmial.com", "gmaill.com", "gnail.com", "gmail.co", "gmail.con", "gmail.cm", "gmail.om"],
  "yahoo.com": ["yaho.com", "yahooo.com", "yahoo.con"],
  "yahoo.fr": ["yaho.fr"],
  "hotmail.com": ["hotmial.com", "hotmai.com", "hotmal.com", "hotmail.con"],
  "outlook.com": ["outlok.com", "outloo.com", "outlook.con"],
  "icloud.com": ["iclou.com", "icloud.con"],
};

function verifierDomaine(email) {
  const [local, domaine] = email.split("@");
  const correct = Object.keys(DOMAINES_CORRIGES).find((d) => DOMAINES_CORRIGES[d].includes(domaine));
  if (correct) {
    throw new HttpError(
      400,
      `L'adresse e-mail semble mal tapée. Vouliez-vous écrire ${local}@${correct} ?`,
      "email_domaine_suspect"
    );
  }
}

const db = () => getSupabaseAdmin();

async function verifierCategorie(id) {
  const { data, error } = await db().from("categorie").select("id").eq("id", id).limit(1);
  if (error) throw erreurBase(error, "lecture de la catégorie");
  if (!data?.length) {
    throw new HttpError(400, "Cette catégorie n'existe pas.", "categorie_introuvable");
  }
}

// La personne a-t-elle un compte de connexion ? (sa fiche contient un
// identifiant qui existe dans les comptes Supabase.)
export async function compteExiste(user) {
  if (!user.user_id) return false;
  const { data, error } = await db().auth.admin.getUserById(user.user_id);
  return !error && Boolean(data?.user);
}

async function creerCompte(email, nom, prenom) {
  const motDePasse = genererMotDePasseProvisoire();
  const { data, error } = await db().auth.admin.createUser({
    email,
    password: motDePasse,
    app_metadata: { mdp_provisoire: true },
    email_confirm: true,
    user_metadata: { nom, prenom },
  });
  if (error) {
    if (error.status === 422 || /already|registered/i.test(error.message ?? "")) {
      throw new HttpError(
        409,
        "Un compte de connexion existe déjà avec cette adresse. Contactez le comité technique.",
        "compte_existant"
      );
    }
    throw erreurBase(error, "création du compte");
  }
  return { id: data.user.id, motDePasse };
}

// Un échec d'envoi n'annule pas la création : la personne peut toujours passer
// par « Mot de passe oublié ».
async function envoyerIdentifiants({ email, prenom, motDePasse }) {
  try {
    const base = process.env.FRONT_RESET_URL;
    const lien = base ? new URL("/admin/connexion", base).href : null;
    const mail = emailIdentifiants({ prenom, email, motDePasse, lien });
    await envoyerEmail({ a: email, nom: prenom, sujet: mail.sujet, html: mail.html, texte: mail.texte });
    return true;
  } catch (e) {
    console.error("Identifiants non envoyés :", e);
    return false;
  }
}

async function annuler(etapes) {
  for (const etape of [...etapes].reverse()) {
    try {
      await etape();
    } catch (e) {
      console.error("Nettoyage incomplet :", e);
    }
  }
}

// Crée une personne du personnel. ctx : { user, roles } de la personne connectée
// (PCO ou comité technique, déjà contrôlé par la route).
//
// Corps :
//   nom, prenom, email                obligatoires
//   role                              super_user, pco, resp_categorie,
//                                     resp_commission, formateur, encadreur,
//                                     jure ou partenaire
//   id_categorie                      obligatoire pour resp_categorie ; facultatif
//                                     pour jure, formateur et encadreur
//   commission                        obligatoire pour resp_commission
//   numero                            facultatif
//   avec_compte                       true (défaut) ou false. Un compte est
//                                     obligatoire pour les rôles avec interface ;
//                                     il peut être refusé pour formateur,
//                                     encadreur, juré et partenaire extérieurs
//                                     à l'université (badge envoyé par e-mail seulement)
//
// Si l'adresse correspond déjà à une personne, on lui ajoute ce rôle (et un
// compte si elle n'en a pas) au lieu de créer un doublon.
export async function creerPersonnel(ctx, corps) {
  const role = corps.role;
  const def = ROLES[role];
  if (!def) {
    throw new HttpError(
      400,
      `Le rôle est invalide. Valeurs possibles : ${ROLES_PERSONNEL.join(", ")}.`,
      "role_invalide"
    );
  }
  if (def.reserveSuperUser && !estSuperUser(ctx)) {
    throw new HttpError(
      403,
      "Seul le comité technique peut créer un membre du comité technique.",
      "acces_refuse"
    );
  }

  const nom = valideTexte(corps.nom, "nom", { max: 80 });
  const prenom = valideTexte(corps.prenom, "prénom", { max: 80 });
  const email = valideEmail(corps.email);
  verifierDomaine(email);
  const numero = corps.numero ? valideNumero(corps.numero) : null;

  const veutCategorie = corps.id_categorie !== undefined && corps.id_categorie !== null && corps.id_categorie !== "";
  let idCategorie = null;
  if (veutCategorie) {
    idCategorie = valideEntier(corps.id_categorie, "id_categorie");
    await verifierCategorie(idCategorie);
  }
  if (def.categorieObligatoire && !idCategorie) {
    throw new HttpError(400, "La catégorie est obligatoire pour ce rôle.", "categorie_requise");
  }
  // Seuls ces rôles portent une catégorie : on ignore la valeur pour les autres.
  if (!["resp_categorie", "jure", "formateur", "encadreur"].includes(role)) idCategorie = null;

  let commission = null;
  if (def.commissionObligatoire) {
    if (!COMMISSIONS.includes(corps.commission)) {
      throw new HttpError(
        400,
        `La commission est obligatoire (${COMMISSIONS.join(", ")}).`,
        "commission_requise"
      );
    }
    commission = corps.commission;
  }

  const avecCompte = corps.avec_compte === undefined ? true : corps.avec_compte === true;
  if (!avecCompte && def.compteObligatoire) {
    throw new HttpError(400, "Un compte de connexion est obligatoire pour ce rôle.", "compte_obligatoire");
  }

  const base = db();
  const nettoyage = [];
  let user = await userParEmail(email);
  let compteCree = false;
  let motDePasse = null;
  let roleRow;
  let roleReactive = false;
  let attribution;

  try {
    // 1) La fiche et, si besoin, le compte de connexion.
    if (!user) {
      const compte = avecCompte ? await creerCompte(email, nom, prenom) : null;
      const authId = compte?.id ?? null;
      motDePasse = compte?.motDePasse ?? null;
      if (authId) nettoyage.push(() => base.auth.admin.deleteUser(authId));
      compteCree = Boolean(authId);

      // Une fonction automatique de la base a pu créer la fiche à la création du compte.
      let existante = null;
      if (authId) {
        const { data, error } = await base.from("user").select("*").eq("user_id", authId).limit(1);
        if (error) throw erreurBase(error, "lecture du profil");
        existante = data?.[0] ?? null;
      }
      const ligne = { nom, prenom, email, numero };
      if (existante) {
        const { data, error } = await base
          .from("user")
          .update(ligne)
          .eq("id", existante.id)
          .select("*")
          .single();
        if (error) throw erreurBase(error, "mise à jour du profil");
        user = data;
      } else {
        const { data, error } = await base
          .from("user")
          .insert(authId ? { ...ligne, user_id: authId } : ligne)
          .select("*")
          .single();
        if (error) throw erreurBase(error, "création du profil");
        user = data;
        nettoyage.push(() => base.from("user").delete().eq("id", data.id));
      }
    } else if (avecCompte && !(await compteExiste(user))) {
      // Personne déjà connue (par exemple un invité extérieur) : on lui crée un compte.
      const ancienUserId = user.user_id ?? null;
      const compte = await creerCompte(email, user.nom ?? nom, user.prenom ?? prenom);
      const authId = compte.id;
      motDePasse = compte.motDePasse;
      nettoyage.push(() => base.auth.admin.deleteUser(authId));
      const { error } = await base.from("user").update({ user_id: authId }).eq("id", user.id);
      if (error) throw erreurBase(error, "liaison du compte");
      nettoyage.push(() => base.from("user").update({ user_id: ancienUserId }).eq("id", user.id));
      user = { ...user, user_id: authId };
      compteCree = true;
    }

    // 2) Le rôle. S'il existait déjà mais avait été désactivé, on le réactive.
    const { data: existants, error: errRoles } = await base
      .from("role_utilisateur")
      .select("id, actif, id_categorie, commission")
      .eq("id_user", user.id)
      .eq("role", role);
    if (errRoles) throw erreurBase(errRoles, "lecture des rôles");
    const existant = (existants ?? []).find(
      (r) => (r.id_categorie ?? null) === idCategorie && (r.commission ?? null) === commission
    );
    if (existant?.actif) {
      throw new HttpError(409, "Cette personne a déjà ce rôle.", "role_existant");
    }

    if (existant) {
      const { error } = await base
        .from("role_utilisateur")
        .update({ actif: true, cree_par: ctx.user.id })
        .eq("id", existant.id);
      if (error) throw erreurBase(error, "réactivation du rôle");
      roleRow = { id: existant.id };
      roleReactive = true;
      nettoyage.push(() => base.from("role_utilisateur").update({ actif: false }).eq("id", existant.id));
    } else {
      const { data, error } = await base
        .from("role_utilisateur")
        .insert({
          id_user: user.id,
          role,
          id_categorie: idCategorie,
          commission,
          cree_par: ctx.user.id,
        })
        .select("id")
        .single();
      if (error) {
        if (error.code === "23505") {
          throw new HttpError(409, "Cette personne a déjà ce rôle.", "role_existant");
        }
        throw erreurBase(error, "création du rôle");
      }
      roleRow = data;
      nettoyage.push(() => base.from("role_utilisateur").delete().eq("id", data.id));
    }

    // 3) Le badge : créé et envoyé par le service des badges. S'il est
    // injoignable ou refuse (badge d'un autre type), tout est annulé.
    attribution = await attribuerBadge({
      idUser: user.id,
      type: def.badge,
      creePar: ctx.user.id,
    });
  } catch (e) {
    await annuler(nettoyage);
    throw e;
  }

  // Après le badge : on n'envoie pas d'identifiants pour une création annulée.
  const identifiantsEnvoyes = motDePasse
    ? await envoyerIdentifiants({ email, prenom, motDePasse })
    : null;

  const messages = ["La personne a été créée."];
  messages.push(
    attribution.email_envoye
      ? "Son badge lui a été envoyé par e-mail."
      : "L'e-mail du badge n'a pas pu être envoyé : utilisez la réémission du badge."
  );
  if (identifiantsEnvoyes === true) messages.push("Ses identifiants lui ont été envoyés.");
  if (identifiantsEnvoyes === false) {
    messages.push("Ses identifiants n'ont pas pu être envoyés : la personne doit utiliser « Mot de passe oublié ».");
  }

  return {
    status: "ok",
    message: messages.join(" "),
    identifiants_envoyes: identifiantsEnvoyes,
    id_user: user.id,
    id_role: roleRow.id,
    role,
    role_reactive: roleReactive,
    badge_type: attribution.type,
    compte_cree: compteCree,
    email_envoye: attribution.email_envoye,
  };
}

// ---------------------------------------------------------------------
// Liste
// ---------------------------------------------------------------------

async function idsParRecherche(q) {
  const nettoye = String(q).replace(/[,()%*\\]/g, " ").trim();
  if (nettoye.length < 2) {
    throw new HttpError(400, "La recherche doit contenir au moins 2 caractères.", "recherche_courte");
  }
  const { data, error } = await db()
    .from("user")
    .select("id")
    .or(`nom.ilike.%${nettoye}%,prenom.ilike.%${nettoye}%,email.ilike.%${nettoye}%`)
    .limit(500);
  if (error) throw erreurBase(error, "recherche de personnes");
  return (data ?? []).map((u) => u.id);
}

// Liste des rôles du personnel (une ligne par rôle), avec la personne et son badge actif.
//   role (filtre), q (nom, prénom ou e-mail), actif (true par défaut), page, limite
export async function listerPersonnel({ role, q, actif = true, page = 1, limite = 50 }) {
  if (role && !ROLES[role]) {
    throw new HttpError(400, "Le rôle est invalide.", "role_invalide");
  }

  let requete = db()
    .from("role_utilisateur")
    .select("*", { count: "exact" })
    .order("cree_le", { ascending: false })
    .eq("actif", actif);
  if (role) requete = requete.eq("role", role);
  if (q) {
    const ids = await idsParRecherche(q);
    if (!ids.length) return { total: 0, page, limite, personnel: [] };
    requete = requete.in("id_user", ids);
  }

  const debut = (page - 1) * limite;
  const { data, count, error } = await requete.range(debut, debut + limite - 1);
  if (error) throw erreurBase(error, "liste du personnel");

  const ids = [...new Set((data ?? []).map((r) => r.id_user))];
  const personnes = new Map();
  const badges = new Map();
  if (ids.length) {
    const { data: users, error: e2 } = await db()
      .from("user")
      .select("id, nom, prenom, email")
      .in("id", ids);
    if (e2) throw erreurBase(e2, "lecture des personnes");
    for (const u of users ?? []) personnes.set(u.id, u);

    const { data: qr, error: e3 } = await db()
      .from("qrcode")
      .select("id_user, type")
      .in("id_user", ids)
      .eq("actif", true);
    if (e3) throw erreurBase(e3, "lecture des badges");
    for (const b of qr ?? []) badges.set(b.id_user, b.type);
  }

  return {
    total: count ?? 0,
    page,
    limite,
    personnel: (data ?? []).map((r) => ({
      id_role: r.id,
      role: r.role,
      id_categorie: r.id_categorie,
      commission: r.commission,
      actif: r.actif,
      peut_modifier: r.role === "super_user" || r.peut_modifier === true,
      cree_le: r.cree_le,
      badge_actif: badges.get(r.id_user) ?? null,
      personne: personnes.get(r.id_user) ?? { id: r.id_user },
    })),
  };
}

// ---------------------------------------------------------------------
// Droit de modification (deux personnes au maximum par comité)
// ---------------------------------------------------------------------

const MAX_MODIFICATEURS = 2;
const ROLES_DE_COMITE = ["pco", "resp_categorie", "resp_commission"];

async function detenteurs(r) {
  let requete = db()
    .from("role_utilisateur")
    .select("id, id_user")
    .eq("role", r.role)
    .eq("actif", true)
    .eq("peut_modifier", true);
  if (r.role === "resp_categorie") requete = requete.eq("id_categorie", r.id_categorie);
  if (r.role === "resp_commission") requete = requete.eq("commission", r.commission);
  const { data, error } = await requete;
  if (error) throw erreurBase(error, "lecture des droits de modification");
  return (data ?? []).filter((d) => d.id !== r.id);
}

async function limiteAtteinte(autres) {
  let noms = "";
  if (autres.length) {
    const { data } = await db()
      .from("user")
      .select("nom, prenom")
      .in("id", autres.map((a) => a.id_user));
    noms = (data ?? []).map((u) => `${u.prenom} ${u.nom}`).join(", ");
  }
  return new HttpError(
    409,
    `Deux personnes ont déjà ce droit dans ce comité${noms ? ` : ${noms}` : ""}. Retirez-le d'abord à l'une d'elles.`,
    "limite_modification"
  );
}

// Donne ou retire le droit de modifier à un membre d'un comité.
export async function definirDroitModification(idRole, autoriser) {
  if (typeof autoriser !== "boolean") {
    throw new HttpError(400, "Le champ « autoriser » doit valoir true ou false.", "champ_invalide");
  }
  const r = await lireRole(idRole);
  if (r.role === "super_user") {
    throw new HttpError(400, "Le comité technique a toujours le droit de modifier.", "role_sans_objet");
  }
  if (!ROLES_DE_COMITE.includes(r.role)) {
    throw new HttpError(400, "Ce droit ne concerne que les membres des comités.", "role_sans_objet");
  }
  if (autoriser && !r.actif) {
    throw new HttpError(409, "Ce rôle est désactivé : réactivez-le d'abord.", "role_inactif");
  }

  const sansLimite = r.role === "resp_commission" && r.commission === "technique";
  if (autoriser && !sansLimite) {
    const autres = await detenteurs(r);
    if (autres.length >= MAX_MODIFICATEURS) throw await limiteAtteinte(autres);
  }

  const { error } = await db().from("role_utilisateur").update({ peut_modifier: autoriser }).eq("id", r.id);
  if (error) {
    // La base a le dernier mot si deux demandes arrivent en même temps.
    if (error.code === "23514") throw await limiteAtteinte(await detenteurs(r));
    throw erreurBase(error, "changement du droit de modification");
  }
  return {
    status: "ok",
    message: autoriser ? "Cette personne peut maintenant modifier." : "Le droit de modifier a été retiré.",
    id_role: r.id,
    peut_modifier: autoriser,
  };
}

// ---------------------------------------------------------------------
// Désactiver et réactiver un rôle
// ---------------------------------------------------------------------

async function lireRole(idRole) {
  const { data, error } = await db()
    .from("role_utilisateur")
    .select("*")
    .eq("id", idRole)
    .limit(1);
  if (error) throw erreurBase(error, "lecture du rôle");
  if (!data?.length) throw new HttpError(404, "Rôle introuvable.", "role_introuvable");
  return data[0];
}

async function badgeActifDe(idUser) {
  const { data, error } = await db()
    .from("qrcode")
    .select("id, type")
    .eq("id_user", idUser)
    .eq("actif", true)
    .limit(1);
  if (error) throw erreurBase(error, "lecture du badge");
  return data?.[0] ?? null;
}

// Désactive un rôle (la personne perd l'accès qui va avec). Le rôle reste en
// base : il peut être réactivé. ATTENTION : le BADGE n'est pas désactivé ici
// (c'est le comité technique, avec POST /api/badges/{id}/desactiver) : la
// réponse indique le badge encore actif.
//
// Règles : seul le comité technique retire un rôle du comité technique ; on ne
// retire pas son propre rôle ; on ne retire pas le dernier membre du comité technique.
export async function desactiverRole(ctx, idRole) {
  const r = await lireRole(idRole);

  if (r.role === "super_user" && !estSuperUser(ctx)) {
    throw new HttpError(
      403,
      "Seul le comité technique peut retirer un membre du comité technique.",
      "acces_refuse"
    );
  }
  if (r.id_user === ctx.user.id) {
    throw new HttpError(403, "Vous ne pouvez pas retirer votre propre rôle.", "role_propre");
  }
  if (!r.actif) throw new HttpError(409, "Ce rôle est déjà désactivé.", "role_deja_inactif");

  if (r.role === "super_user") {
    const { count, error } = await db()
      .from("role_utilisateur")
      .select("id", { count: "exact", head: true })
      .eq("role", "super_user")
      .eq("actif", true);
    if (error) throw erreurBase(error, "comptage du comité technique");
    if ((count ?? 0) <= 1) {
      throw new HttpError(
        409,
        "Impossible de retirer le dernier membre du comité technique.",
        "dernier_super_user"
      );
    }
  }

  const { error } = await db().from("role_utilisateur").update({ actif: false }).eq("id", idRole);
  if (error) throw erreurBase(error, "désactivation du rôle");

  const badge = await badgeActifDe(r.id_user);
  return {
    status: "ok",
    message: badge
      ? "Le rôle a été désactivé. Le badge de cette personne reste actif : le comité technique peut le désactiver."
      : "Le rôle a été désactivé.",
    id_role: r.id,
    id_user: r.id_user,
    role: r.role,
    badge_actif: badge,
  };
}

// Réactive un rôle désactivé.
export async function reactiverRole(ctx, idRole) {
  const r = await lireRole(idRole);

  if (r.role === "super_user" && !estSuperUser(ctx)) {
    throw new HttpError(
      403,
      "Seul le comité technique peut réactiver un membre du comité technique.",
      "acces_refuse"
    );
  }
  if (r.actif) throw new HttpError(409, "Ce rôle est déjà actif.", "role_deja_actif");

  const { error } = await db().from("role_utilisateur").update({ actif: true }).eq("id", idRole);
  if (error) throw erreurBase(error, "réactivation du rôle");

  return {
    status: "ok",
    message: "Le rôle a été réactivé.",
    id_role: r.id,
    id_user: r.id_user,
    role: r.role,
  };
}
