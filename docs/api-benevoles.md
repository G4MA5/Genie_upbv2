# API des bénévoles (étape 4)

Un bénévole **s'inscrit lui-même** sur le site. Les **PCO** et le **comité technique** peuvent le **convoquer à une rencontre** (seul ou en groupe), puis **l'accepter** (il reçoit son badge) ou **le refuser** (il reçoit un e-mail et peut redéposer une demande). Une fois accepté, la commission **Logistique** le met à la disposition d'un comité ou d'une catégorie : voir `docs/api-scan.md`.

Ces routes tournent sur l'**API principale** (`SERVICE=api`). Le badge est créé et envoyé par le **service des badges** (voir `docs/deploiement-render.md`).

## Prérequis

- Les scripts de la base sont lancés, dont `database/personnel/roles_et_benevoles.sql` (tables `demande_benevole` et `role_utilisateur`) et `database/scan/postes_materiel_benevoles.sql` (rencontres groupées).
- Le candidat n'a **pas de compte Supabase** : il s'inscrit et se connecte **par code e-mail**, comme les participants (voir « Inscription et connexion »). Il reçoit un jeton de session, à envoyer en `Authorization: Bearer <jeton>` sur toutes les autres routes (candidature, scan, badge). Ce jeton est signé avec `APP_SECRET` et expire après 30 jours (`BENEVOLE_SESSION_HEURES` pour changer). Les rôles sont relus en base à chaque appel.
- Le jeton d'inscription des participants (`genie-token`, signé avec `JWT_SECRET`) reste accepté, y compris pour un participant sans équipe qui clique sur « Devenir bénévole » dans son espace par les trois routes de candidature (code, demande, ma demande) et par elles seules. Un jeton Supabase (personnel) reste accepté partout.
- Pour voir les demandes : la personne connectée est **PCO** ou du **comité technique**. Pour décider : **comité technique**, ou **PCO ayant le droit de modifier**. La Logistique ne voit pas les candidatures.
- Pour que le matricule soit vérifié : `PCO_API_URL` (et `PCO_API_KEY` si besoin) renseignés sur l'API principale. Pour envoyer les e-mails : Brevo renseigné.

## Règles

- Un bénévole est un **étudiant de l'UPB** : son matricule est vérifié auprès de l'API des PCO. Le nom du compte n'est **pas** comparé à celui du matricule (le responsable les compare lors de la rencontre : la liste montre le nom du compte, le matricule, la filière et le niveau).
- **L'e-mail est vérifié par un code**, comme pour les invités : un code à 6 chiffres est envoyé à l'adresse du **compte** (jamais à une autre adresse que celle du compte), valable 10 minutes, à usage unique, 3 envois et 5 essais au maximum.
- **Qui peut candidater** : un étudiant de l'UPB (matricule vérifié) **sans aucun rôle actif**, qui n'est **ni invité, ni membre d'une équipe**. Un participant inscrit **sans équipe** (ou sorti de son équipe) peut candidater. Refus : `invite_non_autorise`, `deja_participant` (membre d'une équipe), `role_actif`. Le personnel (chefs de comité, PCO) ne candidate pas : le comité technique peut lui attribuer un poste de scan, et il utilise alors l'application de scan avec sa connexion habituelle.
- **Contrôle dans les deux sens** : on ne cumule pas bénévole, invité et participant en équipe. Être bénévole (demande en attente, rencontre demandée ou acceptée, ou rôle `benevole` actif) interdit de s'inscrire comme invité (`benevole_non_autorise`, 403) et de créer une équipe, d'être invité dans une équipe, d'accepter une invitation ou de s'inscrire comme participant (409, service des inscriptions). Être invité interdit d'être bénévole et de participer. Une demande refusée ne bloque rien.
- Une seule demande en cours (ou acceptée) par personne. Après un refus, une nouvelle demande est possible.
- La situation (équipe, rôle actif) est **revérifiée au moment de l'acceptation**.
- **Fenêtre des candidatures** (une journée au plus) : `BENEVOLES_OUVERTURE` et `BENEVOLES_CLOTURE` (dates ISO avec fuseau, par exemple `2027-01-20T08:00:00Z`) sur l'API principale. Hors fenêtre, le code et la demande sont refusés (403, `candidatures_fermees`) avec un message à afficher tel quel. Les candidatures sont **fermées** tant que `BENEVOLES_OUVERTURE` est vide (date pas encore connue) : message « pas encore ouvertes, la date sera annoncée prochainement ». Pour les ouvrir, y mettre la date officielle ; `BENEVOLES_CLOTURE` est facultative.

