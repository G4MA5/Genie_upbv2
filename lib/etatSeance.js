// État d'une séance de formation. Le début et la fin se décident à la main :
// le formateur ou un responsable démarre la séance, puis la clôture.
//
// Statut enregistré (colonne seance.statut) : prevue, en_cours, cloturee, annulee.
// État affiché (etat), déduit du statut et de l'heure d'Abidjan (UTC+0) :
//
//   a_venir        prévue, pas encore démarrée, l'heure de fin n'est pas passée
//   non_demarree   prévue, jamais démarrée, et l'heure de fin est passée
//   en_cours       démarrée à la main, l'heure de fin n'est pas passée
//   terminee       démarrée, l'heure de fin est passée (sans heure de fin : fin de journée)
//   cloturee       close à la main
//   annulee        annulée (motif enregistré)
//
// Seule une séance démarrée reçoit des scans de présence. Une séance jamais démarrée
// n'entre pas dans l'assiduité : personne n'a pu y être scanné.

function instantFin(seance) {
  const h = seance.heure_fin ? String(seance.heure_fin).slice(0, 8) : "23:59:59";
  return new Date(`${seance.date_seance}T${h.length === 5 ? `${h}:00` : h}Z`);
}

export function etatSeance(seance, maintenant = new Date()) {
  if (seance.statut === "annulee") return "annulee";
  if (seance.statut === "cloturee") return "cloturee";
  const finie = instantFin(seance) <= maintenant;
  if (seance.statut === "en_cours") return finie ? "terminee" : "en_cours";
  return finie ? "non_demarree" : "a_venir";
}

// Une séance compte dans l'assiduité quand elle a été démarrée puis terminée ou clôturée.
export const compteDansAssiduite = (seance, maintenant = new Date()) =>
  ["terminee", "cloturee"].includes(etatSeance(seance, maintenant));

// Seule une séance démarrée (et ni clôturée ni annulée) reçoit des scans de présence.
export const accepteDesScans = (seance) => seance.statut === "en_cours";

// On peut attribuer un poste de présence tant que la séance n'est ni annulée ni clôturée.
export const ouverteAuxPostes = (seance) => seance.statut !== "annulee" && seance.statut !== "cloturee";
