import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { chercherEtudiant } from "./pco.js";
import { userParMatricule } from "./invites.js";
import { attribuerBadge } from "./badgesClient.js";
import { envoyerEmail } from "./brevo.js";
import { emailRencontreBenevole, emailRefusBenevole } from "./emails.js";
import { peutDeciderBenevoles, exiger } from "./permissions.js";
import { envoyerCode, consommerCode } from "./verification.js";
import { notifier } from "./notificationsBenevole.js";
import {
  valideTexte,
  valideNumero,
  valideMatricule,
  valideCode,
  valideListeIds,
  valideDateHeure,
} from "./validation.js";
import { filtreRecherche } from "./recherche.js";

// Bénévoles : candidature sur le site, rencontre éventuelle (individuelle ou
// groupée), acceptation ou refus par les PCO et le comité technique. Les
// bénévoles acceptés sont ensuite répartis par la Logistique (lib/dispositions.js).
// Voir docs/api-benevoles.md.
//
// Table : demande_benevole (statuts en_attente, rencontre_demandee, acceptee,
// refusee). L'acceptation donne le rôle "benevole" et le badge "benevole".

const db = () => getSupabaseAdmin();

const STATUTS = ["en_attente", "rencontre_demandee", "acceptee", "refusee"];
const EN_COURS = ["en_attente", "rencontre_demandee"];
const COLONNES =
  "id, id_user, statut, message, rencontre_demandee_le, id_rencontre, decide_par, decide_le, motif_refus, cree_le";

// ---------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------

async function annuler(etapes) {
  for (const etape of [...etapes].reverse()) {
    try {
      await etape();
    } catch (e) {
      console.error("Nettoyage incomplet :", e);
    }
  }
}

// Fenêtre des candidatures, réglée par BENEVOLES_OUVERTURE et BENEVOLES_CLOTURE
// (dates ISO avec fuseau, par exemple 2027-01-20T08:00:00Z).
// Les candidatures sont FERMÉES tant que BENEVOLES_OUVERTURE n'est pas renseignée
// (la date d'ouverture n'est pas encore connue). Pour les ouvrir : y mettre la date
// officielle ; BENEVOLES_CLOTURE est facultative. Le message est fait pour être
// affiché tel quel par le front.
const fmtDate = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Africa/Abidjan",
});

export function fenetreCandidatures() {
  const maintenant = Date.now();
  const ouverture = Date.parse(process.env.BENEVOLES_OUVERTURE ?? "");
  const cloture = Date.parse(process.env.BENEVOLES_CLOTURE ?? "");
  const ouvertureOk = !Number.isNaN(ouverture);
  const clotureOk = !Number.isNaN(cloture);

  let ouvertes = true;
  let message = null;
  if (!ouvertureOk) {
    ouvertes = false;
    message = "Les candidatures de bénévoles ne sont pas encore ouvertes. La date d'ouverture sera annoncée prochainement.";
  } else if (maintenant < ouverture) {
    ouvertes = false;
    message = `Les candidatures de bénévoles ouvrent le ${fmtDate.format(ouverture)}.`;
  } else if (clotureOk && maintenant > cloture) {
    ouvertes = false;
    message = "Les candidatures de bénévoles sont closes.";
  }
  return {
    ouvertes,
    ouverture: ouvertureOk ? new Date(ouverture).toISOString() : null,
    cloture: clotureOk ? new Date(cloture).toISOString() : null,
    message,
  };
}

function verifierFenetre() {
  const f = fenetreCandidatures();
  if (!f.ouvertes) throw new HttpError(403, f.message, "candidatures_fermees");
}

// Membre actuel d'une équipe (le chef en fait partie). Un participant inscrit
// qui n'a pas d'équipe, ou qui en est sorti, n'est pas concerné.
async function aUneEquipe(user) {
  const { data, error } = await db()
    .from("membre")
    .select("id")
    .eq("id_user", user.id)
    .is("retire_le", null)
    .limit(1);
  if (error) throw erreurBase(error, "recherche d'équipe");
  return (data?.length ?? 0) > 0;
}

