# Branchement du front sur l'API GENIE UPB

Ce document décrit ce qui est branché entre le front (Vite + React, ce dépôt) et le backend (`genieupb-backend`, Next.js), comment c'est organisé, et ce qui ne l'est pas.

## 1. Périmètre

Branché : connexion et droits, inscription des invités, bénévoles (candidat et responsable Logistique), administration du personnel, administration des badges, page « Mon badge ».

Non touché (reste en données de démonstration) : équipes, participants, formations, soumission de dossier, scan, quotas, export, tableau de bord.

## 2. Configuration

Le front est un projet Vite : les variables d'environnement commencent par `VITE_` (et non `NEXT_PUBLIC_`, qui est propre à Next.js). Copier `.env.example` en `.env.local` :

| Variable | Rôle | Local |
|---|---|---|
| `VITE_API_URL` | API principale : connexion, invités, personnel, bénévoles, `moi` | `http://localhost:3000` |
| `VITE_BADGES_URL` | Service des badges : routes `/api/badges/...` | `http://localhost:3000` |

En production, `VITE_BADGES_URL` pointe vers un autre serveur. L'origine du front doit figurer dans `FRONT_ORIGINS` du backend (CORS). Si le navigateur bloque une requête, le problème est côté backend : ne pas le contourner côté front.

Aucun secret n'est stocké dans le front. Seul le jeton de connexion est conservé (`localStorage`, clé `genie_upb_token`).

## 3. Organisation du code

```
src/services/
  api.ts          client HTTP unique, jeton, ApiError, messageErreur
  droits.ts       GET /api/moi, cache, hook useDroits, deconnecter
  invites.ts      routes /api/invites/*
  benevoles.ts    routes /api/benevoles/*
  personnel.ts    routes /api/personnel/*
  badges.ts       routes /api/badges/* (service des badges)
src/components/invites/
  InviteForm.tsx  inscription particulier / entreprise / compte UPB
  RenvoiBadge.tsx renvoi du badge par code e-mail
src/components/ui/
  EtatRequete.tsx états chargement, erreur, succès
  EnteteAdmin.tsx en-tête des écrans admin et message « Accès réservé »
src/pages/candidat/  MonBadge.tsx, BenevoleDemande.tsx
src/pages/admin/     PersonnelAdmin.tsx, BadgesAdmin.tsx, BenevolesAdmin.tsx
```

### Client `api.ts`

- `api(path, { method, body, query, base, public })` : appel JSON. Ajoute `Authorization: Bearer <token>` si connecté. Lève `ApiError` avec `status`, `code` et `message` (le message du backend).
- `apiBlob(path, opts)` : renvoie `{ blob, headers }` pour les images, PDF et ZIP. Les images demandent l'en-tête d'autorisation : ne jamais utiliser `<img src>` directement sur l'API, toujours `URL.createObjectURL(blob)`.
- `messageErreur(err)` : texte à afficher. 403 : message du backend ou « Accès réservé ». 429 : « Trop de demandes. Réessayez dans quelques minutes. » 503 : message du backend suivi de « Vous pouvez réessayer. » Sinon : `message` tel quel.
- Sur 401 (hors pages marquées `public`), le jeton est effacé et la personne est redirigée vers `/connexion`.

Toutes les réponses ont la forme `{ "status": "ok", ... }` ou `{ "status": "error", "code", "message" }`. Le `code` sert à choisir un affichage particulier (voir les tableaux ci-dessous).

### Droits

Après la connexion, `GET /api/moi` renvoie `{ personne, droits }`. Les `droits` sont des booléens (sauf `roles`) et ne servent qu'à afficher ou cacher des écrans et des boutons : le backend recontrôle toujours et peut répondre 403, affiché « Accès réservé ».

| Droit | Effet dans le front |
|---|---|
| `personnel_gerer` | menu et écran Personnel |
| `creer_comite_technique` | rôle « Comité technique » proposé dans le formulaire |
| `badges_voir_benevoles` | menu et écran Badges (sans `badges_voir_tous` : type bénévole seulement) |
| `badges_telecharger` | bloc de téléchargement groupé |
| `badges_desactiver` | bouton Désactiver un badge |
| `badges_reemettre` | bouton Réémettre |
| `benevoles_voir_demandes` | menu et écran Bénévoles |
| `benevoles_decider` | boutons Proposer une rencontre, Accepter, Refuser |

