import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { peutModifierCategorie } from "./permissions.js";
import { oublierConditions } from "./suivi.js";
import { valideTexte } from "./validation.js";

// Décisions sur les équipes : valider, refuser, mettre en liste d'attente.
// Cette API contrôle les droits, puis le service Python applique la décision
// (états autorisés, badges, e-mails) avec la clé ADMIN_API_KEY, qui ne quitte
// jamais le serveur.

export const ACTIONS = ["valider", "refuser", "attente"];

async function categorieDe(idEquipe) {
  const db = getSupabaseAdmin();
  const { data: equipe, error } = await db.from("equipe").select("id, id_concours").eq("id", idEquipe).maybeSingle();
  if (error) throw erreurBase(error, "lecture de l'équipe");
  if (!equipe) throw new HttpError(404, "Équipe introuvable.", "introuvable");
  const { data: concours, error: e2 } = await db
    .from("concours")
    .select("id_categorie")
    .eq("id", equipe.id_concours)
    .maybeSingle();
  if (e2) throw erreurBase(e2, "lecture du concours");
  return concours?.id_categorie ?? null;
}

export async function deciderEquipe(ctx, idEquipe, action, corps = {}) {
  if (!ACTIONS.includes(action)) throw new HttpError(404, "Action inconnue.", "introuvable");
  const idCategorie = await categorieDe(idEquipe);
  if (!peutModifierCategorie(ctx, idCategorie)) {
    throw new HttpError(403, "Vous n'avez pas le droit de décider pour cette équipe.", "acces_refuse");
  }
  const envoi = action === "refuser" ? { motif: valideTexte(corps?.motif, "motif", { min: 3, max: 500 }) } : undefined;

  const base = process.env.EQUIPES_API_URL?.trim().replace(/\/$/, "");
  const cle = process.env.ADMIN_API_KEY?.trim();
  if (!base || !cle) {
    console.error("Décision d'équipe impossible : EQUIPES_API_URL ou ADMIN_API_KEY manquante.");
    throw new HttpError(503, "Les décisions sur les équipes ne sont pas encore configurées.", "service_non_configure");
  }

  let res;
  try {
    res = await fetch(`${base}/api/admin/equipes/${idEquipe}/${action}`, {
      method: "POST",
      headers: {
        "X-Admin-Key": cle,
        "X-Acteur": String(ctx.user.id), // qui décide : enregistré comme « validée par »
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: envoi ? JSON.stringify(envoi) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(55_000),
    });
  } catch (e) {
    console.error("Décision d'équipe : service des inscriptions injoignable :", e.message);
    oublierConditions();
    throw new HttpError(
      503,
      "Le service des inscriptions ne répond pas. Actualisez la page pour voir si la décision a été prise.",
      "service_indisponible"
    );
  }

  const reponse = await res.json().catch(() => ({}));
  if (!res.ok) {
    // 404 et 409 sont des refus métier du service : son message est destiné à la personne.
    if ((res.status === 404 || res.status === 409) && typeof reponse.detail === "string") {
      throw new HttpError(res.status, reponse.detail, "decision_refusee");
    }
    console.error(`Décision d'équipe : réponse ${res.status}`, reponse.detail ?? "");
    throw new HttpError(502, "Le service des inscriptions a refusé la demande.", "service_indisponible");
  }

  oublierConditions();
  console.info(`Équipe ${idEquipe} : ${action} par l'utilisateur ${ctx.user.id}`);
  return { status: "ok", etat: reponse.etat, badges: reponse.badges, emails_envoyes: reponse.emails_envoyes };
}