// Qui peut candidater : un étudiant de l'UPB (matricule vérifié) qui n'a aucun
// rôle actif, n'est pas invité (déjà inscrit comme invité) et n'est dans
// aucune équipe. Un participant sans équipe peut candidater. Le personnel (chefs de comité, PCO) ne
// passe pas par ici : le comité technique lui attribue un poste de scan.
export async function verifierEligibilite(user) {
  let invite = user.invite === true;
  if (!invite) {
    const { data, error } = await db().from("invite").select("id").eq("id_user", user.id).limit(1);
    if (error) throw erreurBase(error, "lecture des invités");
    invite = (data?.length ?? 0) > 0;
  }
  if (invite) {
    throw new HttpError(403, "Les invités ne peuvent pas être bénévoles.", "invite_non_autorise");
  }
  if (await aUneEquipe(user)) {
    throw new HttpError(
      403,
      "Vous êtes membre d'une équipe : vous ne pouvez pas être bénévole.",
      "deja_participant"
    );
  }
  const { data, error } = await db()
    .from("role_utilisateur")
    .select("id")
    .eq("id_user", user.id)
    .eq("actif", true)
    .limit(1);
  if (error) throw erreurBase(error, "lecture des rôles");
  if (data?.length) {
    throw new HttpError(
      403,
      "Vous avez déjà un rôle dans l'organisation : une candidature de bénévole n'est pas possible.",
      "role_actif"
    );
  }
}

async function lireUser(id) {
  const { data, error } = await db().from("user").select("*").eq("id", id).limit(1);
  if (error) throw erreurBase(error, "lecture de la personne");
  if (!data?.length) throw new HttpError(404, "Personne introuvable.", "personne_introuvable");
  return data[0];
}

async function lireDemande(id) {
  const { data, error } = await db().from("demande_benevole").select(COLONNES).eq("id", id).limit(1);
  if (error) throw erreurBase(error, "lecture de la demande");
  if (!data?.length) throw new HttpError(404, "Demande introuvable.", "demande_introuvable");
  return data[0];
}

function exigerDecision(ctx) {
  exiger(
    peutDeciderBenevoles(ctx),
    "Seuls les PCO (ayant le droit de modifier) et le comité technique décident des candidatures de bénévoles."
  );
}

function exigerEnCours(demande) {
  if (!EN_COURS.includes(demande.statut)) {
    throw new HttpError(
      409,
      "Cette demande a déjà été traitée.",
      "statut_invalide"
    );
  }
}

// ---------------------------------------------------------------------
// Côté candidat
// ---------------------------------------------------------------------

async function verifierPasDeDemandeActive(idUser) {
  const { data, error } = await db()
    .from("demande_benevole")
    .select("id, statut")
    .eq("id_user", idUser)
    .in("statut", [...EN_COURS, "acceptee"])
    .limit(1);
  if (error) throw erreurBase(error, "lecture des demandes");
  if (data?.length) {
    throw new HttpError(
      409,
      data[0].statut === "acceptee" ? "Vous êtes déjà bénévole." : "Vous avez déjà une demande en cours.",
      "demande_existante"
    );
  }
}

// L'adresse du compte (en minuscules) : c'est elle qui reçoit le code.
function emailDuCompte(user) {
  if (!user.email) {
    throw new HttpError(400, "Votre compte n'a pas d'adresse e-mail.", "email_requis");
  }
  return String(user.email).trim().toLowerCase();
}

export function masquer(email) {
  const [local, domaine] = email.split("@");
  return `${local.slice(0, 1)}***@${domaine}`;
}

// Étape 1 de la candidature : envoie un code de vérification à l'adresse e-mail
// du COMPTE de la personne connectée (valable 10 minutes). Refusé tout de suite
// pour un invité, un participant ou quelqu'un qui a déjà une demande.
export async function envoyerCodeBenevole(ctx) {
  verifierFenetre();
  await verifierEligibilite(ctx.user);
  await verifierPasDeDemandeActive(ctx.user.id);
  const email = emailDuCompte(ctx.user);
  await envoyerCode(email);
  return {
    status: "ok",
    message: `Un code de vérification a été envoyé à ${masquer(email)}.`,
    email: masquer(email),
  };
}

