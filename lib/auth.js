import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { doitChangerMotDePasse } from "./motDePasse.js";
import { lireSession } from "./sessionBenevole.js";

// Le serveur de base de données est loin (plusieurs centaines de ms par
// requête). Chaque appel de l'API refaisait trois allers-retours avant même de
// traiter la demande (vérification du jeton, fiche, rôles). Deux petits caches
// en mémoire les évitent :
//   - la vérification d'un jeton Supabase : 60 s (jamais au-delà de son expiration) ;
//   - la fiche et les rôles d'une personne : 8 s, pour qu'un changement de rôle
//     se voie vite.
// Les demandes simultanées d'une même personne partagent une seule lecture.
const TTL_JETON_MS = 60_000;
const TTL_CONTEXTE_MS = 8_000;
const MAX_ENTREES = 2000;
const jetons = new Map(); // jeton -> { jusqua, promesse }
const contextes = new Map(); // clé -> { jusqua, promesse }

function expirationJeton(jeton) {
  try {
    const corps = JSON.parse(Buffer.from(jeton.split(".")[1], "base64url").toString("utf8"));
    return typeof corps.exp === "number" ? corps.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

// Renvoie la valeur en cache, sinon la calcule. Une erreur n'est jamais gardée.
function avecCache(table, cle, dureeMs, calculer, limiteMs = Infinity) {
  const maintenant = Date.now();
  const e = table.get(cle);
  if (e && e.jusqua > maintenant) return e.promesse;

  const promesse = calculer();
  const entree = { jusqua: Math.min(maintenant + dureeMs, limiteMs), promesse };
  table.set(cle, entree);
  promesse.catch(() => {
    if (table.get(cle) === entree) table.delete(cle);
  });
  if (table.size > MAX_ENTREES) {
    for (const [k, v] of table) {
      if (v.jusqua <= maintenant || table.size > MAX_ENTREES * 0.75) table.delete(k);
      if (table.size <= MAX_ENTREES * 0.75) break;
    }
  }
  return promesse;
}

// À appeler quand les rôles ou la fiche d'une personne viennent de changer
// sur cette instance du serveur.
export function oublierContextes() {
  contextes.clear();
}

// Identifie la personne qui appelle l'API et charge ses rôles.
//
// Le front envoie l'en-tête "Authorization: Bearer <jeton de connexion
// Supabase>". On en tire le compte, la fiche de la table "user" et les rôles
// actifs de la table role_utilisateur.
//
// Renvoie { user, roles } où roles est une liste de
//   { role, id_categorie, commission, peut_modifier }
export async function contexteUtilisateur(req) {
  const entete = req.headers.get("authorization") ?? "";
  const jeton = entete.startsWith("Bearer ") ? entete.slice(7).trim() : "";
  if (!jeton) {
    throw new HttpError(401, "Vous devez être connecté.", "non_connecte");
  }

  const db = getSupabaseAdmin();

  // Bénévole connecté par code e-mail (sans compte Supabase).
  const idSession = lireSession(jeton);
  if (idSession !== null) {
    return avecCache(contextes, `s:${idSession}`, TTL_CONTEXTE_MS, async () => {
      const { data, error } = await db.from("user").select("*").eq("id", idSession).limit(1);
      if (error) throw erreurBase(error, "lecture du profil");
      if (!data?.[0]) throw new HttpError(401, "Votre session a expiré. Reconnectez-vous.", "non_connecte");
      // Cette session ne remplace pas la connexion par mot de passe : un compte qui
      // en a un (personnel, responsables) doit se connecter avec, pas avec un code.
      if (data[0].user_id) {
        throw new HttpError(401, "Connectez-vous avec votre mot de passe.", "non_connecte");
      }
      return chargerContexte(db, data[0]);
    });
  }

  const auth = await avecCache(
    jetons,
    jeton,
    TTL_JETON_MS,
    async () => {
      const { data, error } = await db.auth.getUser(jeton);
      // Supabase injoignable (réseau coupé, délai dépassé) : ce n'est pas la faute du
      // jeton. Répondre 401 déconnecterait la personne pour une simple coupure.
      if (error && (error.name === "AuthRetryableFetchError" || !error.status || error.status >= 500)) {
        console.error("Vérification du jeton impossible :", error.message);
        throw new HttpError(503, "Service momentanément indisponible. Réessayez dans un instant.", "service_indisponible");
      }
      if (error || !data?.user) {
        throw new HttpError(401, "Votre session a expiré. Reconnectez-vous.", "non_connecte");
      }
      return data;
    },
    expirationJeton(jeton) || Date.now()
  );
  if (doitChangerMotDePasse(auth.user)) {
    throw new HttpError(403, "Changez votre mot de passe provisoire pour continuer.", "mdp_a_changer");
  }

  return avecCache(contextes, `a:${auth.user.id}`, TTL_CONTEXTE_MS, async () => {
    const { data: lignes, error: errUser } = await db
      .from("user")
      .select("*")
      .eq("user_id", auth.user.id)
      .limit(1);
    if (errUser) throw erreurBase(errUser, "lecture du profil");
    const user = lignes?.[0];
    if (!user) throw new HttpError(404, "Profil introuvable.", "profil_introuvable");
    return chargerContexte(db, user);
  });
}

async function chargerContexte(db, user) {
  const { data: roles, error: errRoles } = await db
    .from("role_utilisateur")
    .select("*")
    .eq("id_user", user.id)
    .eq("actif", true);
  if (errRoles) throw erreurBase(errRoles, "lecture des rôles");

  return {
    user,
    roles: (roles ?? []).map((r) => ({
      role: r.role,
      id_categorie: r.id_categorie ?? null,
      commission: r.commission ?? null,
      peut_modifier: r.peut_modifier === true,
    })),
  };
}
