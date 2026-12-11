import { creerZip } from "../badges/zip.js";
import { chargerLogos } from "./logos.js";
import { xml, relations, ENTETE_XML, NS_PAQUET, NS_OFFICE } from "./xml.js";

// Document Word (A4 paysage) : logos en en-tête de page, tableau aéré.
// Les largeurs sont en vingtièmes de point, les images en EMU (12700 par point).

const LARGEUR = 15398; // largeur utile
const NS_W =
  `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${NS_OFFICE}" ` +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

function texte(valeur, { gras = false, taille = 10, couleur = "0E1E4A" } = {}) {
  return `<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${gras ? "<w:b/>" : ""}<w:color w:val="${couleur}"/><w:sz w:val="${taille * 2}"/></w:rPr><w:t xml:space="preserve">${xml(valeur)}</w:t></w:r>`;
}

const paragraphe = (contenu, { align = "left", avant = 0, apres = 0 } = {}) =>
  `<w:p><w:pPr><w:spacing w:before="${avant}" w:after="${apres}"/><w:jc w:val="${align}"/></w:pPr>${contenu}</w:p>`;

function cellule(contenu, largeur, { fond, fusion } = {}) {
  return `<w:tc><w:tcPr><w:tcW w:w="${largeur}" w:type="dxa"/>${fusion ? `<w:gridSpan w:val="${fusion}"/>` : ""}${
    fond ? `<w:shd w:val="clear" w:color="auto" w:fill="${fond}"/>` : ""
  }<w:vAlign w:val="center"/></w:tcPr>${contenu}</w:tc>`;
}

function image(id, rid, logo, hauteurPt) {
  const cy = Math.round(hauteurPt * 12700);
  const cx = Math.round((logo.largeur / logo.hauteur) * cy);
  return `<w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Logo ${id}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="Logo ${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

const sansBordure = ["top", "left", "bottom", "right", "insideH", "insideV"].map((c) => `<w:${c} w:val="nil"/>`).join("");

function enTete(logos, titre, sousTitre) {
  const colonnes = [2900, LARGEUR - 5800, 2900];
  const milieu =
    paragraphe(texte(titre, { gras: true, taille: 18 }), { align: "center" }) +
    paragraphe(texte(sousTitre, { couleur: "6A7189" }), { align: "center", avant: 60 });
  return `${ENTETE_XML}<w:hdr ${NS_W}><w:tbl><w:tblPr><w:tblW w:w="${LARGEUR}" w:type="dxa"/><w:tblBorders>${sansBordure}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${colonnes
    .map((c) => `<w:gridCol w:w="${c}"/>`)
    .join("")}</w:tblGrid><w:tr>${cellule(paragraphe(image(1, "rId1", logos.genie, 58)), colonnes[0])}${cellule(milieu, colonnes[1])}${cellule(
    paragraphe(image(2, "rId2", logos.upb, 70), { align: "right" }),
    colonnes[2]
  )}</w:tr></w:tbl><w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="18" w:space="1" w:color="F27D12"/></w:pBdr><w:spacing w:before="0" w:after="160"/></w:pPr></w:p></w:hdr>`;
}

export async function creerDocx({ titre, sousTitre, colonnes, groupes }) {
  const logos = await chargerLogos();
  const visibles = colonnes.filter((c) => !c.tableurSeul);
  const total = visibles.reduce((s, c) => s + c.poids, 0);
  const largeurs = visibles.map((c) => Math.round((c.poids / total) * LARGEUR));

  const ligne = (cellules, { entete = false } = {}) =>
    `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="460"/>${entete ? "<w:tblHeader/>" : ""}</w:trPr>${cellules}</w:tr>`;

  const lignes = [
    ligne(
      visibles.map((c, i) => cellule(paragraphe(texte(c.titre, { gras: true, couleur: "FFFFFF" })), largeurs[i], { fond: "0E1E4A" })).join(""),
      { entete: true }
    ),
  ];
  for (const g of groupes) {
    if (g.titre) {
      lignes.push(ligne(cellule(paragraphe(texte(g.titre, { gras: true })), LARGEUR, { fond: "E0E9FF", fusion: visibles.length })));
    }
    g.lignes.forEach((l, rang) => {
      lignes.push(
        ligne(visibles.map((c, i) => cellule(paragraphe(texte(l[c.cle])), largeurs[i], { fond: rang % 2 ? "F6F8FC" : null })).join(""))
      );
    });
  }

  const bordure = (c) => `<w:${c} w:val="single" w:sz="4" w:space="0" w:color="DBE0ED"/>`;
  const tableau = `<w:tbl><w:tblPr><w:tblW w:w="${LARGEUR}" w:type="dxa"/><w:tblBorders>${["top", "bottom", "insideH"].map(bordure).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="90" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${largeurs
    .map((l) => `<w:gridCol w:w="${l}"/>`)
    .join("")}</w:tblGrid>${lignes.join("")}</w:tbl>`;

  const document = `${ENTETE_XML}<w:document ${NS_W}><w:body>${tableau}<w:p/><w:sectPr><w:headerReference w:type="default" r:id="rId1"/><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="2150" w:right="720" w:bottom="720" w:left="720" w:header="400" w:footer="300" w:gutter="0"/></w:sectPr></w:body></w:document>`;

  const types = `${ENTETE_XML}<Types xmlns="${NS_PAQUET}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>`;

  const fichiers = [
    ["[Content_Types].xml", types],
    ["_rels/.rels", relations([["rId1", "officeDocument", "word/document.xml"]])],
    ["word/document.xml", document],
    ["word/_rels/document.xml.rels", relations([["rId1", "header", "header1.xml"]])],
    ["word/header1.xml", enTete(logos, titre, sousTitre)],
    ["word/_rels/header1.xml.rels", relations([["rId1", "image", "media/genie.png"], ["rId2", "image", "media/upb.png"]])],
  ].map(([nom, contenu]) => ({ nom, donnees: Buffer.from(contenu, "utf8") }));
  fichiers.push({ nom: "word/media/genie.png", donnees: logos.genie.donnees });
  fichiers.push({ nom: "word/media/upb.png", donnees: logos.upb.donnees });
  return creerZip(fichiers);
}
