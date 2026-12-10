import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { valideEntier } from "./validation.js";

// Notifications de l'application bénévole (la cloche). Créées par le serveur
// quand quelque chose concerne la personne : demande décidée, poste attribué ou
// retiré, rappel. Voir docs/api-benevoles.md.

const db = () => getSupabaseAdmin();

// Crée une notification. Ne bloque jamais l'action qui la déclenche : une
// erreur est seulement journalisée.
export async function notifier(idUser, titre, message) {
  try {
    const { error } = await db().from("notification_benevole").insert({ id_user: idUser, titre, message });
    if (error) throw error;
  } catch (e) {
    console.error("Notification non enregistrée :", e);
  }
}

export async function mesNotifications(ctx, { limite = 50 } = {}) {
  const { data, error } = await db()
    .from("notification_benevole")
    .select("id, titre, message, cree_le, lue_le")
    .eq("id_user", ctx.user.id)
    .order("cree_le", { ascending: false })
    .limit(limite);
  if (error) throw erreurBase(error, "lecture des notifications");
  const lignes = data ?? [];
  return {
    status: "ok",
    non_lues: lignes.filter((n) => !n.lue_le).length,
    notifications: lignes.map((n) => ({
      id: n.id,
      titre: n.titre,
      message: n.message,
      date_heure: n.cree_le,
      lue: n.lue_le != null,
    })),
  };
}

export async function marquerLue(ctx, id) {
  const { data, error } = await db()
    .from("notification_benevole")
    .update({ lue_le: new Date().toISOString() })
    .eq("id", valideEntier(id, "id"))
    .eq("id_user", ctx.user.id)
    .is("lue_le", null)
    .select("id");
  if (error) throw erreurBase(error, "mise à jour de la notification");
  if (!data?.length) {
    // Déjà lue, ou ce n'est pas la sienne : on ne distingue pas les deux.
    const { data: existe, error: errLecture } = await db()
      .from("notification_benevole")
      .select("id")
      .eq("id", id)
      .eq("id_user", ctx.user.id)
      .limit(1);
    if (errLecture) throw erreurBase(errLecture, "lecture de la notification");
    if (!existe?.length) throw new HttpError(404, "Notification introuvable.", "notification_introuvable");
  }
  return { status: "ok", message: "Notification lue." };
}

export async function toutMarquerLu(ctx) {
  const { data, error } = await db()
    .from("notification_benevole")
    .update({ lue_le: new Date().toISOString() })
    .eq("id_user", ctx.user.id)
    .is("lue_le", null)
    .select("id");
  if (error) throw erreurBase(error, "mise à jour des notifications");
  return { status: "ok", message: "Notifications lues.", marquees: data?.length ?? 0 };
}