// Dépose une demande de bénévole. ctx : la personne connectée.
// Corps : { code, matricule?, numero?, message? }
//   code      : code reçu par e-mail (envoyerCodeBenevole), obligatoire.
//   matricule : obligatoire si le profil n'en a pas encore. Il est vérifié
//               auprès de l'API des PCO (l'étudiant doit être de l'UPB).
export async function deposerDemande(ctx, corps) {
  const user = ctx.user;
  verifierFenetre();
  await verifierEligibilite(user);

  await verifierPasDeDemandeActive(user.id);
  const email = emailDuCompte(user);
  const code = valideCode(corps.code);

  const stocke = user.matricule || null;
  const fourni = corps.matricule ? valideMatricule(corps.matricule) : null;
  if (stocke && fourni && stocke !== fourni) {
    throw new HttpError(400, "Ce matricule diffère de celui de votre profil.", "matricule_different");
  }
  const matricule = stocke ?? fourni;
  if (!matricule) {
    throw new HttpError(400, "Le matricule est obligatoire.", "matricule_requis");
  }

  const etudiant = await chercherEtudiant(matricule);
  if (!etudiant) {
    throw new HttpError(404, "Matricule introuvable. Vérifiez votre saisie.", "matricule_introuvable");
  }
  if (!stocke) {
    const autre = await userParMatricule(matricule);
    if (autre && autre.id !== user.id) {
      throw new HttpError(409, "Ce matricule est déjà utilisé par un autre compte.", "matricule_deja_utilise");
    }
  }

  const numero = corps.numero ? valideNumero(corps.numero) : null;
  const message = corps.message ? valideTexte(corps.message, "message", { max: 500 }) : null;

  // Vérification de l'e-mail : le code ne sert qu'une fois, et seulement quand
  // tout le reste est valide.
  await consommerCode(email, code);

  // Le profil est complété avec les informations de l'API des PCO (sans
  // écraser ce qui existe déjà).
  const maj = {};
  if (!stocke) maj.matricule = matricule;
  if (!user.filiere && etudiant.filiere) maj.filiere = etudiant.filiere;
  if (!user.niveau && etudiant.niveau) maj.niveau = etudiant.niveau;
  if (!user.genre && etudiant.genre) maj.genre = etudiant.genre;
  if (numero) maj.numero = numero;
  if (Object.keys(maj).length) {
    const { error } = await db().from("user").update(maj).eq("id", user.id);
    if (error) {
      if (error.code === "23505") {
        throw new HttpError(409, "Ce matricule est déjà utilisé par un autre compte.", "matricule_deja_utilise");
      }
      throw erreurBase(error, "mise à jour du profil");
    }
  }

  const { data, error } = await db()
    .from("demande_benevole")
    .insert({ id_user: user.id, message })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") {
      throw new HttpError(409, "Vous avez déjà une demande en cours.", "demande_existante");
    }
    throw erreurBase(error, "enregistrement de la demande");
  }

  return {
    status: "ok",
    message: "Votre demande de bénévole a été enregistrée. Les organisateurs vous répondront.",
    id_demande: data.id,
    statut: "en_attente",
  };
}

// La dernière demande de la personne connectée (ou null).
export async function maDemande(ctx) {
  const { data, error } = await db()
    .from("demande_benevole")
    .select(COLONNES)
    .eq("id_user", ctx.user.id)
    .order("cree_le", { ascending: false })
    .limit(1);
  if (error) throw erreurBase(error, "lecture de la demande");
  const d = data?.[0];
  return {
    status: "ok",
    candidatures: fenetreCandidatures(),
    demande: d
      ? {
          id: d.id,
          statut: d.statut,
          message: d.message,
          cree_le: d.cree_le,
          decide_le: d.decide_le,
          motif_refus: d.statut === "refusee" ? d.motif_refus : null,
        }
      : null,
  };
}

