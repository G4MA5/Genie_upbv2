import { creerZip } from "../badges/zip.js";
import { xml, relations, ENTETE_XML, NS_PAQUET, NS_OFFICE } from "./xml.js";

// Classeur Excel : une feuille, une ligne par personne ou équipe (sans bandeaux,
// pour pouvoir trier et filtrer). Les textes sont écrits comme textes : les
// accents sont conservés et rien n'est interprété comme une formule.

const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

const lettre = (i) => (i < 26 ? String.fromCharCode(65 + i) : lettre(Math.floor(i / 26) - 1) + lettre(i % 26));

const cellule = (ref, valeur, style) =>
  typeof valeur === "number"
    ? `<c r="${ref}" s="${style}"><v>${valeur}</v></c>`
    : `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(valeur)}</t></is></c>`;

const STYLES = `${ENTETE_XML}<styleSheet xmlns="${NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0E1E4A"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf><xf applyAlignment="1"><alignment vertical="center"/></xf></cellXfs></styleSheet>`;

export function creerXlsx({ titre, colonnes, groupes }) {
  const lignes = groupes.flatMap((g) => g.lignes);
  const largeurs = colonnes.map((c) =>
    Math.min(45, lignes.reduce((max, l) => Math.max(max, String(l[c.cle] ?? "").length), c.titre.length) + 3)
  );
  const rangee = (n, valeurs, style) =>
    `<row r="${n}" ht="20" customHeight="1">${valeurs.map((v, i) => cellule(`${lettre(i)}${n}`, v, style)).join("")}</row>`;

  const feuille = `${ENTETE_XML}<worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${largeurs
    .map((l, i) => `<col min="${i + 1}" max="${i + 1}" width="${l}" customWidth="1"/>`)
    .join("")}</cols><sheetData>${rangee(1, colonnes.map((c) => c.titre), 1)}${lignes
    .map((l, k) => rangee(k + 2, colonnes.map((c) => l[c.cle] ?? ""), 2))
    .join("")}</sheetData><autoFilter ref="A1:${lettre(colonnes.length - 1)}${lignes.length + 1}"/></worksheet>`;

  const nomFeuille = titre.replace(/[\\/?*[\]:]/g, " ").slice(0, 31);
  const classeur = `${ENTETE_XML}<workbook xmlns="${NS}" xmlns:r="${NS_OFFICE}"><sheets><sheet name="${xml(nomFeuille)}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const type = (partie, genre) =>
    `<Override PartName="${partie}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${genre}+xml"/>`;
  const types = `${ENTETE_XML}<Types xmlns="${NS_PAQUET}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${type("/xl/workbook.xml", "sheet.main")}${type("/xl/worksheets/sheet1.xml", "worksheet")}${type("/xl/styles.xml", "styles")}</Types>`;

  return creerZip(
    [
      ["[Content_Types].xml", types],
      ["_rels/.rels", relations([["rId1", "officeDocument", "xl/workbook.xml"]])],
      ["xl/workbook.xml", classeur],
      ["xl/_rels/workbook.xml.rels", relations([["rId1", "worksheet", "worksheets/sheet1.xml"], ["rId2", "styles", "styles.xml"]])],
      ["xl/styles.xml", STYLES],
      ["xl/worksheets/sheet1.xml", feuille],
    ].map(([nom, contenu]) => ({ nom, donnees: Buffer.from(contenu, "utf8") }))
  );
}
