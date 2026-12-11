import { route, preflight } from "@/lib/http";
import { HttpError } from "@/lib/errors";
import { limiter } from "@/lib/rateLimit";
import { contexteUtilisateur } from "@/lib/auth";
import { valideEntier } from "@/lib/validation";
import { ETATS } from "@/lib/suivi";
import { contenuExport, CONTENUS } from "@/lib/exports/donnees";
import { creerPdfTableau } from "@/lib/exports/pdf";
import { creerDocx } from "@/lib/exports/docx";
import { creerXlsx } from "@/lib/exports/xlsx";

const FORMATS = {
  pdf: { creer: creerPdfTableau, type: "application/pdf" },
  docx: { creer: creerDocx, type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  xlsx: { creer: creerXlsx, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
};

// GET /api/exports?contenu=equipes|participants|personnel&format=pdf|docx|xlsx
//   equipes, participants : categorie, etats (liste séparée par des virgules)
//   participants : par_equipe (1 par défaut), sans_equipe=1
//   personnel : famille
export const GET = route(async ({ req }) => {
  const ctx = await contexteUtilisateur(req);
  limiter(`export:${ctx.user.id}`, 20, 60_000);

  const sp = new URL(req.url).searchParams;
  const contenu = sp.get("contenu");
  const format = sp.get("format");
  if (!CONTENUS.includes(contenu) || !Object.hasOwn(FORMATS, format)) {
    throw new HttpError(400, "Export inconnu.", "champ_invalide");
  }
  const document = await contenuExport(ctx, contenu, {
    categorie: sp.get("categorie") ? valideEntier(sp.get("categorie"), "categorie") : undefined,
    etats: (sp.get("etats") || "").split(",").filter((e) => ETATS.includes(e)),
    parEquipe: sp.get("par_equipe") !== "0",
    sansEquipe: sp.get("sans_equipe") === "1",
    famille: sp.get("famille") || "tous",
  });
  if (!document.groupes.some((g) => g.lignes.length)) {
    throw new HttpError(404, "Rien à exporter avec ces filtres.", "export_vide");
  }

  const jour = new Date().toISOString().slice(0, 10);
  return {
    fichier: {
      contenu: await FORMATS[format].creer(document),
      type: FORMATS[format].type,
      nom: `genie-upb-${contenu}-${jour}.${format}`,
    },
  };
}, { service: "api" });

export const OPTIONS = preflight;
