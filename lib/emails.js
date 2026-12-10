// Modèles d'e-mails. Chaque fonction renvoie { sujet, texte, html }.
//
// Tous les e-mails de GENIE UPB partagent le même gabarit : bandeau bleu
// « GÉNIE UPB · 3ᵉ ÉDITION », carte blanche, bouton bleu nuit et pied de page
// UPB. C'est le même que celui du backend FastAPI
// (inscriptions-equipes/app/services/email.py, fonction _gabarit) : toute
// modification du design doit être faite aux deux endroits.

function echapper(valeur) {
  return String(valeur).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}

// Gabarit commun.
//   titre       titre affiché dans le bandeau bleu
//   corpsHtml   contenu (déjà échappé)
//   bouton      { libelle, lien } facultatif
//   repondre    true si le destinataire peut répondre à l'e-mail
function gabarit(titre, corpsHtml, { bouton, repondre = false } = {}) {
  const cta = bouton
    ? `<p style="margin:28px 0 8px"><a href="${echapper(bouton.lien)}" style="background:#0A1430;color:#fff;text-decoration:none;font-weight:800;padding:14px 22px;border-radius:14px;display:inline-block">${echapper(bouton.libelle)} →</a></p>`
    : "";
  const pied = repondre
    ? "Université Polytechnique de Bingerville · Vous pouvez répondre directement à ce message."
    : "Université Polytechnique de Bingerville · Message automatique, merci de ne pas y répondre.";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#F6F8FC;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:24px;overflow:hidden">
<tr><td style="background:#2F6BF0;color:#fff;padding:26px 28px">
<div style="font-weight:900;letter-spacing:.08em;font-size:13px;color:#DCE7FF">GÉNIE UPB · 3ᵉ ÉDITION</div>
<div style="font-weight:900;font-size:24px;margin-top:8px">${echapper(titre)}</div></td></tr>
<tr><td style="padding:26px 28px;color:#3D4459;font-size:15px;line-height:1.55">${corpsHtml}${cta}</td></tr>
<tr><td style="padding:16px 28px;background:#F1F4FA;color:#6A7189;font-size:12px">
${pied}</td></tr>
</table></td></tr></table></body></html>`;
}

// Code de vérification mis en valeur (même encadré que le code de connexion des candidats).
function blocCode(code) {
  return `<p style="margin:22px 0;text-align:center"><span style="display:inline-block;background:#F1F4FA;border-radius:16px;padding:14px 26px;font-size:34px;font-weight:900;letter-spacing:12px;color:#0A1430">${echapper(code)}</span></p>`;
}

// Identifiants d'un compte du personnel qui vient d'être créé.
export function emailIdentifiants({ prenom, email, motDePasse, lien }) {
  const sujet = "Vos identifiants GENIE UPB";
  const consigne =
    "Ce mot de passe est provisoire : à la première connexion, vous devrez en choisir un nouveau avant de pouvoir utiliser votre espace. Ne le transmettez à personne.";
  return {
    sujet,
    texte: [
      `Bonjour ${prenom},`,
      "",
      "Un compte GENIE UPB a été créé pour vous.",
      `Adresse e-mail : ${email}`,
      `Mot de passe provisoire : ${motDePasse}`,
      "",
      consigne,
      ...(lien ? ["", `Page de connexion : ${lien}`] : []),
      "",
      "L'équipe GENIE UPB",
    ].join("\n"),
    html: gabarit(
      "Vos identifiants",
      `<p>Bonjour ${echapper(prenom)},</p>
<p>Un compte GENIE UPB a été créé pour vous.<br>Adresse e-mail : <strong>${echapper(email)}</strong></p>
<p style="margin:22px 0;text-align:center"><span style="display:inline-block;background:#F1F4FA;border-radius:16px;padding:14px 22px;font-family:Consolas,monospace;font-size:22px;font-weight:900;letter-spacing:2px;color:#0A1430">${echapper(motDePasse)}</span></p>
<p>${echapper(consigne)}</p>`,
      lien ? { bouton: { libelle: "Me connecter", lien } } : {}
    ),
  };
}

// Types d'invités (table invite) : pour le libellé du badge d'un invité.
const LIBELLES_TYPE_INVITE = {
  etudiant_upb: "Invité (étudiant UPB)",
  particulier: "Invité",
  entreprise: "Invité (entreprise)",
};

// Types de badge (table qrcode).
const LIBELLES_BADGE = {
  invite: "Invité",
  jure: "Juré",
  encadreur: "Encadreur / Formateur",
  formateur: "Encadreur / Formateur",
  organisateur: "Organisateur",
  partenaire: "Partenaire",
  benevole: "Bénévole",
};

export function emailCode({ code, minutes }) {
  return {
    sujet: `${code} est votre code GÉNIE UPB`,
    texte: [
      `Votre code de vérification GENIE UPB est : ${code}`,
      `Il est valable ${minutes} minutes.`,
      "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.",
    ].join("\n"),
    html: gabarit(
      "Votre code de vérification",
      `<p>Bonjour,</p>
<p>Votre code de vérification GENIE UPB est :</p>
${blocCode(code)}
<p>Il est valable <b>${minutes} minutes</b> et ne sert qu'une fois.</p>
<p>Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p>`
    ),
  };
}

// E-mail du badge.
//   typeBadge     type du badge (table qrcode), ex. "jure"
//   typeInvite    pour les invités : etudiant_upb, particulier ou entreprise
//   lienMotDePasse lien pour définir le mot de passe d'un compte créé
//   reemis        true quand le badge remplace un badge désactivé
export function emailBadge({
  prenom,
  nom,
  typeBadge = "invite",
  typeInvite,
  lienMotDePasse,
  reemis = false,
}) {
  const libelle =
    (typeInvite && LIBELLES_TYPE_INVITE[typeInvite]) || LIBELLES_BADGE[typeBadge] || "Badge";

  let introduction;
  let sujet = "Votre badge GENIE UPB 2026";
  let titre = "Votre badge est prêt";
  if (reemis) {
    introduction =
      "Votre badge GENIE UPB 2026 a été réémis. L'ancien badge ne fonctionne plus : seul le badge joint à ce message est valable.";
    sujet = "Votre nouveau badge GENIE UPB 2026";
    titre = "Votre nouveau badge";
  } else if (typeBadge === "invite") {
    introduction = "Votre inscription au concours GENIE UPB 2026 est confirmée.";
    titre = "Inscription confirmée 🎉";
  } else if (typeBadge === "benevole") {
    introduction =
      "Votre candidature de bénévole pour le concours GENIE UPB 2026 est acceptée. Merci de votre engagement !";
    titre = "Bienvenue parmi les bénévoles 🎉";
  } else {
    introduction = "Votre badge GENIE UPB 2026 est prêt.";
  }

  const droits =
    typeBadge === "invite"
      ? "Le badge est strictement personnel. Il donne accès au site ; il ne donne pas droit aux repas."
      : "Le badge est strictement personnel : ne le prêtez à personne.";

  const lignes = [
    `Bonjour ${prenom} ${nom},`,
    "",
    introduction,
    `Type de badge : ${libelle}.`,
    "",
    "Votre badge numérique (QR code) est joint à ce message. Enregistrez l'image dans votre téléphone : vous la présenterez à l'entrée et à la sortie du site, même sans connexion.",
    droits,
  ];
  if (lienMotDePasse) {
    lignes.push(
      "",
      "Un compte GENIE UPB a été créé pour vous. Pour définir votre mot de passe, ouvrez ce lien :",
      lienMotDePasse
    );
  }
  lignes.push("", "L'équipe GENIE UPB");

  return {
    sujet,
    texte: lignes.join("\n"),
    html: gabarit(
      titre,
      `<p>Bonjour ${echapper(prenom)} ${echapper(nom)},</p>
<p>${echapper(introduction)}<br>Type de badge : <strong>${echapper(libelle)}</strong>.</p>
<p>Votre badge numérique (QR code) est joint à ce message. Enregistrez l'image dans votre téléphone : vous la présenterez à l'entrée et à la sortie du site, même sans connexion.</p>
<p>${echapper(droits)}</p>
${lienMotDePasse ? "<p>Un compte GENIE UPB a été créé pour vous : définissez votre mot de passe avec le bouton ci-dessous.</p>" : ""}`,
      lienMotDePasse ? { bouton: { libelle: "Définir mon mot de passe", lien: lienMotDePasse } } : {}
    ),
  };
}

// Invitation à une rencontre (entretien) envoyée à un candidat bénévole.
// details : texte libre du responsable (jour, heure, lieu...), facultatif.
export function emailRencontreBenevole({ prenom, details }) {
  const lignes = [
    `Bonjour ${prenom},`,
    "",
    "Merci pour votre candidature de bénévole au concours GENIE UPB 2026.",
    "Les organisateurs aimeraient vous rencontrer pour un court entretien.",
  ];
  if (details) lignes.push("", details);
  lignes.push(
    "",
    "Vous pouvez répondre directement à ce message pour confirmer ou proposer un autre moment.",
    "",
    "L'équipe GENIE UPB"
  );
  return {
    sujet: "Rencontre pour votre candidature de bénévole GENIE UPB",
    texte: lignes.join("\n"),
    html: gabarit(
      "Rencontrons-nous",
      `<p>Bonjour ${echapper(prenom)},</p>
<p>Merci pour votre candidature de bénévole au concours GENIE UPB 2026.<br>Les organisateurs aimeraient vous rencontrer pour un court entretien.</p>
${details ? `<p>${echapper(details).replace(/\n/g, "<br>")}</p>` : ""}
<p>Vous pouvez répondre directement à ce message pour confirmer ou proposer un autre moment.</p>`,
      { repondre: true }
    ),
  };
}

// Réponse négative à un candidat bénévole. motif : facultatif.
// Annulation d'une formation, aux participants de la catégorie.
export function emailFormationAnnulee({ prenom, titre, categorie, quand, motif }) {
  const sujet = `Formation annulée : ${titre}`;
  const lignes = [
    `Bonjour ${prenom},`,
    "",
    `La formation « ${titre} » (catégorie ${categorie}) prévue ${quand} est annulée.`,
    ...(motif ? ["", `Motif : ${motif}`] : []),
    "",
    "Vous n'avez rien à faire : vous serez prévenu(e) si une nouvelle séance est programmée.",
    "",
    "L'équipe GENIE UPB",
  ];
  const html = `<p>Bonjour ${echapper(prenom)},</p>
<p>La formation <b>${echapper(titre)}</b> (catégorie ${echapper(categorie)}) prévue <b>${echapper(quand)}</b> est annulée.</p>${
    motif ? `\n<p>Motif : ${echapper(motif)}</p>` : ""
  }
<p>Vous n'avez rien à faire : vous serez prévenu(e) si une nouvelle séance est programmée.</p>`;
  return { sujet, texte: lignes.join("\n"), html: gabarit("Formation annulée", html) };
}

