import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { chercherEtudiant } from "./pco.js";
import { userParMatricule, userParEmail } from "./invites.js";
import { envoyerCode, consommerCode } from "./verification.js";
import { creerSession } from "./sessionBenevole.js";
import { valideMatricule, valideEmail, valideCode, valideNumero, valideTexte } from "./validation.js";
import { fenetreCandidatures, verifierEligibilite, masquer } from "./benevoles.js";

// Inscription et connexion des bénévoles, comme pour les participants :
// matricule, e-mail, code reçu par e-mail. Aucun compte Supabase, aucun mot de
// passe. Le jeton renvoyé (lib/sessionBenevole.js) sert ensuite à tout appeler
// (candidature, scan, badge).
//
// Trois étapes :
//   1. matricule  : l'étudiant est vérifié auprès de l'API des PCO.
//   2. code       : un code est envoyé à l'e-mail (celui du compte, ou celui
//                   saisi pour un nouveau compte).
//   3. verifier   : le code est contrôlé ; le compte et la demande sont créés
//                   si besoin ; le jeton de session est renvoyé.
//
// Voir docs/api-benevoles.md.

const db = () => getSupabaseAdmin();

async function demandeDe(idUser) {
  const { data, error } = await db()
    .from("demande_benevole")
    .select("id, statut")
    .eq("id_user", idUser)
    .order("cree_le", { ascending: false })
    .limit(1);
  if (error) throw erreurBase(error, "lecture de la demande");
  return data?.[0] ?? null;
}

async function estBenevoleActif(idUser) {
  const { data, error } = await db()
    .from("role_utilisateur")
    .select("id")
    .eq("id_user", idUser)
    .eq("role", "benevole")
    .eq("actif", true)
    .limit(1);
  if (error) throw erreurBase(error, "lecture des rôles");
  return (data?.length ?? 0) > 0;
}

function personneDe(user) {
  return { prenom: user.prenom ?? null, nom: user.nom ?? null, email: user.email ?? null, matricule: user.matricule ?? null };
}

// Une personne peut se connecter par code si elle a déjà une demande ou si elle
// est bénévole.
async function peutSeConnecter(user) {
  return Boolean(user && ((await demandeDe(user.id)) || (await estBenevoleActif(user.id))));
}

function verifierFenetreOuverte() {
  const f = fenetreCandidatures();
  if (!f.ouvertes) throw new HttpError(403, f.message, "candidatures_fermees");
}

// Contrôles communs aux étapes 2 et 3. Renvoie :
//   mode "connexion"   : la personne a déjà une demande ou est bénévole ;
//   mode "candidature" : une nouvelle demande va être créée.
async function preparer(corps) {
  const matricule = valideMatricule(corps?.matricule);
  const user = await userParMatricule(matricule);

  let mode = "candidature";
  if (user && ((await demandeDe(user.id)) || (await estBenevoleActif(user.id)))) mode = "connexion";

  let etudiant = null;
  if (!user) {
    etudiant = await chercherEtudiant(matricule);
    if (!etudiant) {
      throw new HttpError(404, "Matricule introuvable. Vérifiez votre saisie.", "matricule_introuvable");
    }
  }

  if (mode === "candidature") {
    verifierFenetreOuverte();
    if (user) await verifierEligibilite(user);
  }

  // Un compte qui a déjà une adresse ne peut recevoir le code qu'à celle-là :
  // sinon n'importe qui, avec le matricule d'un autre, prendrait sa session.
  const stocke = user?.email ? String(user.email).trim().toLowerCase() : null;
  const email = valideEmail(corps?.email ?? stocke);
  if (stocke && email !== stocke) {
    throw new HttpError(400, "Cette adresse ne correspond pas à celle de votre compte.", "email_different");
  }
  if (!stocke) {
    const autre = await userParEmail(email);
    if (autre && (!user || autre.id !== user.id)) {
      throw new HttpError(409, "Cette adresse est déjà utilisée par un autre compte.", "email_deja_utilise");
    }
  }

  return { matricule, user, etudiant, mode, email };
}

// Étape 1 : le matricule est-il celui d'un étudiant de l'UPB, et la personne
// a-t-elle déjà un compte ?
export async function verifierMatricule(corps) {
  const matricule = valideMatricule(corps?.matricule);
  const user = await userParMatricule(matricule);
  const etudiant = await chercherEtudiant(matricule);
  if (!etudiant) {
    throw new HttpError(404, "Matricule introuvable. Vérifiez votre saisie.", "matricule_introuvable");
  }
  return {
    status: "ok",
    statut: user ? "existant" : "nouveau",
    etudiant: {
      nom: etudiant.nom,
      prenom: etudiant.prenom,
      filiere: etudiant.filiere ?? null,
      niveau: etudiant.niveau ?? null,
    },
    // Adresse du compte, masquée : la personne la retape en entier à l'étape 2.
    email_masque: user?.email ? masquer(String(user.email).trim().toLowerCase()) : null,
    candidatures: fenetreCandidatures(),
  };
}

