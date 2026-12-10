import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { exiger, peutGererPostes } from "./permissions.js";
import { valideEntier, valideTexte, valideDateHeure } from "./validation.js";
import { monPoste, CONTEXTES_REPAS } from "./scanPostes.js";
import { envoyerEmail } from "./brevo.js";
import { emailMauvaisContexte } from "./emails.js";

// Enregistrement des scans (entrée, sortie, repas, présence formation) par une
// personne qui a un poste. Le poste en cours décide de ce que le scan signifie.
// Le matériel a son propre écran. Voir docs/api-scan.md et
// docs/parcours-benevole-scan.md.
//
// Résultat d'un scan : { resultat: accepte | deja | refuse, couleur: vert | orange | rouge,
// enregistre, message, ... }. Vert = accepté et enregistré ; orange = déjà fait ou
// incohérent, non enregistré ; rouge = refusé, non enregistré.

const db = () => getSupabaseAdmin();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIBELLE_CONTEXTE = { petit_dejeuner: "petit-déjeuner", dejeuner: "déjeuner", diner: "dîner" };
const EVENEMENT_REPAS = { petit_dejeuner: "repas_matin", dejeuner: "repas_midi", diner: "repas_soir" };
const DELAI_ALERTE_MS = 30 * 60_000;

export const accepte = (message, extra = {}) => ({
  status: "ok",
  resultat: "accepte",
  couleur: "vert",
  enregistre: true,
  message,
  ...extra,
});
export const deja = (message, extra = {}) => ({
  status: "ok",
  resultat: "deja",
  couleur: "orange",
  enregistre: false,
  message,
  ...extra,
});
export const refuse = (message, extra = {}) => ({
  status: "ok",
  resultat: "refuse",
  couleur: "rouge",
  enregistre: false,
  message,
  ...extra,
});

// La journée de concours repart à zéro à 5 h, heure d'Abidjan (UTC+0, sans
// changement d'heure). Même règle que la fonction SQL jour_concours.
export function debutJour(maintenant) {
  const d = new Date(
    Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate(), 5)
  );
  return d <= maintenant ? d : new Date(d.getTime() - 86_400_000);
}

