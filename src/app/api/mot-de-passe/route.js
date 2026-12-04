import { route, preflight } from "../../../../lib/http.js";
import { HttpError, erreurBase } from "../../../../lib/errors.js";
import { getSupabaseAdmin } from "../../../../lib/supabaseServer.js";
import { doitChangerMotDePasse, valideNouveauMotDePasse } from "../../../../lib/motDePasse.js";

// POST /api/mot-de-passe  { new_password }
// Remplace le mot de passe provisoire à la première connexion. C'est la seule
// action permise tant qu'il n'est pas changé. Les autres comptes passent par
// « Mot de passe oublié ».
export const POST = route(
  async ({ req, lireJson }) => {
    const entete = req.headers.get("authorization") ?? "";
    const jeton = entete.startsWith("Bearer ") ? entete.slice(7).trim() : "";
    if (!jeton) throw new HttpError(401, "Vous devez être connecté.", "non_connecte");

    const db = getSupabaseAdmin();
    const { data, error } = await db.auth.getUser(jeton);
    if (error || !data?.user) {
      throw new HttpError(401, "Votre session a expiré. Reconnectez-vous.", "non_connecte");
    }
    if (!doitChangerMotDePasse(data.user)) {
      throw new HttpError(
        409,
        "Ce compte n'a pas de mot de passe provisoire. Utilisez « Mot de passe oublié ».",
        "pas_de_mdp_provisoire"
      );
    }

    const { new_password } = await lireJson();
    const motDePasse = valideNouveauMotDePasse(new_password);
    const { error: errMaj } = await db.auth.admin.updateUserById(data.user.id, {
      password: motDePasse,
      app_metadata: { mdp_provisoire: false },
    });
    if (errMaj) throw erreurBase(errMaj, "changement du mot de passe");

    return { corps: { status: "ok", message: "Mot de passe mis à jour. Reconnectez-vous." } };
  },
  { service: "api" }
);

export const OPTIONS = preflight;
