import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { creerFormation, listerFormations } from "@/lib/formations";

// L'envoi des e-mails aux participants peut durer : durée maximale de la route.
export const maxDuration = 60;

// GET : les formations. Comité technique et PCO : toutes ; responsable de
//   catégorie : celles de ses catégories. ?id_categorie=2, &du=2027-01-27, &au=2027-01-30,
//   &page=1, &limite=50
// POST : crée une formation et prévient par e-mail les participants de la catégorie.
//   Corps : { "id_categorie": 2 (facultatif pour un responsable d'une seule catégorie),
//             "titre": "Introduction à React", "date_seance": "2027-01-27",
//             "heure_debut": "09:00", "heure_fin": "11:00", "lieu": "Salle 3",
//             "lien_visio": "https://...", "id_formateur": 7, "notifier": true }
//   Réservé aux responsables de catégorie (avec le droit de modifier), aux PCO et au comité technique.
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  const sp = new URL(req.url).searchParams;
  const corps = await listerFormations(ctx, {
    idCategorie: sp.get("id_categorie") || undefined,
    du: sp.get("du") || undefined,
    au: sp.get("au") || undefined,
    page: sp.get("page") ? valideEntier(sp.get("page"), "page") : 1,
    limite: sp.get("limite") ? Math.min(valideEntier(sp.get("limite"), "limite"), 200) : 50,
  });
  return { corps };
}, { service: "api" });

export const POST = route(async ({ req, lireJson }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`formation:${ctx.user.id}`, 60, 10 * 60_000);
  return { corps: await creerFormation(ctx, await lireJson()), status: 201 };
}, { service: "api" });

export const OPTIONS = preflight;
