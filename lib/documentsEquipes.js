import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { categoriesSuivies } from "./permissions.js";

// Documents de projet déposés par les équipes (catégorie Innovation), en lecture seule.
// Mêmes droits que le suivi des équipes : le responsable ne voit que ses catégories.

const SEAU = "ressources";
const DUREE_LIEN = 300; // secondes

async function verifierAcces(ctx, idEquipe) {
  const db = getSupabaseAdmin();
  const { data: equipe, error } = await db.from("equipe").select("id, id_concours").eq("id", idEquipe).maybeSingle();
  if (error) throw erreurBase(error, "lecture de l'équipe");
  if (!equipe) throw new HttpError(404, "Équipe introuvable.", "introuvable");
  const { data: concours, error: e2 } = await db.from("concours").select("id_categorie").eq("id", equipe.id_concours).maybeSingle();
  if (e2) throw erreurBase(e2, "lecture du concours");
  const autorisees = categoriesSuivies(ctx); // null = toutes
  if (autorisees && !autorisees.includes(concours?.id_categorie)) {
    throw new HttpError(403, "Vous n'avez pas accès aux documents de cette équipe.", "acces_refuse");
  }
}

export async function listerDocuments(ctx, idEquipe) {
  await verifierAcces(ctx, idEquipe);
  const { data, error } = await getSupabaseAdmin()
    .from("ressource")
    .select("id, file_name, taille, date")
    .eq("id_equipe", idEquipe)
    .order("date", { ascending: false });
  if (error) throw erreurBase(error, "lecture des documents");
  return {
    status: "ok",
    documents: (data ?? []).map((r) => ({ id: r.id, nom: r.file_name, taille: r.taille, date: r.date })),
  };
}

// Lien temporaire, demandé au moment du clic pour qu'il ne soit jamais périmé.
export async function lienDocument(ctx, idEquipe, idDocument) {
  await verifierAcces(ctx, idEquipe);
  const db = getSupabaseAdmin();
  const { data: r, error } = await db
    .from("ressource")
    .select("chemin, file_name")
    .eq("id", idDocument)
    .eq("id_equipe", idEquipe)
    .maybeSingle();
  if (error) throw erreurBase(error, "lecture du document");
  if (!r) throw new HttpError(404, "Document introuvable.", "introuvable");
  const { data, error: e2 } = await db.storage.from(SEAU).createSignedUrl(r.chemin, DUREE_LIEN, { download: r.file_name });
  if (e2 || !data?.signedUrl) {
    console.error("Lien de document impossible :", e2?.message);
    throw new HttpError(502, "Le fichier est introuvable dans le stockage.", "fichier_indisponible");
  }
  return { status: "ok", url: data.signedUrl };
}