## 4. Écrans branchés et routes utilisées

### Connexion (`/connexion`)
| Action | Route |
|---|---|
| Se connecter | `POST /api/connexion` `{ email, password }` puis `GET /api/moi` |
| Mot de passe oublié | `POST /api/forgot` `{ email }` |

La redirection après connexion dépend des droits : écran administration si une des permissions d'administration est présente, espace formateur pour un rôle formateur, juré ou encadreur, sinon espace candidat.

### Inscription (`/inscription`)
Trois parcours :

1. **Étudiant UPB sans compte** (carte principale) : `POST /api/invites/matricule/verifier` (affiche initiales et début du nom, garde le `token` de 20 minutes), `POST /api/invites/code/envoyer`, puis `POST /api/invites/inscription` avec `type_invite: "etudiant_upb"`, `token`, `email`, `numero`, `code`, `consentement: true`.
2. **Particulier ou entreprise** (bouton flottant en bas à droite) : `code/envoyer` puis `inscription` avec `type_invite: "particulier"` (`nom`, `prenom`, `statut`) ou `"entreprise"` (`nom_entreprise`, `nom`, `prenom`). Un étudiant d'une autre école s'inscrit comme particulier.
3. **Étudiant UPB avec compte** (onglet « Mon compte UPB », connecté) : `POST /api/invites/inscription-compte` `{ consentement: true, numero? }`.

Renvoi du badge : `code/envoyer` puis `POST /api/invites/badge/renvoyer` `{ email, code }`. Proposé si `email_envoye` vaut `false`, et dans « Déjà inscrit ? Renvoyer mon badge ».

| Code d'erreur | Affichage |
|---|---|
| `code_invalide` | message + proposition de demander un nouveau code (le bouton devient « Nouveau code ») |
| `compte_existant` | message + lien « Se connecter » |
| `consentement_requis` | la case de consentement est obligatoire (contrôlée aussi côté front) |
| `matricule_introuvable`, `inscriptions_fermees`, `deja_invite`, `token_invalide`, `deja_dans_une_equipe`, `non_connecte` | message du backend tel quel |

Ne sont jamais demandés ni affichés : date de naissance, téléphone issu de l'API des PCO, données de santé.

### Nouveau mot de passe (`/reset-password`)
`POST /api/reset` `{ access_token, new_password }`. Atteinte par le lien de l'e-mail du badge (étudiant UPB) ou de « Mot de passe oublié ». 8 caractères minimum, confirmation obligatoire.

### Bénévole candidat (`/espace/benevole`, connecté)
| Action | Route |
|---|---|
| Voir ma demande | `GET /api/benevoles/demande` |
| Recevoir un code (adresse masquée affichée) | `POST /api/benevoles/code/envoyer` |
| Déposer la demande | `POST /api/benevoles/demande` `{ code, matricule?, numero?, message? }` |

Statuts : `en_attente`, `rencontre_demandee`, `acceptee`, `refusee` (avec `motif_refus`). Après un refus, le formulaire peut être refait.

### Bénévoles, responsable (`/admin/benevoles`)
| Action | Route |
|---|---|
| Liste | `GET /api/benevoles/demandes?statut=&q=&page=&limite=` |
| Proposer une rencontre | `POST /api/benevoles/demandes/{id}/rencontre` `{ details? }` |
| Accepter (confirmation) | `POST /api/benevoles/demandes/{id}/accepter` |
| Refuser (confirmation) | `POST /api/benevoles/demandes/{id}/refuser` `{ motif? }` |

### Personnel (`/admin/personnel`)
| Action | Route |
|---|---|
| Liste filtrable (rôle, recherche de 2 caractères minimum, actifs ou désactivés, pagination) | `GET /api/personnel` |
| Créer | `POST /api/personnel` `{ nom, prenom, email, numero?, role, id_categorie?, commission?, avec_compte? }` |
| Désactiver (confirmation) | `POST /api/personnel/{id_role}/desactiver` |
| Réactiver | `POST /api/personnel/{id_role}/reactiver` |

Le formulaire affiche les champs selon le rôle : `id_categorie` obligatoire pour `resp_categorie`, facultatif pour `jure`, `formateur`, `encadreur` ; `commission` pour `resp_commission` ; case « Créer un compte de connexion » seulement pour `formateur`, `encadreur`, `jure`, `partenaire`. À la désactivation, si le badge est encore actif, l'écran le signale : le comité technique le désactive depuis l'écran Badges.

