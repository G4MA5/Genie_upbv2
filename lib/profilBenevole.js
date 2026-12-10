import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";

// Profil de la personne connectée dans l'application bénévole : identité,
// demande, rattachement (comité ou catégorie), responsable, préférences.
// Voir docs/api-benevoles.md.

const db = () => getSupabaseAdmin();

const COMMISSIONS = {
  securite: "Sécurité",
  technique: "Technique",
  logistique: "Logistique",
  communication: "Communication",
};

async function rattachement(idUser) {
  const { data, error } = await db()
    .from("benevole_disposition")
    .select("commission, id_categorie")
    .eq("id_user", idUser)
    .eq("actif", true)
    .order("cree_le", { ascending: true })
    .limit(1);
  if (error) throw erreurBase(error, "lecture du rattachement");
  const d = data?.[0];
  if (!d) return { equipe: null, responsable: null };

  let equipe;
  let filtreRole;
  if (d.id_categorie) {
    const { data: cats, error: errCat } = await db().from("categorie").select("id, titre").eq("id", d.id_categorie).limit(1);
    if (errCat) throw erreurBase(errCat, "lecture de la catégorie");
    equipe = { id: d.id_categorie, nom: cats?.[0]?.titre ?? null, type: "categorie" };
    filtreRole = { role: "resp_categorie", colonne: "id_categorie", valeur: d.id_categorie };
  } else {
    equipe = { id: null, nom: COMMISSIONS[d.commission] ?? d.commission, type: "commission", commission: d.commission };
    filtreRole = { role: "resp_commission", colonne: "commission", valeur: d.commission };
  }

  const { data: resp, error: errResp } = await db()
    .from("role_utilisateur")
    .select("id_user")
    .eq("role", filtreRole.role)
    .eq(filtreRole.colonne, filtreRole.valeur)
    .eq("actif", true)
    .order("id", { ascending: true })
    .limit(1);
  if (errResp) throw erreurBase(errResp, "lecture du responsable");
  let responsable = null;
  if (resp?.[0]) {
    const { data: users, error: errUser } = await db()
      .from("user")
      .select("prenom, nom, numero")
      .eq("id", resp[0].id_user)
      .limit(1);
    if (errUser) throw erreurBase(errUser, "lecture du responsable");
    if (users?.[0]) responsable = { prenom: users[0].prenom, nom: users[0].nom, telephone: users[0].numero ?? null };
  }
  return { equipe, responsable };
}

export async function moi(ctx) {
  const user = ctx.user;
  const [{ data: demandes, error }, lien] = await Promise.all([
    db()
      .from("demande_benevole")
      .select("statut")
      .eq("id_user", user.id)
      .order("cree_le", { ascending: false })
      .limit(1),
    rattachement(user.id),
  ]);
  if (error) throw erreurBase(error, "lecture de la demande");
  return {
    status: "ok",
    personne: {
      prenom: user.prenom ?? null,
      nom: user.nom ?? null,
      email: user.email ?? null,
      matricule: user.matricule ?? null,
    },
    statut_demande: demandes?.[0]?.statut ?? null,
    equipe: lien.equipe,
    responsable: lien.responsable,
    // Aucune donnée de point de rendez-vous n'existe encore côté serveur.
    point_rendez_vous: null,
    rappels_planning: user.rappels_planning !== false,
  };
}

// Corps : { rappels_planning: boolean }
export async function modifierPreferences(ctx, corps = {}) {
  if (typeof corps.rappels_planning !== "boolean") {
    throw new HttpError(400, "Le champ « rappels_planning » doit être vrai ou faux.", "champ_invalide");
  }
  const { error } = await db().from("user").update({ rappels_planning: corps.rappels_planning }).eq("id", ctx.user.id);
  if (error) throw erreurBase(error, "enregistrement des préférences");
  return { status: "ok", message: "Préférences enregistrées.", rappels_planning: corps.rappels_planning };
}