// Annonce d'une formation (ou de sa modification) aux participants de la catégorie.
export function emailFormation({ prenom, titre, categorie, quand, lieu, lienVisio, modifiee }) {
  const sujet = modifiee ? `Formation modifiée : ${titre}` : `Nouvelle formation : ${titre}`;
  const lignes = [
    `Bonjour ${prenom},`,
    "",
    modifiee
      ? `La formation « ${titre} » (catégorie ${categorie}) a été modifiée.`
      : `Une formation est prévue pour la catégorie ${categorie} : « ${titre} ».`,
    "",
    `Quand : ${quand}`,
    ...(lieu ? [`Lieu : ${lieu}`] : []),
    ...(lienVisio ? [`Lien : ${lienVisio}`] : []),
    "",
    "Votre badge sera scanné à l'entrée de la formation pour enregistrer votre présence.",
    "",
    "L'équipe GENIE UPB",
  ];
  const html = `<p>Bonjour ${echapper(prenom)},</p>
<p>${
    modifiee
      ? `La formation <b>${echapper(titre)}</b> (catégorie ${echapper(categorie)}) a été modifiée.`
      : `Une formation est prévue pour la catégorie ${echapper(categorie)} : <b>${echapper(titre)}</b>.`
  }</p>
<p>Quand : <b>${echapper(quand)}</b>${lieu ? `<br>Lieu : <b>${echapper(lieu)}</b>` : ""}${
    lienVisio ? `<br>Lien : <a href="${echapper(lienVisio)}">${echapper(lienVisio)}</a>` : ""
  }</p>
<p>Votre badge sera scanné à l'entrée de la formation pour enregistrer votre présence.</p>`;
  return { sujet, texte: lignes.join("\n"), html: gabarit(modifiee ? "Formation modifiée" : "Nouvelle formation", html) };
}

