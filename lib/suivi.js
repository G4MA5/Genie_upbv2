import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { categoriesSuivies } from "./permissions.js";

// Suivi des inscriptions d'équipes par catégorie. LECTURE SEULE : les décisions
// (lib/decisionsEquipes.js) sont appliquées par le service Python
// (inscriptions-equipes), seul à écrire dans les équipes.
//
// Les conditions d'une équipe (par exemple « au moins un L2 ») ne sont PAS
// recalculées ici : elles sont demandées au service Python, seul détenteur des
// règles. Variables : EQUIPES_API_URL et ADMIN_API_KEY. Sans elles, ou si le
// service ne répond pas, la liste est renvoyée sans les conditions.

export const ETATS = ["brouillon", "soumise", "attente", "validee", "refusee"];
const LOT = 200;
const PAGE = 1000;

// Même règle que le service Python (services/equipes.py, fonction etat).
export function etatEquipe(e) {
  if (e.statut === true) return "validee";
  if (e.statut === false) return "refusee";
  if (!e.soumise_le) return "brouillon";
  return e.liste_attente_le ? "attente" : "soumise";
}

// Lit toutes les lignes d'une requête (Supabase en renvoie 1000 au plus).
async function toutLire(requete, contexte) {
  const lignes = [];
  for (let debut = 0; ; debut += PAGE) {
    const { data, error } = await requete().order("id").range(debut, debut + PAGE - 1);
    if (error) throw erreurBase(error, contexte);
    lignes.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return lignes;
  }
}

async function lireParLots(ids, requete, contexte) {
  const lignes = [];
  for (let i = 0; i < ids.length; i += LOT) {
    const lot = ids.slice(i, i + LOT);
    lignes.push(...(await toutLire(() => requete(lot), contexte)));
  }
  return lignes;
}

let cacheConditions = null; // { jusqua, parEquipe }

// Après une décision : les conditions seront relues au prochain affichage.
export function oublierConditions() {
  cacheConditions = null;
}
const DUREE_CACHE = 30_000;

