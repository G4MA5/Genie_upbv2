import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { chargerLogos } from "./logos.js";

// Tableau aéré en A4 paysage, logos en tête de chaque page.

const PAGE = [841.89, 595.28];
const MARGE = 36;
const NUIT = rgb(0.055, 0.118, 0.29);
const ORANGE = rgb(0.95, 0.49, 0.07);
const GRIS = rgb(0.42, 0.44, 0.54);
const FOND_PAIR = rgb(0.965, 0.973, 0.99);
const FOND_GROUPE = rgb(0.88, 0.915, 1);
const TRAIT = rgb(0.86, 0.88, 0.93);
const TAILLE = 10;
const INTERLIGNE = 13;
const PAS = 8; // marge intérieure des cellules

// Lettres absentes des polices standard du format PDF (les accents français passent).
const PROCHES = { "ɛ": "e", "Ɛ": "E", "ɔ": "o", "Ɔ": "O", "ŋ": "ng", "Ŋ": "Ng", "ɲ": "ny", "Ɲ": "Ny" };

function nettoyeur(police) {
  const connus = new Set(police.getCharacterSet());
  const ok = (c) => connus.has(c.codePointAt(0));
  return (texte) =>
    Array.from(String(texte ?? "").normalize("NFC").replace(/\s+/g, " "))
      .map((c) => {
        if (ok(c)) return c;
        if (PROCHES[c]) return PROCHES[c];
        const base = c.normalize("NFD")[0];
        return ok(base) ? base : "?";
      })
      .join("");
}

function couper(texte, police, taille, largeur) {
  const lignes = [];
  let courante = "";
  for (let mot of texte.split(" ")) {
    const essai = courante ? `${courante} ${mot}` : mot;
    if (police.widthOfTextAtSize(essai, taille) <= largeur) {
      courante = essai;
      continue;
    }
    if (courante) lignes.push(courante);
    // Mot plus large que la colonne (adresse e-mail) : coupé au caractère.
    while (police.widthOfTextAtSize(mot, taille) > largeur && mot.length > 1) {
      let fin = mot.length - 1;
      while (fin > 1 && police.widthOfTextAtSize(mot.slice(0, fin), taille) > largeur) fin -= 1;
      lignes.push(mot.slice(0, fin));
      mot = mot.slice(fin);
    }
    courante = mot;
  }
  lignes.push(courante);
  return lignes;
}

export async function creerPdfTableau({ titre, sousTitre, colonnes, groupes }) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`GENIE UPB 2026 - ${titre}`);
  const [normal, gras] = await Promise.all([
    pdf.embedFont(StandardFonts.Helvetica),
    pdf.embedFont(StandardFonts.HelveticaBold),
  ]);
  const net = nettoyeur(normal);
  const logos = await chargerLogos();
  const genie = await pdf.embedPng(logos.genie.donnees);
  const upb = await pdf.embedPng(logos.upb.donnees);

  const visibles = colonnes.filter((c) => !c.tableurSeul);
  const largeurUtile = PAGE[0] - 2 * MARGE;
  const total = visibles.reduce((s, c) => s + c.poids, 0);
  const largeurs = visibles.map((c) => (c.poids / total) * largeurUtile);

  let page;
  let y;

  const centrer = (texte, police, taille, yy, couleur) => {
    const x = (PAGE[0] - police.widthOfTextAtSize(texte, taille)) / 2;
    page.drawText(texte, { x, y: yy, size: taille, font: police, color: couleur });
  };

  const entete = () => {
    page = pdf.addPage(PAGE);
    const haut = PAGE[1] - 24;
    const hG = 62;
    const hU = 74;
    page.drawImage(genie, { x: MARGE, y: haut - hG - 6, width: (genie.width / genie.height) * hG, height: hG });
    const lU = (upb.width / upb.height) * hU;
    page.drawImage(upb, { x: PAGE[0] - MARGE - lU, y: haut - hU, width: lU, height: hU });
    centrer(net(titre), gras, 19, haut - 32, NUIT);
    centrer(net(sousTitre), normal, 10, haut - 50, GRIS);
    y = haut - hU - 14;
    page.drawRectangle({ x: MARGE, y, width: largeurUtile, height: 2, color: ORANGE });
    y -= 10;

    // En-têtes de colonnes, répétés sur chaque page.
    page.drawRectangle({ x: MARGE, y: y - 26, width: largeurUtile, height: 26, color: NUIT });
    let x = MARGE;
    visibles.forEach((c, i) => {
      page.drawText(net(c.titre), { x: x + PAS, y: y - 17, size: TAILLE, font: gras, color: rgb(1, 1, 1) });
      x += largeurs[i];
    });
    y -= 26;
  };

  const bandeau = (texte) => {
    page.drawRectangle({ x: MARGE, y: y - 22, width: largeurUtile, height: 22, color: FOND_GROUPE });
    const [premiere] = couper(net(texte), gras, TAILLE, largeurUtile - 2 * PAS);
    page.drawText(premiere, { x: MARGE + PAS, y: y - 15, size: TAILLE, font: gras, color: NUIT });
    y -= 22;
  };

  const bas = MARGE + 6;
  entete();
  for (const groupe of groupes) {
    if (groupe.titre) {
      // Un bandeau d'équipe n'est jamais seul en bas de page.
      if (y - 22 - 28 < bas) entete();
      bandeau(groupe.titre);
    }
    for (let rang = 0; rang < groupe.lignes.length; rang++) {
      const ligne = groupe.lignes[rang];
      const cellules = visibles.map((c, i) => couper(net(ligne[c.cle]), normal, TAILLE, largeurs[i] - 2 * PAS));
      const hauteur = Math.max(...cellules.map((c) => c.length)) * INTERLIGNE + 13;
      if (y - hauteur < bas) {
        entete();
        if (groupe.titre) bandeau(`${groupe.titre} (suite)`);
      }
      if (rang % 2 === 1) {
        page.drawRectangle({ x: MARGE, y: y - hauteur, width: largeurUtile, height: hauteur, color: FOND_PAIR });
      }
      let x = MARGE;
      cellules.forEach((textes, i) => {
        textes.forEach((t, k) => {
          page.drawText(t, { x: x + PAS, y: y - 16 - k * INTERLIGNE, size: TAILLE, font: normal, color: NUIT });
        });
        x += largeurs[i];
      });
      y -= hauteur;
      page.drawLine({ start: { x: MARGE, y }, end: { x: MARGE + largeurUtile, y }, thickness: 0.5, color: TRAIT });
    }
  }

  const pages = pdf.getPages();
  const date = new Date().toLocaleDateString("fr-FR", { timeZone: "Africa/Abidjan" });
  pages.forEach((p, i) => {
    const texte = `Génie UPB 2026 · exporté le ${date} · page ${i + 1} sur ${pages.length}`;
    const x = PAGE[0] - MARGE - normal.widthOfTextAtSize(texte, 8);
    p.drawText(texte, { x, y: 22, size: 8, font: normal, color: GRIS });
  });
  return Buffer.from(await pdf.save());
}