export function heure(date) {
  return new Date(date).toLocaleTimeString("fr-FR", {
    timeZone: "Africa/Abidjan",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

const hm = (valeurTime) => String(valeurTime).slice(0, 5);

// ---------------------------------------------------------------------
// Scan
// ---------------------------------------------------------------------

export function jetonValide(valeur) {
  const jeton = typeof valeur === "string" ? valeur.trim().toLowerCase() : "";
  return UUID.test(jeton) ? jeton : null;
}

// Le badge d'un QR et la personne à qui il appartient, ou null s'il est inconnu.
export async function chercherBadge(base, jeton) {
  const { data: badges, error: errBadge } = await base
    .from("qrcode")
    .select("id, id_user, type, actif")
    .eq("jeton", jeton)
    .limit(1);
  if (errBadge) throw erreurBase(errBadge, "lecture du badge");
  const badge = badges?.[0];
  if (!badge) return null;

  let personne = { type_badge: badge.type };
  if (badge.id_user) {
    const { data: users, error: errUser } = await base
      .from("user")
      .select("nom, prenom")
      .eq("id", badge.id_user)
      .limit(1);
    if (errUser) throw erreurBase(errUser, "lecture de la personne");
    if (users?.[0]) personne = { nom: users[0].nom, prenom: users[0].prenom, type_badge: badge.type };
  }
  return { badge, personne };
}

// Corps : { jeton } : le contenu du QR (uuid du badge).
// options (scans faits hors ligne, rejoués à la synchronisation) :
//   quand     l'instant réel du scan (par défaut, maintenant) ;
//   idClient  identifiant du scan créé sur l'appareil (évite les doublons) ;
//   rejeu     vrai pour un scan ancien : aucune alerte e-mail n'est envoyée.
export async function enregistrerScan(ctx, corps = {}, { quand = new Date(), idClient = null, rejeu = false } = {}) {
  const poste = await monPoste(ctx, quand);
  if (!poste.poste) throw new HttpError(403, poste.message, poste.code);
  const plage = poste.poste;

  const base = db();
  const jeton = jetonValide(corps.jeton);
  const trouve = jeton ? await chercherBadge(base, jeton) : null;
  const suite = { ctx, base, plage, quand, idClient, badge: trouve?.badge ?? null };

  if (!trouve) {
    return conclure(suite, refuse("Badge non reconnu.", { code: "badge_inconnu", poste: plage.type_poste }));
  }
  const { badge, personne } = trouve;
  const commun = { personne, poste: plage.type_poste };
  if (!badge.actif) return conclure(suite, refuse("Badge désactivé.", { ...commun, code: "badge_desactive" }));

  const contexte = { ctx, base, badge, plage, maintenant: quand, idClient, rejeu, commun };

  switch (plage.type_poste) {
    case "entree":
    case "sortie":
      return conclure(suite, await scanPresence(contexte));
    case "repas":
      return conclure(suite, await scanRepas(contexte));
    case "presence_formation":
      return conclure(suite, await scanFormation(contexte));
    default:
      return conclure(
        suite,
        refuse("Le poste Matériel se scanne depuis l'écran Matériel.", { ...commun, code: "poste_materiel" })
      );
  }
}

// Types d'événement qui comptent comme « le même scan » pour chaque poste.
const EVENEMENTS_DU_POSTE = {
  entree: ["entree"],
  sortie: ["sortie"],
  repas: ["repas_matin", "repas_midi", "repas_soir"],
  presence_formation: ["presence_formation"],
};

// Ce que le front affiche sur la carte de résultat, en plus du verdict :
//   billet        numéro du badge scanné ;
//   profil        { type_badge, filiere, niveau, genre } de la personne ;
//   premier_scan  pour « déjà scanné » : { date_heure, par, poste } du scan déjà fait.
// Et, pour tout scan qui n'enregistre rien, une trace dans scan_tentative
// (historique du scanneur). Rien de tout cela ne bloque le scan.
async function conclure({ ctx, base, plage, quand, idClient, badge }, resultat) {
  if (!badge) {
    if (resultat.resultat !== "accepte") await tracerTentative({ ctx, base, plage, quand, idClient, badge }, resultat);
    return resultat;
  }
  const enrichi = { ...resultat, billet: badge.id };
  try {
    if (badge.id_user) {
      const { data } = await base.from("user").select("filiere, niveau, genre").eq("id", badge.id_user).limit(1);
      enrichi.profil = {
        type_badge: badge.type,
        filiere: data?.[0]?.filiere ?? null,
        niveau: data?.[0]?.niveau ?? null,
        genre: data?.[0]?.genre ?? null,
      };
    } else {
      enrichi.profil = { type_badge: badge.type, filiere: null, niveau: null, genre: null };
    }

    if (resultat.resultat === "deja") {
      const types = EVENEMENTS_DU_POSTE[plage.type_poste];
      if (types) {
        let requete = base
          .from("activite")
          .select("date_heure, poste, id_scanneur")
          .eq("id_qrcode", badge.id)
          .in("type_event", types)
          .is("annule_le", null)
          .order("date_heure", { ascending: true })
          .limit(1);
        if (plage.type_poste === "presence_formation") {
          if (plage.id_seance) requete = requete.eq("id_seance", plage.id_seance);
        } else {
          requete = requete.gte("date_heure", debutJour(quand).toISOString());
        }
        const { data: premiers } = await requete;
        const premier = premiers?.[0];
        if (premier) {
          let par = null;
          if (premier.id_scanneur) {
            const { data: scanneurs } = await base
              .from("user")
              .select("nom, prenom")
              .eq("id", premier.id_scanneur)
              .limit(1);
            if (scanneurs?.[0]) par = { nom: scanneurs[0].nom, prenom: scanneurs[0].prenom };
          }
          enrichi.premier_scan = { date_heure: premier.date_heure, par, poste: premier.poste };
        }
      }
    }
  } catch (e) {
    console.error("Enrichissement du résultat de scan non fait :", e);
  }

  if (resultat.resultat !== "accepte") await tracerTentative({ ctx, base, plage, quand, idClient, badge }, resultat);
  return enrichi;
}

async function tracerTentative({ ctx, base, plage, quand, idClient, badge }, resultat) {
  try {
    const { error } = await base.from("scan_tentative").insert({
      id_scanneur: ctx.user.id,
      id_planning: plage.id,
      id_qrcode: badge?.id ?? null,
      poste: plage.type_poste,
      resultat: resultat.resultat === "deja" ? "deja_scanne" : "refuse",
      code: resultat.code ?? null,
      message: resultat.message,
      date_heure: quand.toISOString(),
      id_client: idClient,
    });
    // 23505 : scan hors ligne déjà tracé lors d'une synchronisation précédente.
    if (error && error.code !== "23505") throw error;
  } catch (e) {
    console.error("Tentative de scan non tracée :", e);
  }
}

async function evenementsDuJour({ base, badge, maintenant }) {
  const { data, error } = await base
    .from("activite")
    .select("id, type_event, date_heure")
    .eq("id_qrcode", badge.id)
    .is("annule_le", null)
    .gte("date_heure", debutJour(maintenant).toISOString())
    .lte("date_heure", maintenant.toISOString())
    .order("date_heure", { ascending: false })
    .limit(100);
  if (error) throw erreurBase(error, "lecture des scans");
  return data ?? [];
}

async function inserer({ ctx, base, badge, plage, maintenant, idClient }, typeEvent, extra = {}) {
  const { data, error } = await base
    .from("activite")
    .insert({
      id_qrcode: badge.id,
      type_event: typeEvent,
      date_heure: maintenant.toISOString(),
      poste: plage.type_poste,
      id_scanneur: ctx.user.id,
      id_planning: plage.id,
      // Scan fait hors ligne : colonnes de database/scan/hors_ligne.sql.
      ...(idClient ? { id_client: idClient, synchronise_le: new Date().toISOString() } : {}),
      ...extra,
    })
    .select("id, date_heure")
    .single();
  if (error) throw erreurBase(error, "enregistrement du scan");
  return data;
}

// Entrée : jamais deux entrées de suite sans sortie. Sortie : demande une entrée.
// L'invité peut entrer et sortir (décidé).
async function scanPresence(c) {
  const evenements = await evenementsDuJour(c);
  const derniere = evenements.find((e) => e.type_event === "entree" || e.type_event === "sortie");

  if (c.plage.type_poste === "entree") {
    if (derniere?.type_event === "entree") {
      return deja(`Déjà entré à ${heure(derniere.date_heure)}.`, { ...c.commun, code: "deja_entre" });
    }
    const ligne = await inserer(c, "entree");
    return accepte("Entrée enregistrée.", { ...c.commun, id_scan: ligne.id });
  }

  if (!derniere) return deja("Aucune entrée enregistrée.", { ...c.commun, code: "pas_entre" });
  if (derniere.type_event === "sortie") {
    return deja(`Déjà sorti à ${heure(derniere.date_heure)}.`, { ...c.commun, code: "deja_sorti" });
  }
  const ligne = await inserer(c, "sortie");
  return accepte("Sortie enregistrée.", { ...c.commun, id_scan: ligne.id });
}

async function lireHoraires(base) {
  const { data, error } = await base.from("horaire_repas").select("contexte, heure_debut, heure_fin");
  if (error) throw erreurBase(error, "lecture des horaires de repas");
  return new Map((data ?? []).map((h) => [h.contexte, h]));
}

// Repas : horaires communs, un bénévole par contexte, une entrée enregistrée
// aujourd'hui, un repas par créneau. Pas de repas pour l'invité (décidé).
async function scanRepas(c) {
  const horaires = await lireHoraires(c.base);
  const attribue = c.plage.contexte_repas;
  const horaire = horaires.get(attribue);
  if (!horaire) {
    return refuse("Les horaires des repas ne sont pas fixés. Prévenez le comité technique.", {
      ...c.commun,
      code: "horaires_absents",
    });
  }

  const maintenantHM = heure(c.maintenant);
  const dans = (h) => h && maintenantHM >= hm(h.heure_debut) && maintenantHM < hm(h.heure_fin);

  if (!dans(horaire)) {
    const enCours = CONTEXTES_REPAS.find((ctxRepas) => dans(horaires.get(ctxRepas)));
    if (!enCours) return refuse("Aucun repas en cours.", { ...c.commun, code: "hors_horaire" });
    return mauvaisContexte(c, attribue, enCours);
  }

  if (c.badge.type === "invite") {
    return refuse("Ce badge ne donne pas droit au repas.", { ...c.commun, code: "pas_de_repas" });
  }

  const evenements = await evenementsDuJour(c);
  if (!evenements.some((e) => e.type_event === "entree")) {
    return refuse("Aucune entrée enregistrée aujourd'hui.", { ...c.commun, code: "pas_entre" });
  }
  const typeRepas = EVENEMENT_REPAS[attribue];
  const servi = evenements.find((e) => e.type_event === typeRepas);
  if (servi) {
    return deja(`Déjà servi à ${heure(servi.date_heure)}.`, { ...c.commun, code: "deja_servi" });
  }

  const ligne = await inserer(c, typeRepas);
  return accepte("Repas validé.", { ...c.commun, id_scan: ligne.id });
}

// Présence formation : tous les participants peuvent assister à toute formation
// (décidé) ; une présence par personne et par formation.
async function scanFormation(c) {
  const idSeance = c.plage.formation?.id;
  if (!idSeance) {
    return refuse("Ce poste n'est rattaché à aucune formation.", { ...c.commun, code: "formation_absente" });
  }
  // La présence ne s'enregistre que pendant une formation démarrée à la main (ni annulée, ni clôturée).
  const { data: seanceLue, error: errSeance } = await c.base
    .from("seance")
    .select("statut, statut_le")
    .eq("id", idSeance)
    .limit(1);
  if (errSeance) throw erreurBase(errSeance, "lecture de la formation");
  const statutSeance = seanceLue?.[0]?.statut;
  if (statutSeance === "annulee") {
    return refuse("Cette formation est annulée.", { ...c.commun, code: "formation_annulee" });
  }
  if (statutSeance === "cloturee") {
    // Un scan fait hors ligne pendant la séance et envoyé après sa clôture reste valable :
    // ce qui compte est l'heure réelle du scan, pas celle de la synchronisation.
    const closeLe = seanceLue[0].statut_le ? new Date(seanceLue[0].statut_le) : null;
    if (!(c.rejeu && closeLe && c.maintenant <= closeLe)) {
      return refuse("Cette formation est clôturée : la présence n'est plus enregistrée.", {
        ...c.commun,
        code: "formation_cloturee",
      });
    }
  } else if (statutSeance !== "en_cours") {
    return refuse("La formation n'est pas démarrée. Demandez au formateur ou au responsable de la démarrer.", {
      ...c.commun,
      code: "formation_non_demarree",
    });
  }
  const { data, error } = await c.base
    .from("activite")
    .select("id, date_heure")
    .eq("id_qrcode", c.badge.id)
    .eq("type_event", "presence_formation")
    .eq("id_seance", idSeance)
    .is("annule_le", null)
    .limit(1);
  if (error) throw erreurBase(error, "lecture des présences");
  if (data?.length) {
    return deja(`Déjà présent à ${heure(data[0].date_heure)}.`, { ...c.commun, code: "deja_present" });
  }
  const ligne = await inserer(c, "presence_formation", { id_seance: idSeance });
  return accepte("Présence enregistrée.", {
    ...c.commun,
    id_scan: ligne.id,
    formation: c.plage.formation?.titre ?? null,
  });
}

// ---------------------------------------------------------------------
// Scan hors contexte de repas
// ---------------------------------------------------------------------

async function mauvaisContexte(c, attribue, enCours) {
  const redirection = await benevolesAuContexte(c, enCours);
  // Un scan rejoué après coup ne déclenche pas d'e-mail : la situation n'est plus d'actualité.
  if (!c.rejeu) await alerterMauvaisContexte(c, attribue, enCours);
  return refuse(
    `Votre contexte (${LIBELLE_CONTEXTE[attribue]}) ne correspond pas au repas en cours (${LIBELLE_CONTEXTE[enCours]}). Rendez-vous au service technique pour un changement de contexte.`,
    {
      ...c.commun,
      code: "mauvais_contexte",
      redirection: {
        message: `Dirigez cette personne vers un bénévole au contexte « ${LIBELLE_CONTEXTE[enCours]} ».`,
        benevoles: redirection,
      },
    }
  );
}

// Les bénévoles actuellement de service avec le bon contexte de repas.
async function benevolesAuContexte({ ctx, base, maintenant }, contexte) {
  const iso = maintenant.toISOString();
  const { data, error } = await base
    .from("planning_scan")
    .select("id_user")
    .eq("type_poste", "repas")
    .eq("contexte_repas", contexte)
    .is("annule_le", null)
    .lte("debut", iso)
    .gt("fin", iso)
    .limit(50);
  if (error) throw erreurBase(error, "lecture des plannings");
  const ids = [...new Set((data ?? []).map((p) => p.id_user))].filter((id) => id !== ctx.user.id);
  if (!ids.length) return [];
  const { data: users, error: errUsers } = await base.from("user").select("id, nom, prenom").in("id", ids);
  if (errUsers) throw erreurBase(errUsers, "lecture des personnes");
  return (users ?? []).map((u) => ({ nom: u.nom, prenom: u.prenom }));
}

// E-mail au bénévole et au comité technique, au plus un toutes les 30 minutes
// par plage. Une panne d'envoi ne bloque jamais le scan.
async function alerterMauvaisContexte({ ctx, base, plage, maintenant }, attribue, enCours) {
  try {
    const depuis = new Date(maintenant.getTime() - DELAI_ALERTE_MS).toISOString();
    const { data: recentes, error } = await base
      .from("alerte_scan")
      .select("id")
      .eq("type", "mauvais_contexte")
      .eq("id_planning", plage.id)
      .gte("cree_le", depuis)
      .limit(1);
    if (error) throw error;
    if (recentes?.length) return;

    const nomBenevole = `${ctx.user.prenom ?? ""} ${ctx.user.nom ?? ""}`.trim();
    const { data: alerte, error: errAlerte } = await base
      .from("alerte_scan")
      .insert({
        type: "mauvais_contexte",
        id_user: ctx.user.id,
        id_planning: plage.id,
        detail: `Contexte attribué : ${attribue} ; repas en cours : ${enCours}.`,
      })
      .select("id")
      .single();
    if (errAlerte) throw errAlerte;

    const { data: comite, error: errComite } = await base
      .from("role_utilisateur")
      .select("id_user")
      .eq("role", "super_user")
      .eq("actif", true)
      .limit(100);
    if (errComite) throw errComite;
    const idsComite = [...new Set((comite ?? []).map((r) => r.id_user))].filter((id) => id !== ctx.user.id);
    const { data: membres } = idsComite.length
      ? await base.from("user").select("id, nom, prenom, email").in("id", idsComite)
      : { data: [] };

    const destinataires = [
      { user: ctx.user, pourLeBenevole: true },
      ...(membres ?? []).map((u) => ({ user: u, pourLeBenevole: false })),
    ].filter((d) => d.user.email);

    const envois = await Promise.allSettled(
      destinataires.map(({ user, pourLeBenevole }) => {
        const mail = emailMauvaisContexte({
          prenom: user.prenom ?? "",
          nomBenevole,
          contexteAttribue: LIBELLE_CONTEXTE[attribue],
          contexteEnCours: LIBELLE_CONTEXTE[enCours],
          pourLeBenevole,
        });
        return envoyerEmail({
          a: user.email,
          nom: `${user.prenom ?? ""} ${user.nom ?? ""}`.trim(),
          sujet: mail.sujet,
          html: mail.html,
          texte: mail.texte,
        });
      })
    );
    if (envois.some((e) => e.status === "fulfilled")) {
      await base.from("alerte_scan").update({ envoye_le: new Date().toISOString() }).eq("id", alerte.id);
    }
    envois.forEach((e) => {
      if (e.status === "rejected") console.error("E-mail de mauvais contexte non envoyé :", e.reason);
    });
  } catch (e) {
    console.error("Alerte de mauvais contexte non traitée :", e);
  }
}

// ---------------------------------------------------------------------
// Derniers scans et correction
// ---------------------------------------------------------------------

const MESSAGE_VALIDE = {
  entree: "Entrée enregistrée.",
  sortie: "Sortie enregistrée.",
  repas_matin: "Repas validé.",
  repas_midi: "Repas validé.",
  repas_soir: "Repas validé.",
  presence_formation: "Présence enregistrée.",
};
const RESULTATS = ["valide", "deja_scanne", "refuse"];

// L'historique de la personne connectée, scans acceptés et tentatives sans effet,
// du plus récent au plus ancien.
//   resultat : valide | deja_scanne | refuse (tous par défaut) ;
//   du / au  : dates ISO (date_heure comprise entre les deux) ;
//   limite   : 20 par défaut, 200 au plus.
// Chaque ligne : { cle, id, origine, resultat, message, code, type_event, poste,
// date_heure, annule, personne }. id n'est unique que dans son origine (scan ou
// tentative) : cle l'est partout. Seuls les scans validés (origine "scan")
// peuvent être annulés.
export async function mesScans(ctx, { limite = 20, du, au, resultat } = {}) {
  if (resultat !== undefined && !RESULTATS.includes(resultat)) {
    throw new HttpError(400, "Le champ « resultat » est invalide.", "champ_invalide");
  }
  const debut = du ? valideDateHeure(du, "du").toISOString() : null;
  const fin = au ? valideDateHeure(au, "au").toISOString() : null;
  const base = db();

  let valides = [];
  if (!resultat || resultat === "valide") {
    let r = base
      .from("activite")
      .select("id, id_qrcode, type_event, date_heure, poste, annule_le")
      .eq("id_scanneur", ctx.user.id)
      .order("date_heure", { ascending: false })
      .limit(limite);
    if (debut) r = r.gte("date_heure", debut);
    if (fin) r = r.lte("date_heure", fin);
    const { data, error } = await r;
    if (error) throw erreurBase(error, "lecture des scans");
    valides = data ?? [];
  }

  let tentatives = [];
  if (!resultat || resultat !== "valide") {
    let r = base
      .from("scan_tentative")
      .select("id, id_qrcode, poste, resultat, code, message, date_heure")
      .eq("id_scanneur", ctx.user.id)
      .order("date_heure", { ascending: false })
      .limit(limite);
    if (resultat) r = r.eq("resultat", resultat);
    if (debut) r = r.gte("date_heure", debut);
    if (fin) r = r.lte("date_heure", fin);
    const { data, error } = await r;
    if (error) throw erreurBase(error, "lecture des tentatives");
    tentatives = data ?? [];
  }

  const personnes = new Map();
  const idsBadges = [...new Set([...valides, ...tentatives].map((l) => l.id_qrcode).filter(Boolean))];
  if (idsBadges.length) {
    const { data: badges, error: errBadges } = await base
      .from("qrcode")
      .select("id, id_user")
      .in("id", idsBadges);
    if (errBadges) throw erreurBase(errBadges, "lecture des badges");
    const idsUsers = [...new Set((badges ?? []).map((b) => b.id_user).filter(Boolean))];
    const users = new Map();
    if (idsUsers.length) {
      const { data: liste, error: errUsers } = await base.from("user").select("id, nom, prenom").in("id", idsUsers);
      if (errUsers) throw erreurBase(errUsers, "lecture des personnes");
      for (const u of liste ?? []) users.set(u.id, u);
    }
    for (const b of badges ?? []) personnes.set(b.id, users.get(b.id_user) ?? null);
  }
  const personneDe = (idBadge) => {
    const u = idBadge ? personnes.get(idBadge) : null;
    return u ? { nom: u.nom, prenom: u.prenom } : null;
  };

  const lignes = [
    ...valides.map((l) => ({
      cle: `scan-${l.id}`,
      id: l.id,
      origine: "scan",
      resultat: "valide",
      message: MESSAGE_VALIDE[l.type_event] ?? "Scan enregistré.",
      code: null,
      type_event: l.type_event,
      poste: l.poste,
      date_heure: l.date_heure,
      annule: l.annule_le != null,
      personne: personneDe(l.id_qrcode),
    })),
    ...tentatives.map((l) => ({
      cle: `tentative-${l.id}`,
      id: l.id,
      origine: "tentative",
      resultat: l.resultat,
      message: l.message,
      code: l.code,
      type_event: null,
      poste: l.poste,
      date_heure: l.date_heure,
      annule: false,
      personne: personneDe(l.id_qrcode),
    })),
  ]
    .sort((x, y) => Date.parse(y.date_heure) - Date.parse(x.date_heure))
    .slice(0, limite);

  return { status: "ok", scans: lignes };
}

// Annule un scan erroné, avec un motif. Rien n'est supprimé. Comité technique.
export async function annulerScan(ctx, idScan, corps = {}) {
  exiger(peutGererPostes(ctx), "Seul le comité technique corrige les scans.");
  const motif = valideTexte(corps.motif, "motif", { max: 500 });
  const base = db();
  const { data, error } = await base.from("activite").select("id, annule_le").eq("id", idScan).limit(1);
  if (error) throw erreurBase(error, "lecture du scan");
  if (!data?.length) throw new HttpError(404, "Scan introuvable.", "scan_introuvable");
  if (data[0].annule_le) throw new HttpError(409, "Ce scan est déjà annulé.", "statut_invalide");

  const { error: errMaj } = await base
    .from("activite")
    .update({ annule_le: new Date().toISOString(), annule_par: ctx.user.id, motif_annulation: motif })
    .eq("id", valideEntier(idScan, "id"));
  if (errMaj) throw erreurBase(errMaj, "annulation du scan");
  return { status: "ok", message: "Scan annulé.", id_scan: idScan };
}
