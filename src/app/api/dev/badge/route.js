import { randomUUID } from "node:crypto";
import { genererBadgePng } from "@/lib/badges";
import { serviceAutorise } from "@/lib/http";

// Aperçu du badge pendant le développement (aucune base de données utilisée).
//   GET /api/dev/badge?nom=KOPHY&prenom=Yaho%20Djack
//   GET /api/dev/badge?type=organisateur&nom=KOPHY&prenom=Yaho%20Djack
// type : invite, jure, encadreur, formateur, organisateur, partenaire, benevole
// Désactivé en production.
export async function GET(request) {
  if (process.env.NODE_ENV === "production" || !serviceAutorise("badges")) {
    return new Response("Introuvable", { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const nom = (searchParams.get("nom") || "KOPHY").slice(0, 60);
  const prenom = (searchParams.get("prenom") || "Yaho Djack").slice(0, 80);
  const jeton = searchParams.get("jeton") || randomUUID();
  const type = searchParams.get("type") || "invite";

  try {
    const png = await genererBadgePng({ jeton, nom, prenom, type });
    return new Response(png, {
      headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
    });
  } catch (e) {
    console.error("Aperçu du badge impossible :", e);
    return new Response("Erreur de génération du badge", { status: 500 });
  }
}