### Badges (`/admin/badges`, service des badges)
| Action | Route |
|---|---|
| Liste filtrable | `GET /api/badges?type=&actif=&q=&page=&limite=` |
| Aperçu | `GET /api/badges/{id}/image` (blob) |
| Téléchargement groupé ZIP ou PDF (6 ou 12 par page) | `GET /api/badges/telecharger` (blob, en-tête `X-Badges-Ignores`) |
| Désactiver (motif de 3 à 200 caractères, confirmation) | `POST /api/badges/{id}/desactiver` `{ motif }` |
| Réémettre (confirmation) | `POST /api/badges/reemettre` `{ id_user }` |

Au téléchargement : un avertissement s'affiche si `X-Badges-Ignores` est supérieur à 0 ; sur 413 (`trop_de_badges`), l'écran conseille d'ajouter un filtre ou de choisir le PDF ; sur 429 (6 téléchargements par 10 minutes), le message de trop de demandes s'affiche.

### Mon badge (`/espace/badge`)
`GET /api/badges/moi` (blob). Si la personne n'a pas de badge (404) : « Aucun badge actif ».

## 5. États des écrans

Chaque écran gère trois états : chargement (`Chargement`), erreur avec le message du backend et bouton « Réessayer » (`Erreur`), succès (`Succes` ou écran de confirmation).

## 6. Navigation

- Menu admin (`SidebarAdmin`) : entrées Personnel, Badges, Bénévoles ajoutées seulement si les droits correspondants sont présents.
- Menu candidat (« Pages ») : entrées « Mon badge » et « Devenir bénévole ».

## 7. Écarts entre la demande et le front existant

- Variables : `VITE_API_URL` et `VITE_BADGES_URL` au lieu de `NEXT_PUBLIC_*` (le front est Vite, pas Next.js).
- Client : `src/services/api.ts` (TypeScript) au lieu de `api.js`, le projet étant en TypeScript.
- Connexion : le front n'avait aucun mécanisme réel (simple simulation avec redirection selon l'e-mail). Il a été remplacé par l'appel à `/api/connexion` et `/api/moi`. Les raccourcis « Rôle test » ne préremplissent plus que l'e-mail, et les valeurs par défaut de l'e-mail et du mot de passe ont été retirées.
- Formulaire invité existant : les champs « Établissement » et « Ambition » n'existent pas côté API. « Établissement » devient `statut` (particulier) ; « Ambition » a été supprimé. Le faux PDF de pass invité téléchargé côté navigateur a été retiré : le vrai badge est envoyé par e-mail. Les champs e-mail, téléphone, code de vérification et consentement, requis par l'API, ont été ajoutés.
- La carte étudiant affichait un nom et une filière en dur ; elle affiche maintenant les initiales et le début du nom renvoyés par l'API. Après l'inscription, la personne est invitée à aller à la connexion (le lien de mot de passe est dans l'e-mail).
- `jours_prevus` (facultatif) : proposé sous forme de boutons de jours (27, 28 et 29 janvier 2027, liste indicative dans `src/components/invites/JoursPrevus.tsx`, alignée sur `INVITES_JOURS` du backend).
- La désactivation d'un badge par numéro de rôle depuis l'écran du personnel n'existe pas : le lien entre les deux écrans est un message, comme décrit dans la demande.
- Aucune page n'existait pour les bénévoles, le personnel, les badges et « Mon badge » : elles ont été créées dans le style du front.
- `POST /api/reset` : page `/reset-password` créée (`ResetMotDePasse.tsx`, même style que la connexion). Elle lit le jeton dans le fragment `#access_token=` ou le paramètre `?access_token=` de l'adresse. Si le lien Supabase envoie le jeton autrement, adapter `lireJeton()`.

## 8. Vérifications effectuées et limites

- `tsc` et `vite build` passent.
- Non testé de bout en bout : le backend demande Supabase, Brevo et les API des PCO configurés. Il faut lancer le backend (`npm run dev` dans `genieupb-backend`, port 3000) et le front (`npm run dev`, port 5173), puis parcourir chaque écran.
- Le champ renvoyé par la table `user` pour le rôle n'est plus utilisé : tout passe par `/api/moi`.
