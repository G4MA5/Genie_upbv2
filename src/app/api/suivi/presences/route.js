import { route, preflight } from "@/lib/http";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { presencesParJours, presencesEnCsv } from "@/lib/presences";

// Qui était présent chaque jour du concours ? Réservé au comité technique.
//   GET /api/suivi/presences?type=invite&filiere=MIAGE&niveau=L2
//   GET /api/suivi/presences?type=invite&filiere=MIAGE&niveau=L2&jours=2027-01-27,2027-01-28&format=csv
// Paramètres (tous facultatifs) :
//   type     participant, invite (par défaut), jure, encadreur, formateur, organisateur, partenaire
//   filiere  par exemple MIAGE (majuscules ou minuscules sans importance)
//   niveau   par exemple L2
//   jours    jours de concours AAAA-MM-JJ séparés par des virgules (par défaut : INVITES_JOURS)
//   format   json (par défaut) ou csv (fichier à télécharger)
// Présent un jour = au moins une entrée valide ce jour-là (le jour repart à zéro à 5 h).
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`suivi-presences:${ctx.user.id}`, 20, 60_000);

  const sp = new URL(req.url).searchParams;
  const resultat = await presencesParJours(ctx, {
    type: sp.get("type") || undefined,
    filiere: sp.get("filiere") || undefined,
    niveau: sp.get("niveau") || undefined,
    jours: sp.get("jours") || undefined,
  });

  if (sp.get("format") === "csv") {
    const nom = ["presences", resultat.type, resultat.filiere, resultat.niveau]
      .filter(Boolean)
      .join("-")
      .replace(/[^A-Za-z0-9_-]+/g, "_");
    return { fichier: { contenu: presencesEnCsv(resultat), type: "text/csv; charset=utf-8", nom: `${nom}.csv` } };
  }
  return { corps: resultat };
}, { service: "api" });

export const OPTIONS = preflight;
