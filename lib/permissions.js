import { HttpError } from "./errors.js";

// Droits de chaque rôle. Ils sont définis ICI (pas dans la base) : modifier
// un droit ne demande aucune migration. Voir docs/badges-attribution.md.
//
// ctx est le résultat de contexteUtilisateur() : { user, roles }.

export function aRole(ctx, ...noms) {
  return ctx.roles.some((r) => noms.includes(r.role));
}

// Comité technique (inclut le responsable de la commission Technique).
export const estSuperUser = (ctx) => aRole(ctx, "super_user");
export const estPco = (ctx) => aRole(ctx, "pco");

export const estRespLogistique = (ctx) =>
  ctx.roles.some((r) => r.role === "resp_commission" && r.commission === "logistique");

// Dans chaque comité, deux personnes au maximum peuvent modifier (colonne
// role_utilisateur.peut_modifier, limite imposée par la base). Les autres
// membres consultent. Le comité technique peut toujours modifier.
const modifie = (ctx, filtre) => estSuperUser(ctx) || ctx.roles.some((r) => r.peut_modifier && filtre(r));

// Seul le comité technique désigne les personnes qui peuvent modifier.
export const peutAttribuerModification = (ctx) => estSuperUser(ctx);

// Catégories dont la personne peut modifier les équipes (état, validation) :
// null = toutes, sinon la liste.
export function categoriesModifiables(ctx) {
  if (modifie(ctx, (r) => r.role === "pco")) return null;
  return [
    ...new Set(
      ctx.roles
        .filter((r) => r.role === "resp_categorie" && r.peut_modifier && r.id_categorie)
        .map((r) => r.id_categorie)
    ),
  ];
}

export function peutModifierCategorie(ctx, idCategorie) {
  const liste = categoriesModifiables(ctx);
  return liste === null || liste.includes(idCategorie);
}

// Ce que la personne a le droit de voir en matière de badges :
//   tous        tous les badges, tous types (PCO, comité technique)
//   benevoles   badges des bénévoles (PCO, comité technique, resp. Logistique)
export function portee(ctx) {
  const tous = estSuperUser(ctx) || estPco(ctx);
  return { tous, benevoles: tous || estRespLogistique(ctx) };
}

// Catégories dont la personne peut suivre les équipes : null = toutes (PCO,
// comité technique), sinon la liste de ses catégories de responsable.
export function categoriesSuivies(ctx) {
  if (estSuperUser(ctx) || estPco(ctx)) return null;
  return [
    ...new Set(
      ctx.roles.filter((r) => r.role === "resp_categorie" && r.id_categorie).map((r) => r.id_categorie)
    ),
  ];
}

// Comités Communication et Sécurité : consultation seulement du calendrier des
// formations (aucune modification, pas de liste de présence) et du nombre de
// personnes sur le site.
const aCommission = (ctx, ...noms) =>
  ctx.roles.some((r) => r.role === "resp_commission" && noms.includes(r.commission));

// Catégories dont la personne peut voir les formations : null = toutes.
export function categoriesFormations(ctx) {
  return aCommission(ctx, "communication", "securite") ? null : categoriesSuivies(ctx);
}

// Hébergement : consulté par les PCO, le comité technique et le comité Sécurité ;
// enregistré par ceux d'entre eux qui ont le droit de modifier.
export const peutVoirHebergement = (ctx) => estSuperUser(ctx) || estPco(ctx) || aCommission(ctx, "securite", "technique");
export const peutPointerHebergement = (ctx) =>
  modifie(ctx, (r) => r.role === "pco" || (r.role === "resp_commission" && ["securite", "technique"].includes(r.commission)));

// Seul le comité technique désactive et réémet les badges.
export const peutDesactiver = (ctx) => estSuperUser(ctx);

// Le personnel est consulté par les PCO et le comité technique ; il n'est créé,
// retiré ou réactivé que par ceux qui ont le droit de modifier.
export const peutVoirPersonnel = (ctx) => estSuperUser(ctx) || estPco(ctx);
export const peutCreerPersonnel = (ctx) => modifie(ctx, (r) => r.role === "pco");

