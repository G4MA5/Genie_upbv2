import { getSupabaseAdmin } from "./supabaseServer.js";
import { erreurBase } from "./errors.js";
import { envoyerEmail } from "./brevo.js";
import { emailRappelPoste, emailRappelComite } from "./emails.js";
import { heure } from "./scans.js";
import { notifier } from "./notificationsBenevole.js";

// Rappel de planning : quand une plage de poste de scan a commencé depuis plus
// de RAPPEL_DELAI_MINUTES (15 par défaut) et qu'aucun scan n'a été fait, le
// bénévole et le comité technique sont prévenus par e-mail, une seule fois par
// plage. La fonction est appelée toutes les quelques minutes par une tâche
// planifiée (route /api/interne/rappels). Voir docs/api-scan.md.
//
// rappel_envoye_le marque qu'une plage a été examinée : elle ne l'est plus. Une
// plage attribuée après le délai ne déclenche pas de rappel.

const db = () => getSupabaseAdmin();

const LIBELLE_CONTEXTE = { petit_dejeuner: "petit-déjeuner", dejeuner: "déjeuner", diner: "dîner" };
const LIBELLE_POSTE = {
  entree: "Entrée",
  sortie: "Sortie",
  repas: "Repas",
  materiel: "Matériel",
  presence_formation: "Présence formation",
};

export function delaiRappelMinutes() {
  const n = Number(process.env.RAPPEL_DELAI_MINUTES);
  return Number.isFinite(n) && n >= 1 && n <= 120 ? Math.floor(n) : 15;
}

function libellePoste(plage) {
  const base = LIBELLE_POSTE[plage.type_poste] ?? plage.type_poste;
  return plage.type_poste === "repas" && plage.contexte_repas
    ? `${base} (${LIBELLE_CONTEXTE[plage.contexte_repas]})`
    : base;
}

