import { originesAutorisees } from "../../../../lib/http.js";
import { getSupabaseAdmin } from "../../../../lib/supabaseServer.js";
import { valideNouveauMotDePasse } from "../../../../lib/motDePasse.js";

const FRONT_ORIGINS = originesAutorisees(); // variable FRONT_ORIGINS

function corsHeaders(origin) {
  const headers = { "Content-Type": "application/json" };
  if (FRONT_ORIGINS.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    headers["Access-Control-Allow-Credentials"] = "true";
  }
  return headers;
}

export async function POST(req) {
  const origin = req.headers.get("origin") || "";

  try {
    const { access_token, new_password } = await req.json();

    // Le jeton du lien reçu par e-mail désigne le compte ; le mot de passe est
    // changé par l'API d'administration, sans session partagée entre requêtes.
    const db = getSupabaseAdmin();
    const { data, error: erreurJeton } = await db.auth.getUser(access_token ?? "");
    if (erreurJeton || !data?.user) {
      return new Response(
        JSON.stringify({ status: "error", message: "Ce lien n'est plus valable. Demandez-en un nouveau." }),
        { status: 400, headers: corsHeaders(origin) }
      );
    }
    try {
      valideNouveauMotDePasse(new_password);
    } catch (e) {
      return new Response(
        JSON.stringify({ status: "error", code: e.code, message: e.message }),
        { status: 400, headers: corsHeaders(origin) }
      );
    }

    // Choisir son mot de passe par le lien lève aussi l'obligation du provisoire.
    const { error } = await db.auth.admin.updateUserById(data.user.id, {
      password: new_password,
      app_metadata: { mdp_provisoire: false },
    });

    if (error) {
      return new Response(
        JSON.stringify({ status: "error", message: error.message }),
        { status: 400, headers: corsHeaders(origin) }
      );
    }

    return new Response(
      JSON.stringify({ status: "ok", message: "Mot de passe mis à jour" }),
      { status: 200, headers: corsHeaders(origin) }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ status: "error", message: err.message }),
      { status: 500, headers: corsHeaders(origin) }
    );
  }
}

export async function OPTIONS(req) {
  const origin = req.headers.get("origin") || "";
  return new Response(null, { status: 204, headers: corsHeaders(origin) });
}
