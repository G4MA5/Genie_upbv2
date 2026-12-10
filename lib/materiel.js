import QRCode from "qrcode";
import { getSupabaseAdmin } from "./supabaseServer.js";
import { HttpError, erreurBase } from "./errors.js";
import { exiger, peutGererMateriel, peutVoirMateriel } from "./permissions.js";
import { valideEntier, valideTexte } from "./validation.js";
import { monPoste } from "./scanPostes.js";
import { etatEquipe } from "./suivi.js";
import { accepte, deja, refuse, heure, jetonValide, chercherBadge } from "./scans.js";

// Matériel : le comité technique enregistre les types d'éléments qui ont un QR
// (un QR par type : kit, t-shirt...). Seul le chef d'équipe reçoit du matériel,
// et seul son badge est scanné. La quantité remise n'est pas saisie : un
// exemplaire par équipe (quantite_par = equipe, le kit) ou autant que de
// membres (quantite_par = membre, le t-shirt). Le stock de départ est saisi à
// l'enregistrement du type ; chaque remise le diminue, chaque retour en bon état
// le rétablit. Un retour défectueux ne revient pas en stock : il est compté et
// peut être remplacé. Voir docs/api-scan.md.

const db = () => getSupabaseAdmin();

const QUANTITES = ["equipe", "membre"];
const ETATS_RETOUR = ["bon", "defectueux"];

function invalide(nom) {
  return new HttpError(400, `Le champ « ${nom} » est invalide.`, "champ_invalide");
}

// Stock disponible = stock de départ - remis + rendus en bon état. Un retour
// défectueux ne revient pas en stock. null si le stock n'est pas suivi (type
// enregistré avant le suivi du stock).
function calculerStock(ligne) {
  const initial = ligne?.stock_initial ?? null;
  const remis = Number(ligne?.remis ?? 0);
  const rendusBon = Number(ligne?.rendus_bon ?? 0);
  const rendusDefectueux = Number(ligne?.rendus_defectueux ?? 0);
  return {
    stock_initial: initial,
    sorti: remis - rendusBon - rendusDefectueux,
    stock_disponible: initial === null ? null : initial - remis + rendusBon,
  };
}

// ---------------------------------------------------------------------
// Types de matériel (comité technique)
// ---------------------------------------------------------------------

// Corps : { nom, stock_initial, description?, id_categorie?, quantite_par: "equipe" | "membre" }
// stock_initial : nombre d'exemplaires disponibles au départ (obligatoire, 0 ou plus).
// id_categorie : si renseigné, seules les équipes de cette catégorie le reçoivent.
export async function creerType(ctx, corps = {}) {
  exiger(peutGererMateriel(ctx), "Seul le comité technique enregistre le matériel.");
  const nom = valideTexte(corps.nom, "nom", { max: 100 });
  const stockInitial = valideEntier(corps.stock_initial, "stock_initial", { min: 0, max: 1_000_000 });
  const description = corps.description ? valideTexte(corps.description, "description", { max: 500 }) : null;
  const quantitePar = corps.quantite_par ?? "equipe";
  if (!QUANTITES.includes(quantitePar)) throw invalide("quantite_par");

  const base = db();
  let idCategorie = null;
  if (corps.id_categorie !== undefined && corps.id_categorie !== null) {
    idCategorie = valideEntier(corps.id_categorie, "id_categorie");
    const { data, error } = await base.from("categorie").select("id").eq("id", idCategorie).limit(1);
    if (error) throw erreurBase(error, "lecture des catégories");
    if (!data?.length) throw new HttpError(404, "Catégorie introuvable.", "categorie_introuvable");
  }

  const { data, error } = await base
    .from("materiel_type")
    .insert({
      nom,
      description,
      id_categorie: idCategorie,
      quantite_par: quantitePar,
      stock_initial: stockInitial,
      cree_par: ctx.user.id,
    })
    .select("id, nom, description, id_categorie, quantite_par, stock_initial, actif")
    .single();
  if (error) {
    if (error.code === "23505") {
      throw new HttpError(409, "Ce type de matériel existe déjà.", "type_existant");
    }
    throw erreurBase(error, "enregistrement du type de matériel");
  }
  return { status: "ok", message: "Type de matériel enregistré.", type: data };
}

