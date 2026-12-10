import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { valideDateHeure } from "./validation.js";
import { monPoste } from "./scanPostes.js";
import { enregistrerScan, jetonValide } from "./scans.js";

// Scan sans connexion. L'application de scan (installée sur le téléphone) garde
// en mémoire un instantané : son poste, ses prochaines plages, les horaires des
// repas et les badges désactivés. Sans réseau, elle enregistre les scans
// localement ; à la reconnexion, elle les envoie ici. Le serveur les rejoue dans
// l'ordre, à l'heure réelle du scan, avec les mêmes règles qu'en ligne : il a le
// dernier mot, et chaque scan reçoit son verdict. Un scan envoyé deux fois (même
// id_client) n'est enregistré qu'une fois.
//
// Limite : le matériel demande une connexion (chef d'équipe, équipe, stock).
// Voir docs/api-scan.md.

const db = () => getSupabaseAdmin();

const MAX_SCANS = 100;
const AVANCE_TOLEREE_MS = 2 * 60_000;
const ANCIENNETE_MAX_MS = 72 * 3600_000;

// ---------------------------------------------------------------------
// Instantané à garder sur l'appareil
// ---------------------------------------------------------------------

export async function instantaneHorsLigne(ctx) {
  const maintenant = new Date();
  const base = db();
  const mon = await monPoste(ctx, maintenant);
  // Pas de poste de scan possible : aucun instantané (la liste des badges
  // désactivés n'a rien à faire sur le téléphone de quelqu'un qui ne scanne pas).
  if (mon.code === "pas_scanner") {
    return {
      status: "ok",
      maintenant_serveur: maintenant.toISOString(),
      poste: null,
      prochaines: [],
      code: mon.code,
      message: mon.message ?? null,
      horaires_repas: [],
      jetons_desactives: [],
    };
  }

  const { data: horaires, error: errHoraires } = await base
    .from("horaire_repas")
    .select("contexte, heure_debut, heure_fin")
    .limit(10);
  if (errHoraires) throw erreurBase(errHoraires, "lecture des horaires de repas");

  // Seuls les jetons des badges désactivés sont donnés : ils ne servent plus à rien.
  const { data: inactifs, error: errInactifs } = await base
    .from("qrcode")
    .select("jeton")
    .eq("actif", false)
    .limit(20000);
  if (errInactifs) throw erreurBase(errInactifs, "lecture des badges désactivés");

  return {
    status: "ok",
    maintenant_serveur: maintenant.toISOString(),
    poste: mon.poste,
    prochaines: mon.prochaines,
    code: mon.code ?? null,
    message: mon.message ?? null,
    horaires_repas: horaires ?? [],
    jetons_desactives: (inactifs ?? []).map((q) => q.jeton),
  };
}

// ---------------------------------------------------------------------
// Synchronisation
// ---------------------------------------------------------------------

function refus(idClient, message, code) {
  return {
    id_client: idClient,
    statut: "refuse",
    resultat: { status: "ok", resultat: "refuse", couleur: "rouge", enregistre: false, message, code },
  };
}

// Corps : { scans: [{ id_client, jeton, scanne_le }, ...] } (100 au plus)
//   id_client : identifiant uuid créé sur l'appareil, unique par scan ;
//   jeton     : contenu du QR ;
//   scanne_le : heure du scan (ISO 8601), corrigée du décalage de l'horloge de
//               l'appareil grâce à maintenant_serveur de l'instantané.
// Réponse : { resultats: [{ id_client, statut, resultat }] }, dans l'ordre d'envoi.
//   statut : "enregistre" (vert), "refuse" (orange ou rouge, non enregistré, à
//            afficher puis oublier), "deja_recu" (déjà synchronisé, à oublier),
//            "erreur" (problème temporaire du serveur : à renvoyer plus tard).
export async function synchroniserScans(ctx, corps = {}) {
  if (!Array.isArray(corps.scans) || corps.scans.length < 1 || corps.scans.length > MAX_SCANS) {
    throw new HttpError(400, `Envoyez entre 1 et ${MAX_SCANS} scans.`, "champ_invalide");
  }

  const entrees = corps.scans.map((s, rang) => ({
    rang,
    idClient: jetonValide(s?.id_client),
    jeton: s?.jeton,
    brut: s?.scanne_le,
  }));

  const maintenant = new Date();
  const lus = entrees.map((e) => {
    if (!e.idClient) return { ...e, erreur: refus(null, "Identifiant du scan invalide.", "id_client_invalide") };
    try {
      const quand = valideDateHeure(e.brut, "scanne_le");
      if (quand.getTime() > maintenant.getTime() + AVANCE_TOLEREE_MS) {
        return { ...e, erreur: refus(e.idClient, "L'heure de l'appareil est en avance. Corrigez-la.", "heure_future") };
      }
      if (maintenant.getTime() - quand.getTime() > ANCIENNETE_MAX_MS) {
        return { ...e, erreur: refus(e.idClient, "Scan trop ancien (plus de 72 heures).", "scan_trop_ancien") };
      }
      return { ...e, quand };
    } catch {
      return { ...e, erreur: refus(e.idClient, "Heure du scan invalide.", "heure_invalide") };
    }
  });

  const aTraiter = lus.filter((e) => !e.erreur);
  const connus = new Set();
  if (aTraiter.length) {
    const { data, error } = await db()
      .from("activite")
      .select("id_client")
      .in("id_client", aTraiter.map((e) => e.idClient));
    if (error) throw erreurBase(error, "lecture des scans déjà reçus");
    for (const l of data ?? []) connus.add(l.id_client);
  }

  const resultats = new Array(lus.length);
  for (const e of lus) if (e.erreur) resultats[e.rang] = e.erreur;

  // Dans l'ordre des heures de scan : « entrée puis sortie » se rejoue comme sur le terrain.
  const ordonnes = aTraiter.slice().sort((a, b) => a.quand - b.quand || a.rang - b.rang);
  for (const e of ordonnes) {
    if (connus.has(e.idClient)) {
      resultats[e.rang] = { id_client: e.idClient, statut: "deja_recu" };
      continue;
    }
    try {
      const r = await enregistrerScan(ctx, { jeton: e.jeton }, { quand: e.quand, idClient: e.idClient, rejeu: true });
      resultats[e.rang] = { id_client: e.idClient, statut: r.enregistre ? "enregistre" : "refuse", resultat: r };
    } catch (erreur) {
      if (erreur instanceof HttpError) {
        resultats[e.rang] = refus(e.idClient, erreur.message, erreur.code);
      } else {
        console.error("Synchronisation d'un scan en échec :", erreur);
        resultats[e.rang] = {
          id_client: e.idClient,
          statut: "erreur",
          resultat: { status: "error", message: "Problème temporaire. Le scan sera renvoyé." },
        };
      }
    }
  }

  return { status: "ok", maintenant_serveur: new Date().toISOString(), resultats };
}
