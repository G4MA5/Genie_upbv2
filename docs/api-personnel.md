# API du personnel (étape 2)

Création et liste du personnel : organisateurs, formateurs, encadreurs, jurés, partenaires. Fonctionnement général dans `docs/badges-attribution.md`.

Ces routes tournent sur l'**API principale** (`SERVICE=api`). Le badge est créé et envoyé par le **service des badges** (voir `docs/deploiement-render.md`).

## Prérequis

- Les scripts de la base sont lancés, dont `database/personnel/proposition_roles_et_benevoles.sql` (table `role_utilisateur`).
- La personne qui appelle est connectée (`Authorization: Bearer <jeton>`) et a le rôle **PCO** ou **comité technique** (`super_user`). Sinon : 403.

## Créer une personne

`POST /api/personnel`

```json
{
  "nom": "Kone",
  "prenom": "Awa",
  "email": "awa@exemple.com",
  "numero": "0102030405",
  "role": "resp_categorie",
  "id_categorie": 1,
  "avec_compte": true
}
```

| Champ | Obligatoire | Remarque |
|---|---|---|
| `nom`, `prenom`, `email` | oui | L'adresse est mise en minuscules |
| `role` | oui | Voir le tableau des rôles |
| `id_categorie` | pour `resp_categorie` | Facultatif pour `jure`, `formateur` et `encadreur` ; ignoré pour les autres rôles |
| `commission` | pour `resp_commission` | `securite`, `technique`, `logistique` ou `communication` |
| `numero` | non | Téléphone |
| `avec_compte` | non (`true` par défaut) | `false` possible seulement pour `formateur`, `encadreur`, `jure` et `partenaire` |

| `role` | Badge | Compte de connexion |
|---|---|---|
| `super_user` (comité technique) | Organisateur | obligatoire ; **créé par le comité technique seulement** |
| `pco` | Organisateur | obligatoire |
| `resp_categorie` | Organisateur | obligatoire |
| `resp_commission` | Organisateur | obligatoire |
| `formateur` | Encadreur / Formateur | facultatif |
| `encadreur` | Encadreur / Formateur | facultatif |
| `jure` | Juré | facultatif |
| `partenaire` | Partenaire | facultatif |

Réponse 201 :

```json
{ "status": "ok", "message": "La personne a été créée. Son badge lui a été envoyé par e-mail. Ses identifiants lui ont été envoyés.",
  "id_user": 42, "id_role": 7, "role": "resp_categorie", "badge_type": "organisateur",
  "compte_cree": true, "email_envoye": true, "identifiants_envoyes": true }
```

### Ce que fait la création
1. Crée la fiche (table `user`) et, si `avec_compte`, le compte de connexion Genie UPB.
2. Enregistre le rôle (table `role_utilisateur`) avec la catégorie ou la commission.
3. Demande au service des badges de créer le badge et de l'envoyer par e-mail.
4. Si une étape échoue (badge refusé, service des badges indisponible), **tout est annulé** : ni fiche, ni compte, ni rôle ne restent.
5. Si un compte a été créé, envoie un second e-mail avec un **mot de passe provisoire**. `identifiants_envoyes` vaut `true`, `false` (échec : la personne utilise « Mot de passe oublié ») ou `null` (pas de nouveau compte). Le mot de passe n'apparaît jamais dans la réponse.

### Mot de passe provisoire
Il est différent pour chaque personne. Tant qu'il n'est pas changé, toutes les routes du personnel répondent **403** `mdp_a_changer`.

- `POST /api/connexion` renvoie `doit_changer_mdp: true`.
- `POST /api/mot-de-passe` avec le jeton et `{ "new_password": "..." }` (8 à 72 caractères) lève le blocage. Se reconnecter ensuite. Erreurs : `mdp_invalide`, `mdp_provisoire_refuse` (400), `non_connecte` (401), `pas_de_mdp_provisoire` (409).
- Choisir un mot de passe par « Mot de passe oublié » (`/api/reset`) lève aussi le blocage.

### Personne déjà connue
Si l'adresse e-mail existe déjà (par exemple un invité extérieur), la fiche **n'est pas dupliquée ni modifiée** : on lui ajoute le rôle, et un compte de connexion si le rôle l'exige et qu'elle n'en a pas.

Une personne n'a qu'**un badge actif**. Si elle en a déjà un d'un autre type (participant, invité, juré...), la création est refusée (`badge_existant`) : le comité technique doit d'abord désactiver l'ancien badge (`POST /api/badges/{id}/desactiver`).

### Erreurs
| Code | HTTP | Signification |
|---|---|---|
| `role_invalide` | 400 | Rôle inconnu ou absent |
| `categorie_requise`, `categorie_introuvable` | 400 | Catégorie manquante ou inexistante |
| `commission_requise` | 400 | Commission manquante ou inconnue |
| `compte_obligatoire` | 400 | `avec_compte: false` refusé pour ce rôle |
| `champ_invalide` | 400 | Nom, prénom, e-mail ou téléphone invalide |
| `email_domaine_suspect` | 400 | Domaine mal tapé (`gmil.com`, `gmail.con`...) : le message propose la correction, rien n'est créé |
| `acces_refuse` | 403 | Pas PCO ni comité technique, ou création d'un `super_user` par un PCO |
| `role_existant` | 409 | La personne a déjà ce rôle |
| `badge_existant` | 409 | La personne a déjà un badge actif d'un autre type |
| `compte_existant` | 409 | Un compte de connexion existe déjà avec cette adresse sans fiche : contacter le comité technique |
| `badges_indisponible` | 503 | Le service des badges ne répond pas : réessayer |

