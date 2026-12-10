import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { categoriesSuivies } from "./permissions.js";
import { valideEntier } from "./validation.js";
import { compteDansAssiduite } from "./etatSeance.js";

// Assiduité aux formations, par équipe (responsables de catégorie, PCO, comité technique).
//
// Une séance compte quand elle est terminée (date et heure de fin passées, heure
// d'Abidjan = UTC) après avoir été démarrée à la main, ou clôturée à la main. Une séance jamais
// démarrée ou annulée ne compte jamais (voir lib/etatSeance.js). Chaque membre d'une équipe est convoqué à toutes les séances
// de la catégorie de l'équipe. Présent = badge scanné au poste de présence de la
// séance, scan non annulé ; une séance sans scan est une absence. Les séances à
// venir ne comptent pas. Même règle que le service Python (espace/assiduite).

const db = () => getSupabaseAdmin();
const LOT = 200;
const PAGE = 1000;

async function lireTout(requete, contexte) {
  const lignes = [];
  for (let debut = 0; ; debut += PAGE) {
    const { data, error } = await requete().range(debut, debut + PAGE - 1);
    if (error) throw erreurBase(error, contexte);
    lignes.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return lignes;
  }
}

async function parLots(ids, requete, contexte) {
  const lignes = [];
  for (let i = 0; i < ids.length; i += LOT) lignes.push(...(await lireTout(() => requete(ids.slice(i, i + LOT)), contexte)));
  return lignes;
}

const taux = (presents, total) => (total > 0 ? Math.round((100 * presents) / total) : null);

// filtres : { categorie?: int }
export async function assiduiteFormations(ctx, { categorie } = {}, maintenant = new Date()) {
  const autorisees = categoriesSuivies(ctx); // null = toutes
  if (autorisees && autorisees.length === 0) {
    throw new HttpError(403, "Vous n'avez pas le droit de suivre l'assiduité.", "acces_refuse");
  }
  const idCategorie = categorie ? valideEntier(categorie, "categorie") : null;
  if (idCategorie && autorisees && !autorisees.includes(idCategorie)) {
    throw new HttpError(403, "Cette catégorie n'est pas la vôtre.", "acces_refuse");
  }

  const base = db();
  const categories = (await lireTout(() => base.from("categorie").select("id, titre").order("id"), "lecture des catégories")).filter(
    (c) => (!autorisees || autorisees.includes(c.id)) && (!idCategorie || c.id === idCategorie)
  );
  const idsCategories = categories.map((c) => c.id);

  const seances = (
    await parLots(
      idsCategories,
      (lot) => base.from("seance").select("id, id_categorie, titre, date_seance, heure_debut, heure_fin, statut").in("id_categorie", lot).order("id"),
      "lecture des séances"
    )
  ).filter((s) => compteDansAssiduite(s, maintenant));
  const seancesParCategorie = new Map();
  for (const s of seances) {
    if (!seancesParCategorie.has(s.id_categorie)) seancesParCategorie.set(s.id_categorie, []);
    seancesParCategorie.get(s.id_categorie).push(s.id);
  }

  const concours = await parLots(idsCategories, (lot) => base.from("concours").select("id, id_categorie").in("id_categorie", lot).order("id"), "lecture des concours");
  const categorieDuConcours = new Map(concours.map((c) => [c.id, c.id_categorie]));
  const equipes = (
    await parLots([...categorieDuConcours.keys()], (lot) => base.from("equipe").select("id, nom_equipe, id_concours, id_chef").in("id_concours", lot).order("id"), "lecture des équipes")
  ).filter((e) => e.id_chef);
  const membres = (
    await parLots(equipes.map((e) => e.id), (lot) => base.from("membre").select("id, id_equipe, id_user, retire_le").in("id_equipe", lot).order("id"), "lecture des membres")
  ).filter((m) => m.id_user && !m.retire_le);
  const idsUsers = [...new Set(membres.map((m) => m.id_user))];

  const personnes = new Map(
    (await parLots(idsUsers, (lot) => base.from("user").select("id, nom, prenom, matricule").in("id", lot).order("id"), "lecture des personnes")).map((u) => [u.id, u])
  );

  // Présences : id_user -> ensemble des séances où il a été scanné (un badge réémis = même personne).
  const badges = await parLots(idsUsers, (lot) => base.from("qrcode").select("id, id_user").in("id_user", lot).order("id"), "lecture des badges");
  const userDuBadge = new Map(badges.map((b) => [b.id, b.id_user]));
  const idsSeances = seances.map((s) => s.id);
  const presences = new Map();
  if (idsSeances.length && badges.length) {
    for (let i = 0; i < badges.length; i += LOT) {
      const lot = badges.slice(i, i + LOT).map((b) => b.id);
      const lignes = await lireTout(
        () =>
          base
            .from("activite")
            .select("id, id_qrcode, id_seance")
            .eq("type_event", "presence_formation")
            .is("annule_le", null)
            .in("id_qrcode", lot)
            .in("id_seance", idsSeances)
            .order("id"),
        "lecture des présences"
      );
      for (const l of lignes) {
        const idUser = userDuBadge.get(l.id_qrcode);
        if (!presences.has(idUser)) presences.set(idUser, new Set());
        presences.get(idUser).add(l.id_seance);
      }
    }
  }

  const titreCategorie = new Map(categories.map((c) => [c.id, c.titre]));
  const liste = equipes.map((e) => {
    const idCat = categorieDuConcours.get(e.id_concours);
    const ids = seancesParCategorie.get(idCat) ?? [];
    const siens = membres
      .filter((m) => m.id_equipe === e.id && personnes.has(m.id_user))
      .map((m) => {
        const u = personnes.get(m.id_user);
        const faites = presences.get(m.id_user) ?? new Set();
        const n = ids.filter((id) => faites.has(id)).length;
        return { id_user: u.id, nom: u.nom, prenom: u.prenom, matricule: u.matricule ?? null, presents: n, absents: ids.length - n, taux: taux(n, ids.length) };
      })
      .sort((a, b) => String(a.nom).localeCompare(String(b.nom), "fr"));
    const somme = siens.reduce((n, m) => n + m.presents, 0);
    return {
      id: e.id,
      nom: e.nom_equipe,
      categorie: { id: idCat, titre: titreCategorie.get(idCat) ?? null },
      nombre_seances: ids.length,
      nombre_membres: siens.length,
      taux: taux(somme, ids.length * siens.length),
      membres: siens,
    };
  });
  liste.sort((a, b) => String(a.nom).localeCompare(String(b.nom), "fr"));

  return {
    status: "ok",
    categories: categories.map((c) => ({ id: c.id, titre: c.titre, nombre_seances: (seancesParCategorie.get(c.id) ?? []).length })),
    total: liste.length,
    equipes: liste,
  };
}