// Rappel : un poste de scan a commencé et aucun scan n'a été fait.
// Un e-mail pour le bénévole, un pour chaque membre du comité technique
// (avec la liste des postes en retard).
export function emailRappelPoste({ prenom, poste, debut, delai }) {
  const lignes = [
    `Bonjour ${prenom},`,
    "",
    `Votre poste « ${poste} » a commencé à ${debut} et aucun scan n'a encore été enregistré (${delai} minutes).`,
    "",
    "Si vous êtes bien à votre poste, ouvrez l'écran de scan. Sinon, prévenez le comité technique.",
    "",
    "L'équipe GENIE UPB",
  ];
  const html = `<p>Bonjour ${echapper(prenom)},</p>
<p>Votre poste <b>${echapper(poste)}</b> a commencé à <b>${echapper(debut)}</b> et aucun scan n'a encore été enregistré (${echapper(delai)} minutes).</p>
<p>Si vous êtes bien à votre poste, ouvrez l'écran de scan. Sinon, prévenez le comité technique.</p>`;
  return { sujet: "Rappel : votre poste de scan", texte: lignes.join("\n"), html: gabarit("Votre poste a commencé", html) };
}

export function emailRappelComite({ prenom, lignes, delai }) {
  const texte = [
    `Bonjour ${prenom},`,
    "",
    `Ces postes de scan ont commencé il y a plus de ${delai} minutes sans aucun scan :`,
    ...lignes.map((l) => `- ${l}`),
    "",
    "L'équipe GENIE UPB",
  ].join("\n");
  const html = `<p>Bonjour ${echapper(prenom)},</p>
<p>Ces postes de scan ont commencé il y a plus de ${echapper(delai)} minutes sans aucun scan :</p>
<ul>${lignes.map((l) => `<li>${echapper(l)}</li>`).join("")}</ul>`;
  return { sujet: "Postes de scan non ouverts", texte, html: gabarit("Postes non ouverts", html) };
}

