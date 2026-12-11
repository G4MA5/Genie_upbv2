import { getSupabaseAdmin } from "../supabaseServer.js";
import { HttpError, erreurBase } from "../errors.js";
import { peutVoirPersonnel, categoriesSuivies } from "../permissions.js";
import { suivreEquipes, ETATS } from "../suivi.js";

// Contenu des exports : { titre, sousTitre, colonnes, groupes: [{ titre, lignes }] }.
// colonnes : { cle, titre, poids, tableurSeul } ; tableurSeul = absente du PDF et du Word.

export const CONTENUS = ["equipes", "participants", "personnel"];

const LIBELLES_ETATS = {
  brouillon: "Brouillon",
  soumise: "Soumise",
  attente: "Liste d'attente",
  validee: "Validée",
  refusee: "Refusée",
};

const COMITES = { securite: "Sécurité", technique: "Technique", logistique: "Logistique", communication: "Communication" };

// Familles de personnel proposées à l'export. L'ordre des rôles est celui des groupes.
export const FAMILLES = {
  responsables: { titre: "PCO, chefs de catégorie et chefs de comité", roles: ["pco", "resp_categorie", "resp_commission"] },
  benevoles: { titre: "Bénévoles", roles: ["benevole"] },
  formateurs: { titre: "Formateurs", roles: ["formateur"] },
  encadreurs: { titre: "Encadreurs", roles: ["encadreur"] },
  jures: { titre: "Jurés", roles: ["jure"] },
  partenaires: { titre: "Partenaires", roles: ["partenaire"] },
};
FAMILLES.tous = {
  titre: "Tout le personnel",
  roles: ["super_user", ...Object.values(FAMILLES).flatMap((f) => f.roles)],
};

const FONCTIONS = {
  super_user: "Comité technique",
  pco: "PCO",
  resp_categorie: "Chef de catégorie",
  resp_commission: "Chef de comité",
  benevole: "Bénévole",
  formateur: "Formateur",
  encadreur: "Encadreur",
  jure: "Juré",
  partenaire: "Partenaire",
};

const compare = (a, b) => String(a ?? "").localeCompare(String(b ?? ""), "fr", { sensitivity: "base" });
const parNom = (a, b) => compare(a.nom, b.nom) || compare(a.prenom, b.prenom);
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

function numeroter(groupes) {
  let n = 0;
  for (const g of groupes) for (const l of g.lignes) l.n = ++n;
  return n;
}

async function toutLire(requete, contexte) {
  const lignes = [];
  for (let debut = 0; ; debut += 1000) {
    const { data, error } = await requete().order("id").range(debut, debut + 999);
    if (error) throw erreurBase(error, contexte);
    lignes.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return lignes;
  }
}

async function equipesChoisies(ctx, { categorie, etats }) {
  const suivi = await suivreEquipes(ctx, { categorie }, { sansConditions: true });
  const voulus = etats.length ? etats : ETATS;
  return {
    equipes: suivi.equipes.filter((e) => voulus.includes(e.etat)),
    portee: categorie ? (suivi.categories[0]?.titre ?? "") : "Toutes les catégories",
    statuts: voulus.length === ETATS.length ? "tous les statuts" : voulus.map((e) => LIBELLES_ETATS[e]).join(", "),
  };
}

async function exportEquipes(ctx, options) {
  const { equipes, portee, statuts } = await equipesChoisies(ctx, options);
  const lignes = equipes.map((e) => {
    const chef = e.membres.find((m) => m.est_chef);
    return {
      equipe: e.nom,
      categorie: e.categorie.titre,
      chef: chef ? `${chef.nom} ${chef.prenom}` : "",
      membres: e.nombre_membres,
      statut: LIBELLES_ETATS[e.etat],
    };
  });
  const groupes = [{ titre: null, lignes }];
  numeroter(groupes);
  return {
    titre: "Liste des équipes",
    sousTitre: `${portee} · ${statuts} · ${pluriel(lignes.length, "équipe")}`,
    colonnes: [
      { cle: "n", titre: "N°", poids: 5 },
      { cle: "equipe", titre: "Équipe", poids: 28 },
      { cle: "categorie", titre: "Catégorie", poids: 16 },
      { cle: "chef", titre: "Chef d'équipe", poids: 28 },
      { cle: "membres", titre: "Membres", poids: 10 },
      { cle: "statut", titre: "Statut", poids: 13 },
    ],
    groupes,
  };
}

const ligneParticipant = (p, equipe) => ({
  nom: p.nom ?? "",
  prenom: p.prenom ?? "",
  filiere: p.filiere ?? "",
  niveau: p.niveau ?? "",
  equipe: equipe?.nom ?? "Sans équipe",
  categorie: equipe?.categorie.titre ?? "",
  statut: equipe ? LIBELLES_ETATS[equipe.etat] : "",
  matricule: p.matricule ?? "",
  email: p.email ?? "",
  numero: p.numero ?? "",
  hebergement: p.hebergement ? "Oui" : "Non",
});

// Participants inscrits qui ne sont dans aucune équipe.
async function participantsSansEquipe() {
  const db = getSupabaseAdmin();
  const [personnes, membres] = await Promise.all([
    toutLire(
      () => db.from("user").select("id, matricule, nom, prenom, filiere, niveau, email, numero, hebergement").eq("participant", true),
      "lecture des participants"
    ),
    toutLire(() => db.from("membre").select("id, id_user").is("retire_le", null), "lecture des membres"),
  ]);
  const places = new Set(membres.map((m) => m.id_user));
  return personnes.filter((p) => !places.has(p.id)).sort(parNom);
}