// Étape 2 : envoie le code. Corps : { matricule, email }.
export async function envoyerCodeAcces(corps) {
  const { email } = await preparer(corps);
  await envoyerCode(email);
  return {
    status: "ok",
    message: `Un code de vérification a été envoyé à ${masquer(email)}.`,
    email: masquer(email),
  };
}

// Étape 3 : contrôle le code, crée le compte et la demande si besoin, renvoie
// le jeton. Corps : { matricule, email, code, conditions_acceptees (obligatoire
// pour créer un compte), numero?, message? }.
export async function verifierAcces(corps) {
  const code = valideCode(corps?.code);
  const numero = corps?.numero ? valideNumero(corps.numero) : null;
  const message = corps?.message ? valideTexte(corps.message, "message", { max: 500 }) : null;
  const { matricule, user, etudiant, mode, email } = await preparer(corps);

  // Comme pour les participants : un compte n'est créé qu'avec le consentement.
  if (!user && corps?.conditions_acceptees !== true) {
    throw new HttpError(400, "Acceptez les conditions d'utilisation pour continuer.", "conditions_non_acceptees");
  }

  // Le code ne sert qu'une fois, et seulement quand tout le reste est valide.
  await consommerCode(email, code);

  let compte = user;
  let statutCompte = "existant";
  if (!compte) {
    const { data, error } = await db()
      .from("user")
      .insert({
        // user_id explicite : la valeur par défaut de la colonne ne correspond
        // à aucun compte de connexion.
        user_id: null,
        nom: etudiant.nom,
        prenom: etudiant.prenom,
        filiere: etudiant.filiere ?? null,
        niveau: etudiant.niveau ?? null,
        genre: etudiant.genre ?? null,
        matricule,
        email,
        numero,
        participant: false,
        role: false,
        invite: false,
      })
      .select("*")
      .single();
    if (error) {
      if (error.code === "23505") {
        throw new HttpError(409, "Ce matricule ou cette adresse est déjà utilisé. Réessayez.", "compte_existant");
      }
      throw erreurBase(error, "création du compte");
    }
    compte = data;
    statutCompte = "cree";
  } else {
    const maj = {};
    if (!compte.email) maj.email = email;
    if (!compte.numero && numero) maj.numero = numero;
    if (Object.keys(maj).length) {
      const { error } = await db().from("user").update(maj).eq("id", compte.id);
      if (error) throw erreurBase(error, "mise à jour du profil");
    }
  }

  let demande = await demandeDe(compte.id);
  if (mode === "candidature") {
    const { data, error } = await db()
      .from("demande_benevole")
      .insert({ id_user: compte.id, message })
      .select("id, statut")
      .single();
    if (error && error.code !== "23505") throw erreurBase(error, "enregistrement de la demande");
    if (data) demande = data;
  }

  return {
    status: "ok",
    statut: statutCompte,
    message:
      mode === "candidature"
        ? "Votre demande de bénévole a été enregistrée. Les organisateurs vous répondront."
        : "Connexion réussie.",
    token: creerSession(compte.id),
    personne: personneDe({ ...compte, email }),
    demande: demande ? { id: demande.id, statut: demande.statut } : null,
  };
}

// ---------------------------------------------------------------------
// Connexions suivantes : e-mail + code
// ---------------------------------------------------------------------

const MESSAGE_CODE_ENVOYE = "Si cette adresse correspond à un compte bénévole, un code vient d'être envoyé.";

// Corps : { email }. La réponse est la même que l'adresse corresponde ou non à
// un compte, pour ne pas révéler qui est bénévole.
export async function envoyerCodeConnexion(corps) {
  const email = valideEmail(corps?.email);
  const user = await userParEmail(email);
  if (await peutSeConnecter(user)) {
    try {
      await envoyerCode(email);
    } catch (e) {
      // Trop de codes demandés : même réponse qu'un envoi réussi.
      if (!(e instanceof HttpError) || e.status !== 429) throw e;
    }
  }
  return { status: "ok", message: MESSAGE_CODE_ENVOYE };
}

// Corps : { email, code }. Même forme de réponse que verifierAcces.
export async function verifierCodeConnexion(corps) {
  const email = valideEmail(corps?.email);
  const code = valideCode(corps?.code);
  const user = await userParEmail(email);
  if (!(await peutSeConnecter(user))) {
    throw new HttpError(400, "Code invalide ou expiré.", "code_invalide");
  }
  await consommerCode(email, code);
  const demande = await demandeDe(user.id);
  return {
    status: "ok",
    statut: "existant",
    message: "Connexion réussie.",
    token: creerSession(user.id),
    personne: personneDe(user),
    demande: demande ? { id: demande.id, statut: demande.statut } : null,
  };
}
