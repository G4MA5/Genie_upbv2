import { getSupabaseAdmin } from "./supabaseServer.js";
import { erreurBase } from "./errors.js";

// Une personne est bénévole (ou candidate) si elle a une demande en cours ou
// acceptée, ou le rôle "benevole" actif. Une demande refusée ne compte pas.
// Sert à refuser l'inscription comme invité ou comme participant : on ne peut
// pas être bénévole et invité, ni bénévole et membre d'une équipe.
export async function estBenevole(idUser) {
  const db = getSupabaseAdmin();

  const { data: demandes, error } = await db
    .from("demande_benevole")
    .select("id")
    .eq("id_user", idUser)
    .in("statut", ["en_attente", "rencontre_demandee", "acceptee"])
    .limit(1);
  if (error) throw erreurBase(error, "lecture des demandes de bénévole");
  if (demandes?.length) return true;

  const { data: roles, error: errRoles } = await db
    .from("role_utilisateur")
    .select("id")
    .eq("id_user", idUser)
    .eq("role", "benevole")
    .eq("actif", true)
    .limit(1);
  if (errRoles) throw erreurBase(errRoles, "lecture des rôles");
  return (roles?.length ?? 0) > 0;
}