export async function listerTypes(ctx) {
  exiger(peutVoirMateriel(ctx), "Vous n'avez pas accès au matériel.");
  const base = db();
  const { data, error } = await base
    .from("materiel_type")
    .select("id, nom, description, id_categorie, quantite_par, stock_initial, actif, cree_le")
    .order("nom", { ascending: true })
    .limit(1000);
  if (error) throw erreurBase(error, "lecture des types de matériel");

  const { data: defectueux, error: errDef } = await base
    .from("materiel_defectueux")
    .select("id_type, defectueux, remplaces, a_remplacer")
    .limit(1000);
  if (errDef) throw erreurBase(errDef, "lecture des défectueux");
  const parType = new Map((defectueux ?? []).map((d) => [d.id_type, d]));

  const { data: stocks, error: errStock } = await base
    .from("materiel_stock")
    .select("id_type, stock_initial, remis, rendus_bon, rendus_defectueux")
    .limit(1000);
  if (errStock) throw erreurBase(errStock, "lecture du stock");
  const stockParType = new Map((stocks ?? []).map((l) => [l.id_type, l]));

  return {
    status: "ok",
    types: (data ?? []).map((t) => ({
      ...t,
      ...calculerStock(stockParType.get(t.id) ?? { stock_initial: t.stock_initial }),
      defectueux: Number(parType.get(t.id)?.defectueux ?? 0),
      a_remplacer: Number(parType.get(t.id)?.a_remplacer ?? 0),
    })),
  };
}

async function lireType(id) {
  const { data, error } = await db()
    .from("materiel_type")
    .select("id, nom, jeton, actif")
    .eq("id", id)
    .limit(1);
  if (error) throw erreurBase(error, "lecture du type de matériel");
  if (!data?.length) throw new HttpError(404, "Type de matériel introuvable.", "type_introuvable");
  return data[0];
}

export async function definirActifType(ctx, id, actif) {
  exiger(peutGererMateriel(ctx), "Seul le comité technique gère le matériel.");
  const type = await lireType(id);
  if (type.actif === actif) {
    throw new HttpError(409, actif ? "Ce type est déjà actif." : "Ce type est déjà désactivé.", "statut_invalide");
  }
  const { error } = await db().from("materiel_type").update({ actif }).eq("id", id);
  if (error) throw erreurBase(error, "mise à jour du type de matériel");
  return { status: "ok", message: actif ? "Type réactivé." : "Type désactivé." };
}

// Corps : { stock_initial }. Fixe le stock de départ (par exemple après un
// réapprovisionnement). Il ne peut pas être inférieur à ce qui est déjà sorti
// et non rendu en bon état.
export async function definirStockType(ctx, id, corps = {}) {
  exiger(peutGererMateriel(ctx), "Seul le comité technique gère le matériel.");
  const stockInitial = valideEntier(corps.stock_initial, "stock_initial", { min: 0, max: 1_000_000 });
  await lireType(id);

  const base = db();
  const { data, error } = await base
    .from("materiel_stock")
    .select("id_type, stock_initial, remis, rendus_bon, rendus_defectueux")
    .eq("id_type", id)
    .limit(1);
  if (error) throw erreurBase(error, "lecture du stock");
  const minimum = Number(data?.[0]?.remis ?? 0) - Number(data?.[0]?.rendus_bon ?? 0);
  if (stockInitial < minimum) {
    throw new HttpError(
      409,
      `Le stock de départ ne peut pas être inférieur à ${minimum} : c'est ce qui est déjà sorti et non rendu en bon état.`,
      "stock_insuffisant"
    );
  }

  const { error: errMaj } = await base.from("materiel_type").update({ stock_initial: stockInitial }).eq("id", id);
  if (errMaj) throw erreurBase(errMaj, "mise à jour du stock");
  return {
    status: "ok",
    message: "Stock mis à jour.",
    ...calculerStock({ ...(data?.[0] ?? {}), stock_initial: stockInitial }),
  };
}