// ---------------------------------------------------------------------
// Côté PCO et comité technique
// ---------------------------------------------------------------------

export async function idsParRecherche(q) {
  const { data, error } = await db()
    .from("user")
    .select("id")
    .or(filtreRecherche(q, ["nom", "prenom", "email"]))
    .limit(500);
  if (error) throw erreurBase(error, "recherche de personnes");
  return (data ?? []).map((u) => u.id);
}

// Liste des demandes. statut : en_attente, rencontre_demandee, acceptee,
// refusee ou "toutes" ; par défaut, les demandes en cours.
export async function listerDemandes({ statut, q, page = 1, limite = 50 }) {
  if (statut && statut !== "toutes" && statut !== "en_cours" && !STATUTS.includes(statut)) {
    throw new HttpError(400, "Le statut est invalide.", "champ_invalide");
  }

  let requete = db()
    .from("demande_benevole")
    .select(COLONNES, { count: "exact" })
    .order("cree_le", { ascending: false });
  if (!statut || statut === "en_cours") requete = requete.in("statut", EN_COURS);
  else if (statut !== "toutes") requete = requete.eq("statut", statut);
  if (q) {
    const ids = await idsParRecherche(q);
    if (!ids.length) return { total: 0, page, limite, demandes: [] };
    requete = requete.in("id_user", ids);
  }

  const debut = (page - 1) * limite;
  const { data, count, error } = await requete.range(debut, debut + limite - 1);
  if (error) throw erreurBase(error, "liste des demandes");

  const ids = [...new Set((data ?? []).map((d) => d.id_user))];
  const personnes = new Map();
  if (ids.length) {
    const { data: users, error: e2 } = await db()
      .from("user")
      .select("id, nom, prenom, email, numero, matricule, filiere, niveau, genre")
      .in("id", ids);
    if (e2) throw erreurBase(e2, "lecture des candidats");
    for (const u of users ?? []) personnes.set(u.id, u);
  }

  const idsRencontres = [...new Set((data ?? []).map((d) => d.id_rencontre).filter(Boolean))];
  const rencontres = new Map();
  if (idsRencontres.length) {
    const { data: lignes, error: e3 } = await db()
      .from("rencontre_benevole")
      .select("id, date_heure, lieu")
      .in("id", idsRencontres);
    if (e3) throw erreurBase(e3, "lecture des rencontres");
    for (const r of lignes ?? []) rencontres.set(r.id, r);
  }

  return {
    total: count ?? 0,
    page,
    limite,
    demandes: (data ?? []).map((d) => ({
      id: d.id,
      statut: d.statut,
      message: d.message,
      cree_le: d.cree_le,
      rencontre_demandee_le: d.rencontre_demandee_le,
      rencontre: d.id_rencontre ? (rencontres.get(d.id_rencontre) ?? null) : null,
      decide_le: d.decide_le,
      motif_refus: d.motif_refus,
      personne: personnes.get(d.id_user) ?? { id: d.id_user },
    })),
  };
}

