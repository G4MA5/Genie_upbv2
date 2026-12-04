import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { droits } from "@/lib/permissions";

// Qui suis-je et que puis-je faire ? Sert au front pour afficher ou cacher
// les écrans d'administration. Chaque route contrôle de toute façon les droits.
// Réponse : { status, personne: { id, nom, prenom, email }, droits: { ... } }
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`droits:${ctx.user.id}`, 120, 60_000);
  const { id, nom, prenom, email } = ctx.user;
  return { corps: { status: "ok", personne: { id, nom, prenom, email }, droits: droits(ctx) } };
}, { service: "api" });

export const OPTIONS = preflight;
