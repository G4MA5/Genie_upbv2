// Texte sûr dans un fichier XML (Word, Excel) : les accents sont gardés tels quels (UTF-8).
export function xml(valeur) {
  return String(valeur ?? "")
    .replace(/[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export const ENTETE_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
export const NS_PAQUET = "http://schemas.openxmlformats.org/package/2006";
export const NS_OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

export const relations = (liste) =>
  `${ENTETE_XML}<Relationships xmlns="${NS_PAQUET}/relationships">${liste
    .map(([id, type, cible]) => `<Relationship Id="${id}" Type="${NS_OFFICE}/${type}" Target="${cible}"/>`)
    .join("")}</Relationships>`;