// Candidatures de bénévoles : seuls les PCO et le comité technique les voient et
// les décident (rencontre, accepter, refuser). Un PCO doit avoir le droit de
// modifier ; le comité technique l'a toujours. La Logistique ne voit pas les
// candidatures : elle ne répartit que les bénévoles déjà acceptés.
export const peutVoirDemandesBenevoles = (ctx) => estSuperUser(ctx) || estPco(ctx);
export const peutDeciderBenevoles = (ctx) => modifie(ctx, (r) => r.role === "pco");

// Bénévoles acceptés : les voir = PCO, comité technique, responsable Logistique ;
// les répartir (rôles et rattachement) = Logistique qui a le droit de modifier,
// ou le comité technique.
export const peutVoirBenevoles = (ctx) => estSuperUser(ctx) || estPco(ctx) || estRespLogistique(ctx);
export const peutRepartirBenevoles = (ctx) =>
  modifie(ctx, (r) => r.role === "resp_commission" && r.commission === "logistique");

// Postes de scan et plannings : attribués par le comité technique, consultés
// aussi par les PCO.
export const peutGererPostes = (ctx) => estSuperUser(ctx);
export const peutVoirPostes = (ctx) => estSuperUser(ctx) || estPco(ctx);

// Matériel : le comité technique enregistre les types à QR ; la Logistique, le
// comité technique et les PCO consultent les types, le bilan et les défectueux.
export const peutGererMateriel = (ctx) => estSuperUser(ctx);
export const peutVoirMateriel = (ctx) => estSuperUser(ctx) || estPco(ctx) || estRespLogistique(ctx);

export function exiger(condition, message = "Vous n'avez pas le droit d'effectuer cette action.") {
  if (!condition) throw new HttpError(403, message, "acces_refuse");
}

// Ce que la personne connectée peut faire, à destination du front (pour
// afficher ou cacher les écrans d'administration). Ce n'est qu'une aide
// d'affichage : chaque route recontrôle les droits côté serveur.
export function droits(ctx) {
  const p = portee(ctx);
  return {
    roles: ctx.roles.map((r) => ({
      role: r.role,
      id_categorie: r.id_categorie ?? null,
      commission: r.commission ?? null,
      peut_modifier: r.role === "super_user" || r.peut_modifier === true,
    })),
    comite_technique: estSuperUser(ctx),
    pco: estPco(ctx),
    resp_logistique: estRespLogistique(ctx),
    personnel_creer: peutCreerPersonnel(ctx),
    personnel_gerer: peutVoirPersonnel(ctx),
    personnel_modifier: peutCreerPersonnel(ctx),
    attribuer_modification: peutAttribuerModification(ctx),
    creer_comite_technique: estSuperUser(ctx),
    badges_voir_tous: p.tous,
    badges_voir_benevoles: p.benevoles,
    badges_telecharger: p.benevoles,
    badges_desactiver: peutDesactiver(ctx),
    badges_reemettre: peutDesactiver(ctx),
    benevoles_voir_demandes: peutVoirDemandesBenevoles(ctx),
    benevoles_decider: peutDeciderBenevoles(ctx),
    benevoles_voir: peutVoirBenevoles(ctx),
    benevoles_repartir: peutRepartirBenevoles(ctx),
    scan_postes_voir: peutVoirPostes(ctx),
    scan_postes_gerer: peutGererPostes(ctx),
    formations_voir: categoriesFormations(ctx)?.length !== 0,
    formations_presences: categoriesSuivies(ctx)?.length !== 0,
    formations_creer: categoriesModifiables(ctx)?.length !== 0,
    materiel_voir: peutVoirMateriel(ctx),
    materiel_gerer: peutGererMateriel(ctx),
    equipes_suivre: categoriesSuivies(ctx)?.length !== 0,
    presences_voir: estSuperUser(ctx),
    hebergement_voir: peutVoirHebergement(ctx),
    affluence_voir: aRole(ctx, "super_user", "pco", "resp_categorie", "resp_commission"),
    categories_suivies: categoriesSuivies(ctx), // null = toutes les catégories
    equipes_modifier: categoriesModifiables(ctx)?.length !== 0,
    categories_modifiables: categoriesModifiables(ctx), // null = toutes
  };
}
