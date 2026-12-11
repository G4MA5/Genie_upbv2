import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { peutVoirHebergement, peutPointerHebergement } from "./permissions.js";
import { filtreRecherche } from "./recherche.js";
import { debutJour } from "./scans.js";
import { valideEntier } from "./validation.js";

// Hébergement : combien de personnes l'ont demandé (user.hebergement, choisi à
// l'inscription) et combien sont réellement hébergées, nuit par nuit
// (table hebergement_nuit, voir database/hebergement.sql).

const COLONNES = "id, nom, prenom, filiere, niveau, genre, numero, hebergement";
const PAGE = 1000;
const LOT = 200;

const db = () => getSupabaseAdmin();

// La nuit en cours : elle ne change qu'à 5 h du matin.
export const nuitDe = (maintenant) => debutJour(maintenant).toISOString().slice(0, 10);

const tableAbsente = (error) => error?.code === "42P01" || error?.code === "PGRST205";

async function toutLire(requete, contexte) {
  const lignes = [];
  for (let debut = 0; ; debut += PAGE) {
    const { data, error } = await requete().range(debut, debut + PAGE - 1);
    if (error) throw erreurBase(error, contexte);
    lignes.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return lignes;
  }
}

// Toutes les nuits enregistrées, ou null si le script SQL n'a pas encore été lancé.
async function lireNuits() {
  const test = await db().from("hebergement_nuit").select("id_user").limit(1);
  if (tableAbsente(test.error)) return null;
  return toutLire(
    () => db().from("hebergement_nuit").select("id_user, nuit").order("nuit").order("id_user"),
    "lecture des nuits"
  );
}

export async function suivreHebergement(ctx, { q } = {}, maintenant = new Date()) {
  if (!peutVoirHebergement(ctx)) {
    throw new HttpError(403, "Vous n'avez pas accès à l'hébergement.", "acces_refuse");
  }
  const [demandeurs, nuits] = await Promise.all([
    toutLire(
      () => db().from("user").select(COLONNES).eq("hebergement", true).order("nom").order("id"),
      "lecture des demandes d'hébergement"
    ),
    lireNuits(),
  ]);

  const nuit = nuitDe(maintenant);
  const parPersonne = new Map();
  const parNuit = new Map();
  for (const n of nuits ?? []) {
    if (!parPersonne.has(n.id_user)) parPersonne.set(n.id_user, new Set());
    parPersonne.get(n.id_user).add(n.nuit);
    parNuit.set(n.nuit, (parNuit.get(n.nuit) ?? 0) + 1);
  }

  let personnes;
  if (q) {
    // Recherche parmi tous les participants : quelqu'un peut arriver sans avoir fait la demande.
    const { data, error } = await db()
      .from("user")
      .select(COLONNES)
      .eq("participant", true)
      .or(filtreRecherche(q, ["nom", "prenom", "matricule"]))
      .order("nom")
      .limit(50);
    if (error) throw erreurBase(error, "recherche de participants");
    personnes = data ?? [];
  } else {
    const connus = new Set(demandeurs.map((p) => p.id));
    const autres = [...parPersonne.keys()].filter((id) => !connus.has(id));
    personnes = [...demandeurs];
    for (let i = 0; i < autres.length; i += LOT) {
      const { data, error } = await db().from("user").select(COLONNES).in("id", autres.slice(i, i + LOT));
      if (error) throw erreurBase(error, "lecture des personnes hébergées");
      personnes.push(...(data ?? []));
    }
    personnes.sort((a, b) => String(a.nom).localeCompare(String(b.nom), "fr"));
  }

  return {
    status: "ok",
    actif: nuits !== null,
    nuit,
    peut_pointer: nuits !== null && peutPointerHebergement(ctx),
    total: {
      demandes: demandeurs.length,
      heberges: parPersonne.size,
      cette_nuit: parNuit.get(nuit) ?? 0,
    },
    par_nuit: [...parNuit].sort().map(([date, nombre]) => ({ nuit: date, personnes: nombre })),
    personnes: personnes.map((p) => ({
      id_user: p.id,
      nom: p.nom,
      prenom: p.prenom,
      filiere: p.filiere ?? null,
      niveau: p.niveau ?? null,
      genre: p.genre ?? null,
      numero: p.numero ?? null,
      demande: p.hebergement === true,
      cette_nuit: parPersonne.get(p.id)?.has(nuit) ?? false,
      nuits: parPersonne.get(p.id)?.size ?? 0,
    })),
  };
}

// Note (ou retire) la présence d'une personne pour la nuit en cours.
export async function pointerHebergement(ctx, corps, maintenant = new Date()) {
  if (!peutPointerHebergement(ctx)) {
    throw new HttpError(403, "Vous n'avez pas le droit d'enregistrer l'hébergement.", "acces_refuse");
  }
  const idUser = valideEntier(corps?.id_user, "id_user");
  if (typeof corps?.present !== "boolean") {
    throw new HttpError(400, "Le champ « present » doit valoir true ou false.", "champ_invalide");
  }
  const nuit = nuitDe(maintenant);
  const { error } = corps.present
    ? await db()
        .from("hebergement_nuit")
        .upsert({ id_user: idUser, nuit, enregistre_par: ctx.user.id }, { onConflict: "id_user,nuit", ignoreDuplicates: true })
    : await db().from("hebergement_nuit").delete().eq("id_user", idUser).eq("nuit", nuit);
  if (tableAbsente(error)) {
    throw new HttpError(503, "Le suivi des nuits n'est pas encore activé.", "service_non_configure");
  }
  if (error?.code === "23503") throw new HttpError(404, "Personne introuvable.", "introuvable");
  if (error) throw erreurBase(error, "enregistrement de la nuit");
  return { status: "ok", nuit };
}