async function exportParticipants(ctx, options) {
  const { equipes, portee, statuts } = await equipesChoisies(ctx, options);
  const groupes = equipes
    .filter((e) => e.membres.length)
    .map((e) => ({
      titre: `${e.nom} · ${e.categorie.titre} · ${LIBELLES_ETATS[e.etat]}`,
      lignes: e.membres.map((m) => ligneParticipant(m, e)),
    }));

  // Les personnes sans équipe n'ont ni catégorie ni statut : seulement dans l'export complet.
  if (options.sansEquipe && !options.categorie && categoriesSuivies(ctx) === null) {
    const seuls = await participantsSansEquipe();
    if (seuls.length) groupes.push({ titre: "Sans équipe", lignes: seuls.map((p) => ligneParticipant(p, null)) });
  }

  const finaux = options.parEquipe ? groupes : [{ titre: null, lignes: groupes.flatMap((g) => g.lignes).sort(parNom) }];
  const total = numeroter(finaux);
  const uniques = new Set(finaux.flatMap((g) => g.lignes).map((l) => l.matricule || `${l.nom} ${l.prenom}`)).size;
  return {
    titre: "Liste des participants",
    sousTitre: `${portee} · ${statuts} · ${pluriel(uniques, "participant")}${total > uniques ? ` (${total} inscriptions en équipe)` : ""}`,
    colonnes: [
      { cle: "n", titre: "N°", poids: 5 },
      { cle: "nom", titre: "Nom", poids: 19 },
      { cle: "prenom", titre: "Prénom", poids: 27 },
      { cle: "filiere", titre: "Filière", poids: 14 },
      { cle: "niveau", titre: "Niveau", poids: 10 },
      { cle: "equipe", titre: "Équipe", poids: 25 },
      { cle: "categorie", titre: "Catégorie", tableurSeul: true },
      { cle: "statut", titre: "Statut", tableurSeul: true },
      { cle: "matricule", titre: "Matricule", tableurSeul: true },
      { cle: "email", titre: "E-mail", tableurSeul: true },
      { cle: "numero", titre: "Téléphone", tableurSeul: true },
      { cle: "hebergement", titre: "Hébergement demandé", tableurSeul: true },
    ],
    groupes: finaux,
  };
}

async function exportPersonnel(ctx, { famille }) {
  if (!peutVoirPersonnel(ctx)) {
    throw new HttpError(403, "Seuls les PCO et le comité technique exportent le personnel.", "acces_refuse");
  }
  if (!Object.hasOwn(FAMILLES, famille)) {
    throw new HttpError(400, `La famille doit être : ${Object.keys(FAMILLES).join(", ")}.`, "champ_invalide");
  }
  const choix = FAMILLES[famille];
  const db = getSupabaseAdmin();
  const [roles, categories] = await Promise.all([
    toutLire(
      () => db.from("role_utilisateur").select("id, id_user, role, id_categorie, commission").eq("actif", true).in("role", choix.roles),
      "lecture du personnel"
    ),
    toutLire(() => db.from("categorie").select("id, titre"), "lecture des catégories"),
  ]);
  const personnes = new Map();
  const ids = [...new Set(roles.map((r) => r.id_user))];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db.from("user").select("id, nom, prenom, email, numero").in("id", ids.slice(i, i + 200));
    if (error) throw erreurBase(error, "lecture des personnes");
    for (const u of data ?? []) personnes.set(u.id, u);
  }
  const titreCategorie = new Map(categories.map((c) => [c.id, c.titre]));

  const groupes = choix.roles
    .map((role) => ({
      titre: FONCTIONS[role],
      lignes: roles
        .filter((r) => r.role === role && personnes.has(r.id_user))
        .map((r) => {
          const u = personnes.get(r.id_user);
          return {
            nom: u.nom ?? "",
            prenom: u.prenom ?? "",
            fonction: FONCTIONS[role],
            rattachement: titreCategorie.get(r.id_categorie) ?? COMITES[r.commission] ?? "",
            email: u.email ?? "",
            numero: u.numero ?? "",
          };
        })
        .sort((a, b) => compare(a.rattachement, b.rattachement) || parNom(a, b)),
    }))
    .filter((g) => g.lignes.length);
  const total = numeroter(groupes);
  return {
    titre: choix.titre,
    sousTitre: pluriel(total, "personne"),
    colonnes: [
      { cle: "n", titre: "N°", poids: 5 },
      { cle: "nom", titre: "Nom", poids: 16 },
      { cle: "prenom", titre: "Prénom", poids: 20 },
      { cle: "fonction", titre: "Fonction", poids: 15 },
      { cle: "rattachement", titre: "Catégorie / comité", poids: 16 },
      { cle: "email", titre: "E-mail", poids: 28 },
      { cle: "numero", titre: "Téléphone", poids: 14 },
    ],
    groupes,
  };
}

export async function contenuExport(ctx, contenu, options) {
  if (contenu === "personnel") return exportPersonnel(ctx, options);
  if (contenu === "participants") return exportParticipants(ctx, options);
  return exportEquipes(ctx, options);
}