// Convoque un ou plusieurs candidats à la même rencontre (date et lieu saisis une
// seule fois). Chaque candidat reçoit un e-mail et peut y répondre directement
// (l'adresse de la personne connectée est en "répondre à").
// Corps : { ids_demandes: [1, 2, ...] (1 à 50), date_heure, lieu, note? }
export async function convoquerRencontre(ctx, corps = {}) {
  exigerDecision(ctx);
  const ids = valideListeIds(corps.ids_demandes, "ids_demandes");
  const dateHeure = valideDateHeure(corps.date_heure, "date_heure");
  const lieu = valideTexte(corps.lieu, "lieu", { max: 200 });
  const note = corps.note ? valideTexte(corps.note, "note", { max: 1000 }) : null;

  const base = db();
  const { data: demandes, error: errDemandes } = await base
    .from("demande_benevole")
    .select(COLONNES)
    .in("id", ids);
  if (errDemandes) throw erreurBase(errDemandes, "lecture des demandes");
  if ((demandes ?? []).length !== ids.length) {
    throw new HttpError(404, "Une des demandes est introuvable.", "demande_introuvable");
  }
  const traitees = demandes.filter((d) => !EN_COURS.includes(d.statut)).map((d) => d.id);
  if (traitees.length) {
    throw new HttpError(409, "Certaines demandes ont déjà été traitées.", "statut_invalide", {
      ids_demandes: traitees,
    });
  }

  const { data: users, error: errUsers } = await base
    .from("user")
    .select("id, nom, prenom, email")
    .in("id", demandes.map((d) => d.id_user));
  if (errUsers) throw erreurBase(errUsers, "lecture des candidats");
  const parId = new Map((users ?? []).map((u) => [u.id, u]));

  const { data: rencontre, error: errRencontre } = await base
    .from("rencontre_benevole")
    .insert({ date_heure: dateHeure.toISOString(), lieu, note, cree_par: ctx.user.id })
    .select("id")
    .single();
  if (errRencontre) throw erreurBase(errRencontre, "création de la rencontre");

  const { error: errMaj } = await base
    .from("demande_benevole")
    .update({
      statut: "rencontre_demandee",
      rencontre_demandee_le: new Date().toISOString(),
      id_rencontre: rencontre.id,
    })
    .in("id", ids);
  if (errMaj) {
    await base.from("rencontre_benevole").delete().eq("id", rencontre.id);
    throw erreurBase(errMaj, "mise à jour des demandes");
  }

  const quand = dateHeure.toLocaleString("fr-FR", {
    timeZone: "Africa/Abidjan",
    dateStyle: "full",
    timeStyle: "short",
  });
  const details = [`Date : ${quand}`, `Lieu : ${lieu}`, ...(note ? ["", note] : [])].join("\n");
  const repondreA = { email: ctx.user.email, nom: `${ctx.user.prenom ?? ""} ${ctx.user.nom ?? ""}`.trim() };

  const envois = await Promise.allSettled(
    demandes.map(async (d) => {
      const user = parId.get(d.id_user);
      if (!user?.email) throw new Error("adresse e-mail absente");
      const mail = emailRencontreBenevole({ prenom: user.prenom, details });
      await envoyerEmail({
        a: user.email,
        nom: `${user.prenom} ${user.nom}`,
        sujet: mail.sujet,
        html: mail.html,
        texte: mail.texte,
        repondreA,
      });
    })
  );
  const sansEmail = [];
  envois.forEach((e, i) => {
    if (e.status === "rejected") {
      console.error("E-mail de rencontre non envoyé :", e.reason);
      sansEmail.push(demandes[i].id);
    }
  });

  return {
    status: "ok",
    message: sansEmail.length
      ? `Rencontre créée, mais ${sansEmail.length} e-mail(s) n'ont pas pu être envoyés.`
      : "Rencontre créée. Les candidats ont reçu un e-mail.",
    id_rencontre: rencontre.id,
    date_heure: dateHeure.toISOString(),
    lieu,
    ids_demandes: ids,
    ids_demandes_sans_email: sansEmail,
  };
}

