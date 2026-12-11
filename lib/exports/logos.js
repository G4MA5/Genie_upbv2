import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

// Logos des exports : GÉNIE UPB à gauche, université à droite.
let cache = null;

export async function chargerLogos() {
  if (!cache) {
    const lire = async (nom) => {
      const donnees = await readFile(path.join(process.cwd(), "assets", "logos", nom));
      const { width, height } = await sharp(donnees).metadata();
      return { donnees, largeur: width, hauteur: height };
    };
    cache = { genie: await lire("genie.png"), upb: await lire("upb.png") };
  }
  return cache;
}