// Image PNG du QR du type (à imprimer et coller sur le matériel).
export async function imageQrType(ctx, id) {
  exiger(peutGererMateriel(ctx), "Seul le comité technique imprime les QR du matériel.");
  const type = await lireType(id);
  const contenu = await QRCode.toBuffer(type.jeton, {
    type: "png",
    width: 800,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#1a1a1a", light: "#ffffff" },
  });
  const nomFichier = `qr-${type.nom.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || type.id}.png`;
  return { contenu, nom: nomFichier };
}

// ---------------------------------------------------------------------
// Bilan et défectueux (Logistique, comité technique, PCO)
// ---------------------------------------------------------------------

// Sans id_type : le décompte par type. Avec id_type : le détail par équipe.
export async function bilanMateriel(ctx, { idType } = {}) {
  exiger(peutVoirMateriel(ctx), "Vous n'avez pas accès au matériel.");
  const base = db();

  const { data: types, error } = await base
    .from("materiel_defectueux")
    .select("id_type, nom, defectueux, remplaces, a_remplacer")
    .order("nom", { ascending: true })
    .limit(1000);
  if (error) throw erreurBase(error, "lecture du bilan");

  const { data: stocks, error: errStock } = await base
    .from("materiel_stock")
    .select("id_type, stock_initial, remis, rendus_bon, rendus_defectueux")
    .limit(1000);
  if (errStock) throw erreurBase(errStock, "lecture du stock");
  const stockParType = new Map((stocks ?? []).map((l) => [l.id_type, l]));

  const reponse = {
    status: "ok",
    types: (types ?? []).map((t) => ({
      id_type: t.id_type,
      nom: t.nom,
      defectueux: Number(t.defectueux),
      remplaces: Number(t.remplaces),
      a_remplacer: Number(t.a_remplacer),
      ...calculerStock(stockParType.get(t.id_type)),
    })),
  };
  if (idType === undefined) return reponse;

  const id = valideEntier(idType, "id_type");
  const { data: lignes, error: errLignes } = await base
    .from("materiel_bilan")
    .select("id_equipe, remis, remplaces, rendus_bon, rendus_defectueux")
    .eq("id_type", id)
    .limit(5000);
  if (errLignes) throw erreurBase(errLignes, "lecture du bilan par équipe");

  const ids = [...new Set((lignes ?? []).map((l) => l.id_equipe))];
  const noms = new Map();
  if (ids.length) {
    const { data: equipes, error: errEquipes } = await base.from("equipe").select("id, nom_equipe").in("id", ids);
    if (errEquipes) throw erreurBase(errEquipes, "lecture des équipes");
    for (const e of equipes ?? []) noms.set(e.id, e.nom_equipe);
  }
  reponse.equipes = (lignes ?? []).map((l) => ({
    id_equipe: l.id_equipe,
    nom_equipe: noms.get(l.id_equipe) ?? null,
    remis: Number(l.remis),
    remplaces: Number(l.remplaces),
    rendus_bon: Number(l.rendus_bon),
    rendus_defectueux: Number(l.rendus_defectueux),
  }));
  return reponse;
}

// ---------------------------------------------------------------------
// Scan du matériel
// ---------------------------------------------------------------------

async function nombreMembres(base, idEquipe) {
  const { count, error } = await base
    .from("membre")
    .select("id", { count: "exact", head: true })
    .eq("id_equipe", idEquipe)
    .is("retire_le", null);
  if (error) throw erreurBase(error, "lecture des membres");
  return count ?? 0;
}