// Accepte la demande : rôle "benevole" + badge "Bénévole" envoyé par e-mail.
// Si le badge ne peut pas être créé (service indisponible, badge d'un autre
// type), tout est annulé et la demande reste en cours.
export async function accepterDemande(ctx, idDemande) {
  exigerDecision(ctx);
  const demande = await lireDemande(idDemande);
  exigerEnCours(demande);
  const user = await lireUser(demande.id_user);
  await verifierEligibilite(user); // la situation a pu changer depuis la demande

  const base = db();
  const nettoyage = [];
  let attribution;

  try {
    // Le rôle (réactivé s'il existait, désactivé).
    const { data: roles, error: errRoles } = await base
      .from("role_utilisateur")
      .select("id, actif, id_categorie, commission")
      .eq("id_user", user.id)
      .eq("role", "benevole");
    if (errRoles) throw erreurBase(errRoles, "lecture des rôles");
    const existant = (roles ?? []).find((r) => r.id_categorie == null && r.commission == null);

    if (!existant) {
      const { data, error } = await base
        .from("role_utilisateur")
        .insert({ id_user: user.id, role: "benevole", cree_par: ctx.user.id })
        .select("id")
        .single();
      if (error) throw erreurBase(error, "création du rôle");
      nettoyage.push(() => base.from("role_utilisateur").delete().eq("id", data.id));
    } else if (!existant.actif) {
      const { error } = await base
        .from("role_utilisateur")
        .update({ actif: true, cree_par: ctx.user.id })
        .eq("id", existant.id);
      if (error) throw erreurBase(error, "réactivation du rôle");
      nettoyage.push(() => base.from("role_utilisateur").update({ actif: false }).eq("id", existant.id));
    }

    // Le badge : créé et envoyé par le service des badges.
    attribution = await attribuerBadge({ idUser: user.id, type: "benevole", creePar: ctx.user.id });
  } catch (e) {
    await annuler(nettoyage);
    throw e;
  }

  const { error } = await base
    .from("demande_benevole")
    .update({ statut: "acceptee", decide_par: ctx.user.id, decide_le: new Date().toISOString() })
    .eq("id", idDemande);
  if (error) {
    // Le bénévole a déjà son rôle et son badge : on le signale sans tout défaire.
    console.error("Demande acceptée mais statut non mis à jour :", error);
    throw erreurBase(error, "mise à jour de la demande");
  }

  await notifier(user.id, "Demande acceptée", "Votre demande de bénévole a été acceptée. Bienvenue dans l'équipe.");
  return {
    status: "ok",
    message: attribution.email_envoye
      ? "Le bénévole a été accepté. Son badge lui a été envoyé par e-mail."
      : "Le bénévole a été accepté, mais l'e-mail du badge n'a pas pu être envoyé. Utilisez la réémission du badge.",
    id_demande: idDemande,
    statut: "acceptee",
    id_user: user.id,
    badge_type: attribution.type,
    email_envoye: attribution.email_envoye,
  };
}

// Refuse la demande, avec un e-mail au candidat. Il pourra redéposer une demande.
// Corps : { motif? } (affiché au candidat et conservé).
export async function refuserDemande(ctx, idDemande, corps = {}) {
  exigerDecision(ctx);
  const demande = await lireDemande(idDemande);
  exigerEnCours(demande);
  const user = await lireUser(demande.id_user);
  const motif = corps.motif ? valideTexte(corps.motif, "motif", { max: 500 }) : null;

  const { error } = await db()
    .from("demande_benevole")
    .update({
      statut: "refusee",
      decide_par: ctx.user.id,
      decide_le: new Date().toISOString(),
      motif_refus: motif,
    })
    .eq("id", idDemande);
  if (error) throw erreurBase(error, "mise à jour de la demande");

  await notifier(
    user.id,
    "Demande refusée",
    motif ? `Votre demande de bénévole n'a pas été retenue. Motif : ${motif}` : "Votre demande de bénévole n'a pas été retenue."
  );
  let emailEnvoye = true;
  const mail = emailRefusBenevole({ prenom: user.prenom, motif: motif ?? undefined });
  try {
    await envoyerEmail({
      a: user.email,
      nom: `${user.prenom} ${user.nom}`,
      sujet: mail.sujet,
      html: mail.html,
      texte: mail.texte,
    });
  } catch (e) {
    console.error("E-mail de refus non envoyé :", e);
    emailEnvoye = false;
  }

  return {
    status: "ok",
    message: emailEnvoye
      ? "La demande a été refusée. Le candidat a reçu un e-mail."
      : "La demande a été refusée, mais l'e-mail n'a pas pu être envoyé.",
    id_demande: idDemande,
    statut: "refusee",
    email_envoye: emailEnvoye,
  };
}