## Liste du personnel

`GET /api/personnel?role=jure&q=kone&actif=true&page=1&limite=50`

Une ligne par rôle, avec la personne et son badge actif :

```json
{ "status": "ok", "total": 1, "page": 1, "limite": 50,
  "personnel": [ { "id_role": 7, "role": "jure", "id_categorie": 2, "commission": null,
                   "actif": true, "cree_le": "...", "badge_actif": "jure",
                   "personne": { "id": 42, "nom": "KONE", "prenom": "Awa", "email": "awa@exemple.com" } } ] }
```

`actif=false` liste les rôles désactivés. Recherche : 2 caractères minimum (nom, prénom ou e-mail). 200 lignes au maximum par page.

## Désactiver et réactiver un rôle

`POST /api/personnel/{id}/desactiver` et `POST /api/personnel/{id}/reactiver`, où `{id}` est l'identifiant du **rôle** (champ `id_role` de la liste). Réservé aux PCO et au comité technique.

Réponse de la désactivation :

```json
{ "status": "ok", "message": "Le rôle a été désactivé. Le badge de cette personne reste actif : le comité technique peut le désactiver.",
  "id_role": 7, "id_user": 42, "role": "jure", "badge_actif": { "id": 12, "type": "jure" } }
```

- Le rôle reste en base (`actif = false`) : il disparaît de la liste normale, apparaît avec `actif=false`, et peut être réactivé.
- **Le badge n'est pas désactivé** : c'est le comité technique, avec `POST /api/badges/{id}/desactiver`. La réponse indique le badge encore actif (`badge_actif`) pour pouvoir le faire.
- Recréer le même rôle pour la même personne (`POST /api/personnel`) **réactive** le rôle au lieu de refuser (`role_reactive: true` dans la réponse).

| Code | HTTP | Signification |
|---|---|---|
| `role_introuvable` | 404 | Identifiant de rôle inconnu |
| `acces_refuse` | 403 | Un PCO ne retire pas un membre du comité technique |
| `role_propre` | 403 | On ne retire pas son propre rôle |
| `dernier_super_user` | 409 | Impossible de retirer le dernier membre du comité technique |
| `role_deja_inactif`, `role_deja_actif` | 409 | Le rôle est déjà dans cet état |

## Où est le code

| Fichier | Rôle |
|---|---|
| `lib/personnel.js` | Création (compte, rôle, badge, annulation), liste, désactivation et réactivation des rôles |
| `src/app/api/personnel/route.js` | Les routes `POST` et `GET` |
| `src/app/api/personnel/[id]/desactiver`, `reactiver` | Désactivation et réactivation d'un rôle |
| `lib/permissions.js` | Qui peut créer du personnel |

## Limites connues

- Le matricule n'est pas demandé pour le personnel : les organisateurs étudiants de l'UPB ne sont pas vérifiés auprès de l'API des PCO.
- Une personne sans compte (`avec_compte: false`) ne peut pas se connecter : elle ne voit pas « mon badge » en ligne, elle n'a que l'e-mail.

## Droit de modification (deux personnes par comité)

Script à lancer d'abord dans Supabase : `database/personnel/droit_modification.sql`.

| Comité | Personnes pouvant modifier |
|---|---|
| PCO | 2 au maximum |
| Responsables de catégorie | 2 par catégorie |
| Responsables de commission | 2 par commission |
| Comité technique (`super_user`, commission `technique`) | sans limite ; le `super_user` a toujours le droit |

Les autres membres consultent. Désactiver un rôle retire le droit.

`POST /api/personnel/{id_role}/droit-modification` avec `{ "autoriser": true }`, réservé au comité technique.
Erreurs : `champ_invalide`, `role_sans_objet` (400), `acces_refuse` (403), `role_introuvable` (404),
`limite_modification`, `role_inactif` (409).

`GET /api/personnel` renvoie `peut_modifier` sur chaque ligne. `GET /api/droits` renvoie `personnel_gerer` (voir),
`personnel_modifier`, `attribuer_modification`, `equipes_modifier` et `categories_modifiables` (`null` = toutes).

Effet actuel : créer, retirer et réactiver du personnel (PCO), décider les bénévoles (commission logistique).
La validation des équipes est encore gérée par le service Python avec sa clé d'administration : ce droit ne s'y
applique pas tant que ce service ne le contrôle pas.


## Durée de la session et renouvellement

Le jeton `token` de `POST /api/connexion` expire au bout de la durée réglée dans Supabase (Authentication, réglages JWT : 1 heure par défaut). La connexion renvoie aussi `refresh_token` et `expires_at` (fin du jeton, en secondes depuis 1970).

`POST /api/connexion/renouveler` avec `{ "refresh_token": "..." }` renvoie `{ "status": "ok", "token", "refresh_token", "expires_at" }`. Le jeton de renouvellement change à chaque appel : garder le nouveau. Réponse 401 `non_connecte` si la session est perdue : renvoyer vers la connexion.

Le front prévient la personne 2 minutes avant la fin (fenêtre « Rester connecté ? »), renouvelle si elle accepte, et la renvoie à la connexion avec un message sinon. Cette route est publique (sans en-tête `Authorization`), limitée à 30 appels par 10 minutes et par adresse.
