import { originesAutorisees } from "../../../../lib/http.js";
import { supabaseAdmin } from "../../../../lib/supabaseClient.js";
import { HttpError } from "../../../../lib/errors.js";
import { limiter } from "../../../../lib/rateLimit.js";
import { adresseIp } from "../../../../lib/http.js";

const FRONT_ORIGINS = originesAutorisees(); // variable FRONT_ORIGINS

function corsHeaders(origin) {
  const headers = {
    "Content-Type": "application/json",
  };
  if (FRONT_ORIGINS.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    headers["Access-Control-Allow-Credentials"] = "true";
  }
  return headers;
}

export async function POST(req) {
  const origin = req.headers.get("origin") || "";

  try {
    const { email } = await req.json();

    if (!email || typeof email !== "string" || email.length > 200) {
      return new Response(
        JSON.stringify({ status: "error", message: "Email requis" }),
        { status: 400, headers: corsHeaders(origin) }
      );
    }

    // Limites : par adresse IP et par adresse e-mail (évite d'inonder une boîte
    // mail ou d'épuiser l'envoi d'e-mails).
    limiter(`forgot-ip:${adresseIp(req)}`, 10, 10 * 60_000);
    limiter(`forgot-email:${email.trim().toLowerCase()}`, 3, 10 * 60_000);

    // La réponse est la même que l'adresse ait un compte ou non : on ne révèle
    // pas qui est inscrit. L'erreur éventuelle reste dans les journaux.
    const { error } = await supabaseAdmin.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: process.env.FRONT_RESET_URL || undefined,
    });
    if (error) console.error("Mot de passe oublié :", error.message);

    return new Response(
      JSON.stringify({ status: "Okay", message: "Email envoyé" }),
      { status: 200, headers: corsHeaders(origin) }
    );
  } catch (err) {
    if (err instanceof HttpError) {
      return new Response(
        JSON.stringify({ status: "error", code: err.code, message: err.message }),
        { status: err.status, headers: corsHeaders(origin) }
      );
    }
    console.error("Mot de passe oublié :", err);
    return new Response(
      JSON.stringify({ status: "error", message: "Une erreur est survenue. Veuillez réessayer." }),
      { status: 500, headers: corsHeaders(origin) }
    );
  }
}

export async function OPTIONS(req) {
  const origin = req.headers.get("origin") || "";
  return new Response(null, {
    status: 204,
    headers: corsHeaders(origin),
  });
}