// Alerte : un bénévole scanne hors de son contexte de repas. Envoyée au
// bénévole et au comité technique. nomBenevole : la personne concernée.
export function emailMauvaisContexte({ prenom, nomBenevole, contexteAttribue, contexteEnCours, pourLeBenevole }) {
  const intro = pourLeBenevole
    ? `Bonjour ${prenom},`
    : `Bonjour ${prenom},\n\n${nomBenevole} a scanné un badge alors que son contexte ne correspond pas au repas en cours.`;
  const lignes = [
    intro,
    "",
    `Contexte attribué : ${contexteAttribue}.`,
    `Repas en cours : ${contexteEnCours}.`,
    "",
    pourLeBenevole
      ? "Rendez-vous au service technique pour un changement de contexte. Pendant ce temps, dirigez la personne vers un bénévole qui a le bon contexte."
      : "Un changement de contexte est à faire au service technique.",
    "",
    "L'équipe GENIE UPB",
  ];
  const corps = lignes
    .filter((l, i) => !(i === 0 && l === ""))
    .join("\n");
  const html = pourLeBenevole
    ? `<p>Bonjour ${echapper(prenom)},</p>
<p>Vous avez scanné un badge alors que votre contexte ne correspond pas au repas en cours.</p>
<p>Contexte attribué : <b>${echapper(contexteAttribue)}</b><br>Repas en cours : <b>${echapper(contexteEnCours)}</b></p>
<p>Rendez-vous au <b>service technique</b> pour un changement de contexte. Pendant ce temps, dirigez la personne vers un bénévole qui a le bon contexte.</p>`
    : `<p>Bonjour ${echapper(prenom)},</p>
<p><b>${echapper(nomBenevole)}</b> a scanné un badge alors que son contexte ne correspond pas au repas en cours.</p>
<p>Contexte attribué : <b>${echapper(contexteAttribue)}</b><br>Repas en cours : <b>${echapper(contexteEnCours)}</b></p>
<p>Un changement de contexte est à faire au service technique.</p>`;
  return {
    sujet: "Scan hors contexte de repas",
    texte: corps,
    html: gabarit("Changement de contexte", html),
  };
}

export function emailRefusBenevole({ prenom, motif }) {
  const lignes = [
    `Bonjour ${prenom},`,
    "",
    "Merci d'avoir proposé votre aide pour le concours GENIE UPB 2026.",
    "Nous ne pouvons malheureusement pas retenir votre candidature de bénévole cette fois-ci.",
  ];
  if (motif) lignes.push("", `Précision : ${motif}`);
  lignes.push("", "Vous pouvez déposer une nouvelle candidature depuis le site si votre situation change.", "", "L'équipe GENIE UPB");
  return {
    sujet: "Votre candidature de bénévole GENIE UPB",
    texte: lignes.join("\n"),
    html: gabarit(
      "Votre candidature de bénévole",
      `<p>Bonjour ${echapper(prenom)},</p>
<p>Merci d'avoir proposé votre aide pour le concours GENIE UPB 2026.<br>Nous ne pouvons malheureusement pas retenir votre candidature de bénévole cette fois-ci.</p>
${motif ? `<p>Précision : ${echapper(motif)}</p>` : ""}
<p>Vous pouvez déposer une nouvelle candidature depuis le site si votre situation change.</p>`
    ),
  };
}