## Inscription et connexion par code (sans compte)

Le bouton « Devenir bénévole » mène au formulaire d'inscription par matricule. Ces trois routes sont **publiques** (sans jeton) et servent à la fois à s'inscrire et à se reconnecter.

### 1. Matricule
`POST /api/benevoles/acces/matricule` avec `{ "matricule": "KOUA1703980001" }`

Réponse : `{ "status": "ok", "statut": "nouveau" | "existant", "etudiant": { "nom", "prenom", "filiere", "niveau" }, "email_masque": "a***@exemple.com" | null, "candidatures": { "ouvertes", "ouverture", "cloture", "message" } }`

- `404 matricule_introuvable` : n'est pas un étudiant de l'UPB.
- `statut: "existant"` : un compte existe. Il faudra utiliser **son adresse** (`email_masque` en donne un aperçu).
- `statut: "nouveau"` : un compte sera créé. La personne saisit son e-mail à l'étape 2.
- Si `candidatures.ouvertes` vaut false et que la personne n'a pas encore de demande, afficher `candidatures.message` et cacher la suite. Une personne qui a déjà une demande peut toujours se connecter.

### 2. Code
`POST /api/benevoles/acces/code` avec `{ "matricule": "...", "email": "..." }`

Envoie le code (6 chiffres, 10 minutes). Réponse : `{ "status": "ok", "message": "...", "email": "a***@exemple.com" }`. Erreurs : `email_different` (400, l'adresse n'est pas celle du compte), `email_deja_utilise` (409), `candidatures_fermees` (403), `invite_non_autorise`, `deja_participant` ou `role_actif` (403), `trop_de_codes` (429).

### 3. Vérifier
`POST /api/benevoles/acces/verifier` avec `{ "matricule", "email", "code", "conditions_acceptees"?, "numero"?, "message"? }`

Contrôle le code. `conditions_acceptees: true` est obligatoire quand le compte n'existe pas encore (400, `conditions_non_acceptees`). Pour un nouveau matricule, crée le compte (nom, prénom, filière, niveau et sexe viennent de l'API des PCO). Si la personne n'a pas de demande, en crée une (`en_attente`). Réponse : `{ "status": "ok", "statut": "cree" | "existant", "message": "...", "token": "...", "personne": { "prenom", "nom", "email", "matricule" }, "demande": { "id", "statut" } | null }`.

Le front garde `token` et l'envoie ensuite partout en `Authorization: Bearer <token>`.

Un compte déjà connecté (jeton de session ou jeton des participants) peut aussi utiliser directement `POST /api/benevoles/code/envoyer` puis `POST /api/benevoles/demande` (ci-dessous), par exemple pour refaire une demande après un refus.

### Connexions suivantes : e-mail et code (sans matricule)
Pour un bénévole déjà inscrit (il a une demande ou le rôle bénévole), y compris sur un autre téléphone.

- `POST /api/benevoles/acces/connexion/code` avec `{ "email" }` : envoie un code à 6 chiffres si l'adresse correspond à un bénévole. **La réponse est la même dans tous les cas** (`{ "status": "ok", "message": "Si cette adresse correspond à un compte bénévole, un code vient d'être envoyé." }`), pour ne pas révéler qui est bénévole. Même limite d'envoi que `acces/code` (3 codes par adresse en 10 minutes, 10 appels par IP).
- `POST /api/benevoles/acces/connexion/verifier` avec `{ "email", "code" }` : même réponse que `acces/verifier` (`token`, `personne`, `demande`, `statut: "existant"`). Un code faux ou une adresse inconnue donnent la même erreur `code_invalide`.

## Profil, préférences, notifications
Avec `Authorization: Bearer <token>` du bénévole.