// Corps : { sens: "remise" | "retour", jeton_badge, jeton_type, etat? }
//   jeton_badge : QR du badge du chef d'équipe.
//   jeton_type  : QR du type de matériel.
//   etat        : "bon" | "defectueux", obligatoire pour un retour.
// Après un retour défectueux, la réponse propose un remplacement : le front le
// confirme en renvoyant une remise avec les mêmes jetons.
export async function scannerMateriel(ctx, corps = {}) {
  const mon = await monPoste(ctx);
  if (!mon.poste) throw new HttpError(403, mon.message, mon.code);
  if (mon.poste.type_poste !== "materiel") {
    throw new HttpError(403, "Votre poste actuel n'est pas un poste Matériel.", "mauvais_poste");
  }
  const plage = mon.poste;

  const sens = corps.sens;
  if (sens !== "remise" && sens !== "retour") throw invalide("sens");
  let etat = null;
  if (sens === "retour") {
    etat = corps.etat;
    if (!ETATS_RETOUR.includes(etat)) throw invalide("etat");
  }
  const commun = { poste: "materiel", sens };

  const jetonBadge = jetonValide(corps.jeton_badge);
  const jetonType = jetonValide(corps.jeton_type);
  if (!jetonBadge) return refuse("Badge non reconnu.", { ...commun, code: "badge_inconnu" });
  if (!jetonType) return refuse("Élément non reconnu.", { ...commun, code: "type_inconnu" });

  const base = db();
  const trouve = await chercherBadge(base, jetonBadge);
  if (!trouve) return refuse("Badge non reconnu.", { ...commun, code: "badge_inconnu" });
  const { badge, personne } = trouve;
  commun.personne = personne;
  if (!badge.actif) return refuse("Badge désactivé.", { ...commun, code: "badge_desactive" });

  // Seul le chef d'équipe reçoit du matériel.
  const { data: equipes, error: errEquipe } = badge.id_user
    ? await base.from("equipe").select("*").eq("id_chef", badge.id_user).limit(1)
    : { data: [], error: null };
  if (errEquipe) throw erreurBase(errEquipe, "lecture de l'équipe");
  const equipe = equipes?.[0];
  if (!equipe) {
    return refuse("Seul le chef d'équipe reçoit le matériel.", { ...commun, code: "pas_chef" });
  }
  commun.equipe = { id: equipe.id, nom: equipe.nom_equipe };
  if (etatEquipe(equipe) !== "validee") {
    return refuse("L'équipe n'est pas validée.", { ...commun, code: "equipe_non_validee" });
  }

  const { data: types, error: errType } = await base
    .from("materiel_type")
    .select("id, nom, id_categorie, quantite_par, stock_initial, actif")
    .eq("jeton", jetonType)
    .limit(1);
  if (errType) throw erreurBase(errType, "lecture du type de matériel");
  const type = types?.[0];
  if (!type) return refuse("Élément non reconnu.", { ...commun, code: "type_inconnu" });
  commun.element = type.nom;
  if (!type.actif) return refuse("Cet élément est désactivé.", { ...commun, code: "type_desactive" });

  if (type.id_categorie) {
    const { data: concours, error: errConcours } = await base
      .from("concours")
      .select("id_categorie")
      .eq("id", equipe.id_concours)
      .limit(1);
    if (errConcours) throw erreurBase(errConcours, "lecture du concours");
    if (concours?.[0]?.id_categorie !== type.id_categorie) {
      return refuse("Ce matériel est réservé à une autre catégorie.", { ...commun, code: "autre_categorie" });
    }
  }

  const { data: mouvements, error: errMouvements } = await base
    .from("materiel_mouvement")
    .select("sens, etat, remplacement, quantite, date_heure")
    .eq("id_type", type.id)
    .eq("id_equipe", equipe.id)
    .order("date_heure", { ascending: true })
    .limit(1000);
  if (errMouvements) throw erreurBase(errMouvements, "lecture des mouvements");
  const somme = (filtre) => (mouvements ?? []).filter(filtre).reduce((s, m) => s + m.quantite, 0);
  const initiale = (mouvements ?? []).find((m) => m.sens === "remise" && !m.remplacement);
  const remis = somme((m) => m.sens === "remise");
  const remplaces = somme((m) => m.sens === "remise" && m.remplacement);
  const rendus = somme((m) => m.sens === "retour");
  const rendusDefectueux = somme((m) => m.sens === "retour" && m.etat === "defectueux");

  // Stock disponible du type, tous équipes confondues. null : stock non suivi.
  const stockDisponible = async () => {
    if (type.stock_initial === null || type.stock_initial === undefined) return null;
    const { data: lignes, error: errStock } = await base
      .from("materiel_stock")
      .select("stock_initial, remis, rendus_bon, rendus_defectueux")
      .eq("id_type", type.id)
      .limit(1);
    if (errStock) throw erreurBase(errStock, "lecture du stock");
    return calculerStock(lignes?.[0]).stock_disponible;
  };
  const refuserSiStockInsuffisant = async (quantite) => {
    const disponible = await stockDisponible();
    if (disponible === null || disponible >= quantite) return null;
    return refuse(
      disponible <= 0
        ? `Stock épuisé : plus aucun ${type.nom} disponible.`
        : `Stock insuffisant : ${disponible} ${type.nom} disponible(s), ${quantite} nécessaire(s).`,
      { ...commun, code: "stock_insuffisant", stock_disponible: disponible }
    );
  };

  const ecrire = async (quantite, remplacement) => {
    const { error } = await base.from("materiel_mouvement").insert({
      id_type: type.id,
      id_equipe: equipe.id,
      id_chef: badge.id_user,
      sens,
      etat,
      remplacement,
      quantite,
      id_scanneur: ctx.user.id,
      id_planning: plage.id,
    });
    if (error) throw error;
  };

  if (sens === "remise") {
    if (!initiale) {
      const quantite = type.quantite_par === "membre" ? await nombreMembres(base, equipe.id) : 1;
      if (quantite < 1) {
        return refuse("Cette équipe n'a aucun membre enregistré.", { ...commun, code: "equipe_vide" });
      }
      const manque = await refuserSiStockInsuffisant(quantite);
      if (manque) return manque;
      try {
        await ecrire(quantite, false);
      } catch (e) {
        if (e.code === "23505") return deja("Déjà remis à cette équipe.", { ...commun, code: "deja_remis" });
        throw erreurBase(e, "enregistrement de la remise");
      }
      return accepte(
        type.quantite_par === "membre"
          ? `${type.nom} remis : ${quantite} pour l'équipe ${equipe.nom_equipe}.`
          : `${type.nom} remis à l'équipe ${equipe.nom_equipe}.`,
        { ...commun, quantite, remplacement: false }
      );
    }
    // Une seule remise par type et par équipe, sauf remplacement d'un défectueux rendu.
    if (rendusDefectueux - remplaces > 0) {
      const manque = await refuserSiStockInsuffisant(1);
      if (manque) return manque;
      try {
        await ecrire(1, true);
      } catch (e) {
        throw erreurBase(e, "enregistrement du remplacement");
      }
      return accepte(`Remplacement remis : ${type.nom}.`, { ...commun, quantite: 1, remplacement: true });
    }
    return deja(`Déjà remis à cette équipe à ${heure(initiale.date_heure)}.`, { ...commun, code: "deja_remis" });
  }

  // Retour
  if (!initiale) {
    return deja("Cette équipe n'a rien reçu de ce type.", { ...commun, code: "non_remis" });
  }
  if (rendus >= remis) {
    return deja("Tout a déjà été rendu.", { ...commun, code: "tout_rendu" });
  }
  try {
    await ecrire(1, false);
  } catch (e) {
    throw erreurBase(e, "enregistrement du retour");
  }
  if (etat === "bon") return accepte("Retour enregistré.", { ...commun, quantite: 1 });

  const { data: bilan, error: errBilan } = await base
    .from("materiel_defectueux")
    .select("defectueux, a_remplacer")
    .eq("id_type", type.id)
    .limit(1);
  if (errBilan) throw erreurBase(errBilan, "lecture du décompte des défectueux");
  return accepte("Retour défectueux enregistré. Remettre un autre élément du même type à cette équipe ?", {
    ...commun,
    quantite: 1,
    remplacement_possible: true,
    defectueux_total: Number(bilan?.[0]?.defectueux ?? 0),
  });
}