export async function envoyerRappelsPlanning(maintenant = new Date()) {
  const base = db();
  const delai = delaiRappelMinutes();
  const iso = maintenant.toISOString();
  const seuil = new Date(maintenant.getTime() - delai * 60_000).toISOString();

  const { data, error } = await base
    .from("planning_scan")
    .select("id, id_user, type_poste, contexte_repas, debut, fin, cree_le")
    .is("annule_le", null)
    .is("rappel_envoye_le", null)
    .lte("debut", seuil)
    .gt("fin", iso)
    .limit(500);
  if (error) throw erreurBase(error, "lecture des plannings");

  // Une plage attribuée après le délai n'est pas rappelée.
  const candidates = (data ?? []).filter(
    (p) => Date.parse(p.cree_le) <= Date.parse(p.debut) + delai * 60_000
  );
  if (!candidates.length) return { plages_examinees: 0, rappels: 0 };
  const ids = candidates.map((p) => p.id);

  const [scans, mouvements] = await Promise.all([
    base.from("activite").select("id_planning").in("id_planning", ids).is("annule_le", null).limit(5000),
    base.from("materiel_mouvement").select("id_planning").in("id_planning", ids).limit(5000),
  ]);
  if (scans.error) throw erreurBase(scans.error, "lecture des scans");
  if (mouvements.error) throw erreurBase(mouvements.error, "lecture des mouvements de matériel");
  const avecScan = new Set([
    ...(scans.data ?? []).map((s) => s.id_planning),
    ...(mouvements.data ?? []).map((m) => m.id_planning),
  ]);

  // Réserve les plages : deux exécutions en même temps n'envoient pas deux fois.
  const { data: reservees, error: errReserve } = await base
    .from("planning_scan")
    .update({ rappel_envoye_le: iso })
    .in("id", ids)
    .is("rappel_envoye_le", null)
    .select("id");
  if (errReserve) throw erreurBase(errReserve, "réservation des rappels");
  const reserve = new Set((reservees ?? []).map((r) => r.id));

  const enRetard = candidates.filter((p) => reserve.has(p.id) && !avecScan.has(p.id));
  if (!enRetard.length) return { plages_examinees: candidates.length, rappels: 0 };

  const idsUsers = [...new Set(enRetard.map((p) => p.id_user))];
  const { data: users, error: errUsers } = await base
    .from("user")
    .select("id, nom, prenom, email, rappels_planning")
    .in("id", idsUsers);
  if (errUsers) throw erreurBase(errUsers, "lecture des personnes");
  const parId = new Map((users ?? []).map((u) => [u.id, u]));

  const envoyeParPlage = new Map();
  const envois = await Promise.allSettled(
    enRetard.map(async (p) => {
      const u = parId.get(p.id_user);
      if (u?.rappels_planning === false) throw new Error("rappels désactivés par la personne");
      if (!u?.email) throw new Error("adresse e-mail absente");
      const mail = emailRappelPoste({
        prenom: u.prenom ?? "",
        poste: libellePoste(p),
        debut: heure(p.debut),
        delai,
      });
      await envoyerEmail({
        a: u.email,
        nom: `${u.prenom ?? ""} ${u.nom ?? ""}`.trim(),
        sujet: mail.sujet,
        html: mail.html,
        texte: mail.texte,
      });
      await notifier(
        p.id_user,
        "Rappel de poste",
        `Votre poste ${libellePoste(p)} a commencé à ${heure(p.debut)} et aucun scan n'est enregistré.`
      );
    })
  );
  envois.forEach((e, i) => {
    envoyeParPlage.set(enRetard[i].id, e.status === "fulfilled");
    if (e.status === "rejected" && parId.get(enRetard[i].id_user)?.rappels_planning !== false) {
      console.error("Rappel de poste non envoyé :", e.reason);
    }
  });

  // Un seul e-mail par membre du comité technique, avec la liste des retards.
  const { data: comite, error: errComite } = await base
    .from("role_utilisateur")
    .select("id_user")
    .eq("role", "super_user")
    .eq("actif", true)
    .limit(100);
  if (errComite) throw erreurBase(errComite, "lecture du comité technique");
  const idsComite = [...new Set((comite ?? []).map((r) => r.id_user))];
  const { data: membres } = idsComite.length
    ? await base.from("user").select("id, nom, prenom, email").in("id", idsComite)
    : { data: [] };

  const lignes = enRetard.map((p) => {
    const u = parId.get(p.id_user);
    const nom = u ? `${u.prenom ?? ""} ${u.nom ?? ""}`.trim() : `personne ${p.id_user}`;
    return `${nom} : ${libellePoste(p)}, début à ${heure(p.debut)}`;
  });
  const aComite = await Promise.allSettled(
    (membres ?? [])
      .filter((m) => m.email)
      .map((m) => {
        const mail = emailRappelComite({ prenom: m.prenom ?? "", lignes, delai });
        return envoyerEmail({
          a: m.email,
          nom: `${m.prenom ?? ""} ${m.nom ?? ""}`.trim(),
          sujet: mail.sujet,
          html: mail.html,
          texte: mail.texte,
        });
      })
  );
  aComite.forEach((e) => {
    if (e.status === "rejected") console.error("Rappel au comité technique non envoyé :", e.reason);
  });

  const { error: errTrace } = await base.from("alerte_scan").insert(
    enRetard.map((p) => ({
      type: "rappel_planning",
      canal: "email",
      id_user: p.id_user,
      id_planning: p.id,
      detail: `${libellePoste(p)}, début à ${heure(p.debut)}`,
      envoye_le: envoyeParPlage.get(p.id) ? iso : null,
    }))
  );
  if (errTrace) console.error("Trace des rappels non enregistrée :", errTrace);

  return {
    plages_examinees: candidates.length,
    rappels: enRetard.length,
    envoyes_aux_benevoles: [...envoyeParPlage.values()].filter(Boolean).length,
    envoyes_au_comite: aComite.filter((e) => e.status === "fulfilled").length,
  };
}