- `GET /api/benevoles/moi` : `{ "personne": { prenom, nom, email, matricule }, "statut_demande": "en_attente" | ... | null, "equipe": { id, nom, type } | null, "responsable": { prenom, nom, telephone } | null, "point_rendez_vous": null, "rappels_planning": true }`. `equipe` est le premier rattachement actif (comité : `type: "commission"`, `id: null`, `commission` ; catégorie : `type: "categorie"`, `id` de la catégorie), `responsable` son responsable de commission ou de catégorie (téléphone = `numero`). `point_rendez_vous` vaut toujours `null` : aucune donnée n'existe encore.
- `POST /api/benevoles/moi/preferences` avec `{ "rappels_planning": false }` (POST, pas PATCH : toute modification de l'API est un POST). Un bénévole qui désactive les rappels ne reçoit plus ni l'e-mail ni la notification de poste non démarré ; le comité technique reste prévenu.
- `GET /api/benevoles/notifications` : `{ "non_lues": 2, "notifications": [{ id, titre, message, date_heure, lue }] }`, les plus récentes d'abord (50 au plus).
- `POST /api/benevoles/notifications/{id}/lue` et `POST /api/benevoles/notifications/lues` (toutes).

Le serveur crée une notification : quand la demande est acceptée ou refusée, quand un poste de scan est attribué ou retiré, et quand un rappel de poste non démarré part. L'envoi par push ou SMS n'existe pas ; seul l'e-mail de rappel part, en plus.

## Côté candidat

### 1. Recevoir le code
`POST /api/benevoles/code/envoyer` (sans corps)

Envoie le code à l'adresse e-mail du compte. La réponse donne l'adresse **masquée** : `{ "status": "ok", "message": "Un code de vérification a été envoyé à a***@exemple.com.", "email": "a***@exemple.com" }`. Un invité, un membre d'une équipe, une personne qui a un rôle actif ou qui a déjà une demande est refusé **avant** l'envoi (aucun code n'est envoyé).

### 2. Déposer la demande
`POST /api/benevoles/demande`

```json
{ "code": "123456", "matricule": "KOUA1703980001", "numero": "0102030405", "message": "Disponible les trois jours" }
```

`code` est obligatoire. `matricule` n'est obligatoire que s'il n'est pas déjà dans le profil. Le code n'est consommé qu'**à la fin des vérifications** : un matricule inconnu ou une panne de l'API des PCO ne le fait pas perdre. Le profil est complété avec les informations de l'API des PCO (filière, niveau, genre) sans écraser l'existant. Seuls le matricule, la filière, le niveau, le genre et le numéro sont enregistrés : la date de naissance, l'adresse et les données de santé de l'API des PCO ne sont jamais lues.

Réponse 201 : `{ "status": "ok", "message": "...", "id_demande": 5, "statut": "en_attente" }`

### Voir ma demande
`GET /api/benevoles/demande` renvoie `{ "status": "ok", "candidatures": { "ouvertes": true, "ouverture": null, "cloture": "2027-01-21T00:00:00.000Z", "message": null }, "demande": { "id", "statut", "message", "cree_le", "decide_le", "motif_refus" } }`, ou `"demande": null` s'il n'y en a pas. Le motif n'est donné que pour une demande refusée. `candidatures.message` est rempli seulement quand les candidatures sont fermées (pas encore ouvertes ou closes) : le front l'affiche tel quel et cache le formulaire.

## Côté PCO et comité technique

### Liste des demandes
`GET /api/benevoles/demandes?statut=en_attente&q=kone&page=1&limite=50`

Autorisé pour les PCO et le comité technique. `statut` : `en_attente`, `rencontre_demandee`, `acceptee`, `refusee` ou `toutes` ; par défaut, les demandes **en cours** (en attente et rencontre demandée). Chaque ligne contient la personne (nom, prénom, e-mail, numéro, matricule, filière, niveau, genre), le message, le statut, les dates, et la rencontre (`rencontre` : `id`, `date_heure`, `lieu`) quand le candidat a été convoqué.

### Décider (comité technique, ou PCO avec le droit de modifier)

### Rencontre groupée
`POST /api/benevoles/rencontres`

```json
{ "ids_demandes": [3, 5, 8], "date_heure": "2027-01-10T10:00", "lieu": "Bureau du PCO", "note": "Apportez votre carte d'étudiant" }
```

De 1 à 50 demandes en cours. La date et le lieu sont saisis une seule fois : chaque candidat reçoit un e-mail et peut **répondre directement** à la personne connectée (adresse « répondre à »). Sans fuseau, l'heure est celle d'Abidjan. Statut des demandes : `rencontre_demandee` (peut être renvoyé avec une nouvelle rencontre). La réponse donne `id_rencontre` et `ids_demandes_sans_email` (candidats dont l'e-mail n'a pas pu partir). Si une demande est déjà traitée, rien n'est fait (`statut_invalide`, avec `details.ids_demandes`).

| Route | Effet |
|---|---|
| `POST /api/benevoles/demandes/{id}/rencontre` | Rencontre pour un seul candidat. Même corps que la rencontre groupée, sans `ids_demandes` : `{ "date_heure": "...", "lieu": "...", "note": "..." }`. |
| `POST /api/benevoles/demandes/{id}/accepter` | Donne le rôle `benevole` et le badge « Bénévole » (ardoise), envoyé par e-mail. Statut : `acceptee`. |
| `POST /api/benevoles/demandes/{id}/refuser` | Envoie un e-mail de refus. Corps facultatif : `{ "motif": "Effectif complet" }` (affiché au candidat et conservé). Statut : `refusee`. |

Si le badge ne peut pas être créé (service des badges indisponible, ou personne qui a déjà un badge d'un autre type), **l'acceptation est annulée** : aucun rôle ne reste et la demande reste en cours.

Une demande déjà acceptée ou refusée ne peut plus être modifiée (`statut_invalide`).

## Erreurs

| Code | HTTP | Signification |
|---|---|---|
| `candidatures_fermees` | 403 | Hors de la fenêtre des candidatures (message à afficher tel quel) |
| `non_connecte` | 401 | Jeton absent, expiré ou invalide (pour le jeton des participants, `JWT_SECRET` différent entre les deux services) |
| `invite_non_autorise` | 403 | Un invité ne peut pas être bénévole |
| `benevole_non_autorise` | 403 | Un bénévole ou candidat bénévole ne peut pas s'inscrire comme invité |
| `role_actif` | 403 | La personne a déjà un rôle actif |
| `email_different`, `email_deja_utilise`, `compte_existant` | 400 / 409 | Adresse qui ne correspond pas au compte, adresse prise, ou compte créé entre-temps |
| `deja_participant` | 403 | Membre d'une équipe (un participant sans équipe peut candidater) |
| `code_invalide` | 400 | Code absent, faux, expiré, déjà utilisé, ou reçu pour une autre adresse |
| `trop_de_codes`, `trop_d_essais` | 429 | Trop de codes demandés (3 par adresse) ou d'essais (5) |
| `matricule_requis`, `champ_invalide` | 400 | Matricule absent ou mal formé |
| `email_requis` | 400 | Le compte n'a pas d'adresse e-mail |
| `matricule_different` | 400 | Le matricule fourni diffère de celui du profil |
| `matricule_introuvable` | 404 | Inconnu de l'API des PCO |
| `matricule_deja_utilise` | 409 | Déjà utilisé par un autre compte |
| `demande_existante` | 409 | Une demande est déjà en cours, ou la personne est déjà bénévole |
| `acces_refuse` | 403 | Décision par une personne qui n'est ni du comité technique ni PCO avec le droit de modifier |
| `demande_introuvable` | 404 | Identifiant inconnu |
| `statut_invalide` | 409 | Demande déjà traitée |
| `badge_existant` | 409 | À l'acceptation : la personne a déjà un badge d'un autre type |
| `badges_indisponible` | 503 | Service des badges injoignable : réessayer |
| `email_echec` | 502 | La rencontre n'a pas pu être envoyée : réessayer |

## Où est le code

| Fichier | Rôle |
|---|---|
| `lib/benevoles.js` | Demande, rencontre (groupée), acceptation, refus, listes |
| `lib/dispositions.js` | Bénévoles acceptés, mises à disposition, scanners (voir `docs/api-scan.md`) |
| `src/app/api/benevoles/` | Les routes (dont `code/envoyer`, `rencontres`) |
| `lib/accesBenevole.js` | Inscription et connexion par code |
| `lib/profilBenevole.js` | Profil et préférences |
| `lib/notificationsBenevole.js` | Notifications (cloche) |
| `lib/verification.js` | Codes par e-mail (partagé avec les invités) |
| `lib/emails.js` | Modèles : rencontre, refus, bienvenue (badge « Bénévole ») |
| `lib/permissions.js` | `peutVoirDemandesBenevoles`, `peutDeciderBenevoles` |

## Limites connues

- Le sexe n'est pas demandé dans le formulaire : il est repris des listes du PCO (champ `genre`) lors du dépôt de la demande, quand le profil ne l'a pas encore.
- Le planning et les postes de scan sont dans `docs/api-scan.md`.
- Les tables de cette section demandent `database/scan/app_benevole.sql`, à lancer dans Supabase.
- Un bénévole qui a déjà un badge d'un autre type (par exemple un étudiant devenu organisateur) ne peut pas être accepté tant que ce badge n'est pas désactivé par le comité technique.
- Pas de période d'ouverture des candidatures : elles sont ouvertes en permanence.
- Rien ne garantit qu'un matricule appartient bien à la personne connectée (le nom n'est plus comparé) : c'est la rencontre avec le responsable qui le confirme. Un matricule ne peut être lié qu'à un seul compte.