// Map id d'équipe -> détail du service Python, ou null s'il n'est pas disponible.
async function conditionsDesEquipes() {
  const base = process.env.EQUIPES_API_URL?.trim().replace(/\/$/, "");
  const cle = process.env.ADMIN_API_KEY?.trim();
  if (!base || !cle) return null;
  if (cacheConditions && cacheConditions.jusqua > Date.now()) return cacheConditions.parEquipe;
  try {
    const res = await fetch(`${base}/api/admin/equipes`, {
      headers: { "X-Admin-Key": cle, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`réponse ${res.status}`);
    const liste = await res.json();
    const parEquipe = new Map(liste.map((e) => [e.id, e]));
    cacheConditions = { jusqua: Date.now() + DUREE_CACHE, parEquipe };
    return parEquipe;
  } catch (e) {
    console.error("Suivi : conditions des équipes indisponibles :", e.message);
    return null;
  }
}

function membrePublic(m, u) {
  // Liste volontairement limitée : jamais la date de naissance.
  return {
    id_user: u.id,
    est_chef: m.est_chef === true,
    matricule: u.matricule ?? null,
    nom: u.nom,
    prenom: u.prenom,
    filiere: u.filiere ?? null,
    niveau: u.niveau ?? null,
    genre: u.genre ?? null,
    email: u.email ?? null,
    numero: u.numero ?? null,
    hebergement: u.hebergement === true,
  };
}

// filtres : { categorie?: int, etat?: string, q?: string }
export async function suivreEquipes(ctx, { categorie, etat, q } = {}, { sansConditions = false } = {}) {
  const autorisees = categoriesSuivies(ctx); // null = toutes
  if (autorisees && autorisees.length === 0) {
    throw new HttpError(403, "Vous n'avez pas le droit de suivre les équipes.", "acces_refuse");
  }
  if (categorie && autorisees && !autorisees.includes(categorie)) {
    throw new HttpError(403, "Cette catégorie n'est pas la vôtre.", "acces_refuse");
  }
  if (etat && !ETATS.includes(etat)) {
    throw new HttpError(400, `L'état doit être : ${ETATS.join(", ")}.`, "champ_invalide");
  }

  const db = getSupabaseAdmin();
  const toutesCategories = await toutLire(() => db.from("categorie").select("id, titre"), "lecture des catégories");
  const categories = toutesCategories.filter(
    (c) => (!autorisees || autorisees.includes(c.id)) && (!categorie || c.id === categorie)
  );
  const parIdCategorie = new Map(categories.map((c) => [c.id, c]));

  const concours = await lireParLots(
    categories.map((c) => c.id),
    (lot) => db.from("concours").select("id, titre, id_categorie").in("id_categorie", lot),
    "lecture des concours"
  );
  const parIdConcours = new Map(concours.map((c) => [c.id, c]));

  // Comme le service Python : seules les équipes créées par la plateforme (avec un chef).
  const equipes = (
    await lireParLots(
      concours.map((c) => c.id),
      (lot) => db.from("equipe").select("*").in("id_concours", lot),
      "lecture des équipes"
    )
  ).filter((e) => e.id_chef);

  const membres = (
    await lireParLots(
      equipes.map((e) => e.id),
      (lot) => db.from("membre").select("id, id_equipe, id_user, est_chef, retire_le").in("id_equipe", lot),
      "lecture des membres"
    )
  ).filter((m) => m.id_user && !m.retire_le);

  const personnes = await lireParLots(
    [...new Set(membres.map((m) => m.id_user))],
    (lot) => db.from("user").select("id, matricule, nom, prenom, filiere, niveau, genre, email, numero, hebergement").in("id", lot),
    "lecture des personnes"
  );
  const parIdUser = new Map(personnes.map((u) => [u.id, u]));

  // Qui a validé chaque équipe (colonne equipe.validee_par).
  const idsValidateurs = [...new Set(equipes.map((e) => e.validee_par).filter(Boolean))];
  const validateurs = new Map(
    (
      await lireParLots(idsValidateurs, (lot) => db.from("user").select("id, nom, prenom").in("id", lot), "lecture des validateurs")
    ).map((u) => [u.id, { id: u.id, nom: u.nom, prenom: u.prenom }])
  );

  const membresParEquipe = new Map();
  for (const m of membres) {
    const u = parIdUser.get(m.id_user);
    if (!u) continue;
    if (!membresParEquipe.has(m.id_equipe)) membresParEquipe.set(m.id_equipe, []);
    membresParEquipe.get(m.id_equipe).push(membrePublic(m, u));
  }

  const conditions = sansConditions ? null : await conditionsDesEquipes();

  const liste = equipes.map((e) => {
    const c = parIdConcours.get(e.id_concours);
    const cat = parIdCategorie.get(c.id_categorie);
    const detail = conditions?.get(e.id);
    const siens = (membresParEquipe.get(e.id) ?? []).sort((a, b) => Number(b.est_chef) - Number(a.est_chef));
    return {
      id: e.id,
      nom: e.nom_equipe,
      categorie: { id: cat.id, titre: cat.titre },
      concours: { id: c.id, titre: c.titre },
      etat: etatEquipe(e),
      cree_le: e.cree_le ?? null,
      soumise_le: e.soumise_le ?? null,
      validee_le: e.validee_le ?? null,
      validee_par: e.validee_par ? (validateurs.get(e.validee_par) ?? null) : null,
      motif_refus: e.motif_refus ?? null,
      nombre_membres: siens.length,
      membres: siens,
      min_membres: detail?.concours?.min_membres ?? null,
      max_membres: detail?.concours?.max_membres ?? null,
      places_restantes: detail?.places_restantes ?? null,
      // null = information indisponible (à ne pas confondre avec « tout est rempli »)
      conditions: detail?.controles ?? null,
    };
  });

  // Compteurs calculés avant les filtres d'état et de recherche.
  const compteurs = categories.map((c) => {
    const siennes = liste.filter((e) => e.categorie.id === c.id);
    return {
      id: c.id,
      titre: c.titre,
      total: siennes.length,
      ...Object.fromEntries(ETATS.map((s) => [s, siennes.filter((e) => e.etat === s).length])),
    };
  });

  const cherche = q?.trim().toLowerCase();
  const filtrees = liste
    .filter((e) => !etat || e.etat === etat)
    .filter(
      (e) =>
        !cherche ||
        [e.nom, ...e.membres.flatMap((m) => [m.nom, m.prenom, m.matricule])].some((v) =>
          String(v ?? "").toLowerCase().includes(cherche)
        )
    )
    .sort((a, b) => String(a.nom).localeCompare(String(b.nom), "fr"));

  return {
    status: "ok",
    categories: compteurs,
    conditions_disponibles: conditions !== null,
    total: filtrees.length,
    equipes: filtrees,
  };
}
