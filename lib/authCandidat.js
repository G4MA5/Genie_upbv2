import crypto from "node:crypto";
import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { contexteUtilisateur } from "./auth.js";

// Identification pour la candidature de bénévole.
//
// Un étudiant qui s'est inscrit avec son matricule sur le service des
// inscriptions (FastAPI) reçoit un jeton JWT signé HS256 avec JWT_SECRET :
//   { sub: "<id de la ligne user>", typ: "candidat", iat, exp }
// Ce n'est pas un jeton de session Supabase, et la ligne user de l'étudiant n'a
// pas de user_id (pas de compte Supabase). Les deux services partagent donc
// JWT_SECRET, côté serveur uniquement : il ne doit jamais être dans le front.
//
// Ce jeton n'est accepté QUE par les routes de candidature (code, demande,
// ma demande). Il ne donne aucun rôle : ctx.roles est vide. Tout autre jeton est
// traité comme avant (session Supabase), pour que les comptes du personnel
// puissent continuer à appeler ces routes.

function decoder(partie) {
  return JSON.parse(Buffer.from(partie, "base64url").toString("utf8"));
}

// Renvoie l'identifiant de la ligne user si le jeton est un jeton candidat
// valide (signature, algorithme, type, expiration). Sinon null.
function idCandidat(jeton) {
  const secret = process.env.JWT_SECRET;
  if (!secret) return null;
  const parties = jeton.split(".");
  if (parties.length !== 3) return null;
  try {
    const entete = decoder(parties[0]);
    if (entete.alg !== "HS256") return null;

    const attendue = crypto.createHmac("sha256", secret).update(`${parties[0]}.${parties[1]}`).digest();
    const recue = Buffer.from(parties[2], "base64url");
    if (recue.length !== attendue.length || !crypto.timingSafeEqual(recue, attendue)) return null;

    const corps = decoder(parties[1]);
    if (corps.typ !== "candidat") return null;
    if (typeof corps.exp !== "number" || corps.exp * 1000 <= Date.now()) return null;
    const id = Number(corps.sub);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

export async function contexteCandidature(req) {
  const entete = req.headers.get("authorization") ?? "";
  const jeton = entete.startsWith("Bearer ") ? entete.slice(7).trim() : "";
  if (!jeton) {
    throw new HttpError(401, "Vous devez être connecté.", "non_connecte");
  }

  const id = idCandidat(jeton);
  if (id === null) return contexteUtilisateur(req);

  const { data, error } = await getSupabaseAdmin().from("user").select("*").eq("id", id).limit(1);
  if (error) throw erreurBase(error, "lecture du profil");
  const user = data?.[0];
  if (!user) throw new HttpError(401, "Votre session a expiré. Reconnectez-vous.", "non_connecte");
  return { user, roles: [] };
}
