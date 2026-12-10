# API des bénévoles acceptés, postes et plannings de scan

Suite de `docs/api-benevoles.md`. Conception : `docs/parcours-benevole-scan.md`.

Ces routes tournent sur l'**API principale** (`SERVICE=api`). Elles demandent d'être **connecté** (`Authorization: Bearer <jeton>`). Les modifications se font en `POST` (le CORS n'autorise que `GET` et `POST`).

## Prérequis

- `database/scan/postes_materiel_benevoles.sql` et `database/scan/rattrapage_formations_notifications.sql` sont lancés dans Supabase.
- Les horaires des repas sont remplis (table `horaire_repas`), ou fixés avec `POST /api/scan/horaires-repas`.

## Qui fait quoi

| Action | Qui |
|---|---|
| Voir les bénévoles acceptés | PCO, comité technique, responsable Logistique |
| Les mettre à disposition (ajouter, retirer, réactiver) | Responsable Logistique **avec le droit de modifier**, comité technique |
| Voir les scanners et les plannings | PCO, comité technique |
| Attribuer, retirer un poste, fixer les horaires de repas | Comité technique |
| Voir son poste et les horaires de repas | Toute personne connectée ayant un rôle (le poste : les personnes pouvant scanner) |

## Bénévoles acceptés et mise à disposition

### Liste
`GET /api/benevoles?q=kone&disposition=sans&page=1&limite=50`

`disposition` : `sans` (pas encore répartis) ou un rôle (`securite`, `repas`, `categorie`, `scanner`). Chaque ligne : la personne (nom, prénom, e-mail, numéro, matricule, genre, filière, niveau) et ses mises à disposition actives.

### Mettre à disposition
`POST /api/benevoles/{id_user}/dispositions`

```json
{ "role": "scanner", "commission": "technique" }
```
ou
```json
{ "role": "categorie", "id_categorie": 2 }
```

Rôles : `securite`, `repas`, `categorie` (demande une catégorie), `scanner`. Rattachement : **une commission** (`securite`, `technique`, `logistique`, `communication`) **ou une catégorie**, jamais les deux. Une personne peut cumuler plusieurs rôles. Redemander une mise à disposition retirée la réactive.

### Retirer / réactiver
- `POST /api/benevoles/dispositions/{id}/retirer` : si c'était le dernier moyen de scanner de la personne, ses postes à venir sont annulés (`plages_annulees`).
- `POST /api/benevoles/dispositions/{id}/reactiver` : les postes annulés ne reviennent pas.

### Scanners
`GET /api/benevoles/scanners?q=kone` : tous les bénévoles ayant le rôle `scanner`, quel que soit leur rattachement, avec `poste_actuel` et `prochaines_plages`.

## Postes et planning

Types de poste : `entree`, `sortie`, `repas` (avec `contexte_repas` : `petit_dejeuner`, `dejeuner`, `diner`), `materiel`, `presence_formation` (avec `id_seance`).

### Attribuer un poste
`POST /api/scan/planning`

```json
{ "id_user": 3, "type_poste": "repas", "contexte_repas": "dejeuner", "debut": "2027-01-27T11:30", "fin": "2027-01-27T14:30" }
```

Une plage dure 24 heures au plus. Une personne n'a **qu'un poste à la fois** (`plage_en_conflit`). La personne doit pouvoir scanner : bénévole avec le rôle `scanner`, ou PCO, responsable de catégorie, comité technique (`pas_scanner` sinon).

### Planning
`GET /api/scan/planning?id_user=3&type_poste=entree&du=2027-01-27T00:00&au=2027-01-28T00:00&annulees=true&page=1&limite=50`

### Retirer un poste
`POST /api/scan/planning/{id}/annuler` : la plage est annulée, pas supprimée. Impossible sur une plage terminée.

### Mon poste
`GET /api/scan/mon-poste` : `poste` (plage en cours, avec `horaire_repas` pour un repas), `prochaines`, et, sans poste, `code` et `message` à afficher :

| `code` | Message |
|---|---|
| `pas_scanner` | Vous n'avez pas de poste de scan. Passez voir la commission Logistique. |
| `pas_de_poste` | Vous n'avez pas de poste de scan en ce moment. Passez voir le comité technique. |

### Horaires des repas
- `GET /api/scan/horaires-repas` : les trois horaires (les mêmes pour tous). Un repas sans horaire a `heure_debut` et `heure_fin` à `null`.
- `POST /api/scan/horaires-repas` : `{ "contexte": "dejeuner", "heure_debut": "12:00", "heure_fin": "14:00" }`.

## Scanner

### Enregistrer un scan
`POST /api/scan` avec `{ "jeton": "<contenu du QR>" }`.

Le **poste en cours** de la personne connectée décide de ce que le scan veut dire. Sans poste en cours : `403` avec `code` (`pas_scanner` ou `pas_de_poste`) et le `message` à afficher.

La réponse (`200`) a toujours la même forme :

| Champ | Sens |
|---|---|
| `resultat` | `accepte`, `deja` ou `refuse` |
| `couleur` | `vert` (accepté, enregistré), `orange` (déjà fait ou incohérent, non enregistré), `rouge` (refusé, non enregistré) |
| `enregistre` | `true` seulement pour le vert |
| `message` | Texte à afficher en grand |
| `code` | Cause (orange et rouge) |
| `personne` | `nom`, `prenom`, `type_badge` quand le badge est reconnu |
| `poste` | Type du poste utilisé |
| `id_scan` | Identifiant du scan enregistré (vert) |
| `billet` | Numéro du badge scanné (absent si le badge est inconnu) |
| `profil` | `{ type_badge, filiere, niveau, genre }` de la personne ; le front compose l'affichage (« UPB · Étudiante ») : l'établissement n'est pas une donnée du serveur |
| `premier_scan` | Pour « déjà scanné » : `{ date_heure, par: { nom, prenom }, poste }` du scan déjà fait (celui du jour, ou de la séance pour une présence) |

Règles par poste (les mêmes que dans le parcours) :

| Poste | Situation | Résultat |
|---|---|---|
| Entrée | Première entrée, ou entrée après une sortie | Vert « Entrée enregistrée » |
| Entrée | Nouvelle entrée sans sortie entre les deux | Orange `deja_entre` |
| Sortie | Après une entrée | Vert « Sortie enregistrée » |
| Sortie | Aucune entrée du jour | Orange `pas_entre` |
| Sortie | Déjà sorti | Orange `deja_sorti` |
| Repas | Entrée du jour, dans l'horaire du contexte, premier passage | Vert « Repas validé » |
| Repas | Badge invité | Rouge `pas_de_repas` |
| Repas | Aucune entrée aujourd'hui | Rouge `pas_entre` |
| Repas | Déjà servi pour ce créneau | Orange `deja_servi` |
| Repas | Hors de tout horaire | Rouge `hors_horaire` |
| Repas | Horaires non fixés | Rouge `horaires_absents` |
| Repas | Le repas en cours n'est pas celui du bénévole | Rouge `mauvais_contexte` (voir plus bas) |
| Présence formation | Première présence à cette formation | Vert « Présence enregistrée » |
| Présence formation | Déjà présent | Orange `deja_present` |
| Tous | QR inconnu | Rouge `badge_inconnu` |
| Tous | Badge désactivé | Rouge `badge_desactive` |
| Matériel | Ce poste a son propre écran | Rouge `poste_materiel` |

La journée repart à zéro à **5 h, heure d'Abidjan**. L'invité peut entrer et sortir, pas manger. Tous les participants peuvent assister à toute formation.

**Mauvais contexte** : le scan n'est pas enregistré. La réponse contient `redirection` : un message et la liste des bénévoles de service au bon contexte (`benevoles`). Le bénévole et le comité technique reçoivent un e-mail, au plus un toutes les 30 minutes par plage ; une panne d'envoi ne bloque jamais le scan. La trace est dans `alerte_scan`.

### Mes derniers scans
`GET /api/scan/mes-scans?limite=20&du=&au=&resultat=` : l'historique de la personne connectée, scans acceptés **et tentatives sans effet**, du plus récent au plus ancien (`limite` 200 au plus ; `du` et `au` en ISO ; `resultat` : `valide`, `deja_scanne` ou `refuse`). Chaque ligne : `cle` (unique partout), `id`, `origine` (`scan` ou `tentative`), `resultat`, `message` (motif d'un refus), `code`, `type_event`, `poste`, `date_heure`, `annule`, `personne`. Seuls les scans d'`origine: "scan"` s'annulent. Les tentatives viennent de `scan_tentative` (`database/scan/app_benevole.sql`), alimentée à partir de maintenant.

`GET /api/scan/mon-planning?du=&au=` : toutes les plages de la période, terminées comprises (par défaut la journée de concours en cours, de 5 h à 5 h). Chaque plage : `id`, `debut`, `fin`, `type_poste`, `libelle` (« Entrée », « Repas (déjeuner) », titre de la formation), `contexte_repas`, `formation`, `lieu` (celui de la formation), `horaire_repas`, `statut` (`a_venir`, `en_cours`, `termine`), `stats: { valides, deja_scannes, refuses }`. La réponse contient aussi `stats: { postes, heures, scans }`. Pas de champ `equipe` : une plage de scan n'est pas rattachée à une équipe. Heures en UTC.

`GET /api/scan/mes-stats?jour=2026-12-07` : `{ jour, postes, heures, scans }` pour une journée de concours (par défaut aujourd'hui).

### Corriger un scan (comité technique)
`POST /api/scan/activites/{id}/annuler` avec `{ "motif": "Badge scanné par erreur" }` (motif obligatoire). Le scan reste en base, marqué annulé : il n'est plus compté dans les règles ci-dessus.

## Scan sans connexion

L'application de scan est installable sur le téléphone (voir `docs/prompt-front-scan.md`) et doit continuer à scanner sans réseau. Le principe : le téléphone garde un **instantané**, enregistre les scans localement, puis les envoie à la reconnexion. **Le serveur a le dernier mot** : il rejoue chaque scan à son heure réelle, avec les mêmes règles qu'en ligne.

Prérequis : `database/scan/hors_ligne.sql` lancé (colonnes `id_client` et `synchronise_le` de `activite`).

### Instantané
`GET /api/scan/hors-ligne` : `maintenant_serveur` (pour corriger l'horloge du téléphone), `poste` et `prochaines` (comme `mon-poste`), `horaires_repas`, `jetons_desactives` (les badges désactivés : seuls ces jetons sont donnés, jamais ceux des badges actifs). À rafraîchir à la connexion et toutes les 5 minutes.

### Synchronisation
`POST /api/scan/synchroniser`

```json
{ "scans": [ { "id_client": "<uuid créé sur l'appareil>", "jeton": "<QR>", "scanne_le": "2027-01-27T08:12:30Z" } ] }
```

De 1 à 100 scans. La réponse a `resultats` dans l'ordre d'envoi, chacun avec `id_client`, `statut` et `resultat` :

| `statut` | Sens | Que fait l'appareil |
|---|---|---|
| `enregistre` | Accepté et enregistré | Retire de la file |
| `deja_recu` | Déjà synchronisé (même `id_client`) | Retire de la file |
| `refuse` | Orange ou rouge, non enregistré (doublon d'entrée, badge désactivé depuis, poste retiré...) | Retire de la file et range dans « À vérifier » |
| `erreur` | Problème temporaire du serveur | Garde dans la file, réessaie |

Règles : les scans sont rejoués **dans l'ordre de leur heure** ; le poste pris en compte est celui qui était valable **à l'heure du scan** ; un scan daté dans le futur (plus de 2 minutes) ou de plus de 72 heures est refusé ; aucun e-mail de mauvais contexte n'est envoyé pour un scan rejoué ; un même `id_client` n'est enregistré qu'une fois.

### Limites
- Le **matériel** demande une connexion (chef d'équipe, équipe, remplacements).
- Hors ligne, l'appareil ne connaît ni le nom de la personne scannée, ni l'état de sa journée côté serveur : il affiche « enregistré sur le téléphone, à confirmer ». Deux appareils qui scannent le même badge hors ligne ne le savent qu'à la synchronisation : le second scan est alors refusé et signalé « À vérifier ».
- Les changements (poste retiré, badge désactivé) n'arrivent sur un appareil qu'à sa prochaine mise à jour de l'instantané.

## Rappel de planning

Quand une plage de poste a commencé depuis plus de **15 minutes** (variable `RAPPEL_DELAI_MINUTES`, de 1 à 120) sans aucun scan, le **bénévole** et le **comité technique** sont prévenus par e-mail, **une seule fois par plage**. Le comité technique reçoit un seul e-mail avec la liste des postes en retard. Une plage attribuée après le délai ne déclenche pas de rappel. Chaque rappel est tracé dans `alerte_scan` (type `rappel_planning`) ; `planning_scan.rappel_envoye_le` marque les plages déjà examinées.

Un scan compte dès qu'il porte sur la plage : scan de présence ou de repas, ou mouvement de matériel.

### Déclenchement
`GET` ou `POST /api/interne/rappels` : route interne, protégée par la clé `CRON_SECRET` (16 caractères au moins), envoyée dans `Authorization: Bearer <clé>` ou dans `X-Cron-Key`. À appeler **toutes les 5 minutes** par une tâche planifiée. Réponse : `plages_examinees`, `rappels`, `envoyes_aux_benevoles`, `envoyes_au_comite`.

Deux façons de la planifier (rien n'est configuré automatiquement) :
- **Vercel Cron** : ajouter dans `vercel.json` un bloc `"crons": [{ "path": "/api/interne/rappels", "schedule": "*/5 * * * *" }]` et définir `CRON_SECRET` (Vercel l'envoie en `Bearer`). Attention : un compte Vercel **Hobby** n'accepte que **un passage par jour** et refuse le déploiement avec un horaire plus fréquent.
- **Service de ping externe** (par exemple cron-job.org, gratuit) : requête `GET` toutes les 5 minutes vers `https://<API>/api/interne/rappels` avec l'en-tête `X-Cron-Key`.

## Formations

Les formations sont **créées par les responsables de catégorie** pour leur catégorie. Le comité technique et les PCO (avec le droit de modifier) le peuvent aussi, pour toutes les catégories. Un responsable de catégorie doit avoir **le droit de modifier** (deux par catégorie au plus, voir `docs/api-personnel.md`). Les participants de la catégorie sont **prévenus par e-mail** ; le SMS ou WhatsApp via Brevo viendra plus tard (la colonne `canal` de `alerte_scan` est prête).

### Créer
`POST /api/formations`

```json
{ "titre": "Introduction à React", "date_seance": "2027-01-27", "heure_debut": "09:00", "heure_fin": "11:00",
  "lieu": "Salle 3", "lien_visio": "https://...", "id_formateur": 7 }
```

`titre` et `date_seance` sont obligatoires. `id_categorie` est facultatif pour un responsable d'une seule catégorie, obligatoire sinon. `id_formateur` : une personne qui a le rôle `formateur`. `"notifier": false` crée sans prévenir. Réponse `201` avec `formation` et `notification` (`destinataires`, `envoyes`, `echecs`).

**Participants prévenus** : les membres actifs des équipes **soumises ou validées** des concours de la catégorie, une fois par adresse e-mail. Chaque envoi est tracé dans `alerte_scan` (type `formation`). Une adresse en échec n'arrête pas les autres.

### Modifier
`POST /api/formations/{id}/modifier` avec les champs à changer. Les participants sont prévenus par défaut si la date, l'heure, le lieu ou le lien changent ; `"notifier": true` renvoie l'annonce sans autre changement, `false` ne prévient personne.

### Lister
`GET /api/formations?id_categorie=2&du=2027-01-27&au=2027-01-30&page=1&limite=50` : toutes pour le comité technique et les PCO, celles de leurs catégories pour les responsables de catégorie. Chaque ligne contient la catégorie et le formateur.

### Espace formateur

`GET /api/formations/mes-seances?du=2027-01-01&au=2027-01-31` (`du` et `au` facultatifs) : les séances dont la personne connectée est le formateur désigné, triées par date et heure. Réservé au rôle `formateur` (sinon 403 `acces_refuse`). Pas de pagination. Réponse :

```json
{ "status": "ok", "total": 2,
  "seances": [ { "id": 12, "id_categorie": 2, "id_formateur": 7, "titre": "Introduction à React",
                 "date_seance": "2027-01-27", "heure_debut": "09:00", "heure_fin": "11:00",
                 "lieu": "Salle 3", "lien_visio": null, "categorie": "Développement web", "presents": 18 } ] }
```

Les heures sont au format `HH:MM` (ou `null`). `GET /api/formations` renvoie encore `HH:MM:SS` : le front coupe aux 5 premiers caractères.

`GET /api/formations/{id}/presences` : les présences d'une séance, `{ seance: { id, titre, date_seance }, total, presences: [ { id, date_heure, personne: { id, nom, prenom, matricule } } ] }`. Visible par le formateur de la séance, les responsables de sa catégorie, les PCO et le comité technique. Une présence annulée n'est pas listée.

Le formateur n'a aucun droit d'administration : après la connexion, le front le reconnaît avec `droits.roles` (`role: "formateur"`) et l'envoie vers `/formateur/dashboard`, pas vers `/scan`.

### Poste de présence
Pour enregistrer les présences, le comité technique attribue un poste `presence_formation` avec `id_seance` (voir « Postes et planning »).

## Matériel

Un **QR par type** d'élément (kit de la catégorie technologie, t-shirt...), enregistré par le comité technique. **Aucune quantité n'est saisie** : `quantite_par = equipe` donne un exemplaire par équipe (le kit), `quantite_par = membre` autant que de membres actifs de l'équipe (le t-shirt). **Seul le chef d'équipe reçoit du matériel** : seul son badge est scanné (le chef est `equipe.id_chef`). L'équipe doit être **validée**.

### Types (comité technique ; consultation : PCO, Logistique)
- `GET /api/materiel/types` : les types, avec `stock_initial`, `stock_disponible`, `sorti`, `defectueux` et `a_remplacer`.
- `POST /api/materiel/types` : `{ "nom": "Kit technologie", "stock_initial": 120, "description": "...", "id_categorie": 2, "quantite_par": "equipe" }`. `stock_initial` est **obligatoire** (0 ou plus). `id_categorie` (facultatif) réserve le type aux équipes de cette catégorie.
- `POST /api/materiel/types/{id}/stock` : `{ "stock_initial": 150 }` change le stock de départ (réapprovisionnement). Refusé (409 `stock_insuffisant`) s'il est inférieur à ce qui est déjà sorti et non rendu en bon état.
- `POST /api/materiel/types/{id}/desactiver` et `.../reactiver` : un type désactivé n'est plus accepté au scan.
- `GET /api/materiel/types/{id}/qr` : image PNG du QR à imprimer (appel avec le jeton de connexion).

### Remise et retour (poste Matériel en cours)
`POST /api/scan/materiel`

```json
{ "sens": "remise", "jeton_badge": "<QR du chef>", "jeton_type": "<QR du type>" }
{ "sens": "retour", "jeton_badge": "<QR du chef>", "jeton_type": "<QR du type>", "etat": "defectueux" }
```

Même réponse que `POST /api/scan` (vert, orange, rouge), avec `personne`, `equipe` et `element`.

| Sens | Situation | Résultat |
|---|---|---|
| Remise | Première remise du type à l'équipe | Vert (la quantité est calculée) |
| Remise | Déjà remis, rien à remplacer | Orange `deja_remis` |
| Remise | Déjà remis, un défectueux rendu n'est pas remplacé | Vert « Remplacement remis » (un exemplaire par scan) |
| Retour | Équipe qui n'a rien reçu de ce type | Orange `non_remis` |
| Retour | Tout est déjà rendu | Orange `tout_rendu` |
| Retour `bon` | | Vert « Retour enregistré » |
| Retour `defectueux` | | Vert, avec `remplacement_possible: true` : proposer à l'écran un remplacement, confirmé en renvoyant une **remise** avec les mêmes jetons |
| Les deux | Badge qui n'est pas celui d'un chef d'équipe | Rouge `pas_chef` |
| Remise | Stock insuffisant ou épuisé | Rouge `stock_insuffisant` |
| Les deux | Équipe non validée | Rouge `equipe_non_validee` |
| Les deux | Type réservé à une autre catégorie | Rouge `autre_categorie` |
| Les deux | QR inconnu, badge inconnu ou désactivé, type désactivé | Rouge |

Un retour compte **un exemplaire par scan** : pour deux t-shirts abîmés, on scanne deux fois, et chaque scan propose un remplacement.

### Défectueux
### Stock
`stock_disponible = stock_initial - remis + rendus en bon état`. Chaque remise (y compris un remplacement) diminue le stock ; un retour `bon` le rétablit ; un retour `defectueux` **ne revient pas en stock**. Quand le stock ne suffit pas, la remise est refusée en rouge avec `stock_insuffisant` et `stock_disponible`. `sorti` est le nombre d'exemplaires actuellement chez les équipes. Les types enregistrés avant le suivi du stock ont `stock_initial: null` et `stock_disponible: null` : rien ne les bloque tant que le stock n'est pas renseigné. Le script `database/scan/stock_materiel.sql` est à lancer dans Supabase avant.

Deux scans de remise simultanés sur le dernier exemplaire peuvent tous deux passer ; l'écart reste d'un exemplaire et se voit dans le bilan.

### Défectueux
Un défectueux est **compté** et ne revient pas en stock. `GET /api/materiel/bilan` donne, par type, `defectueux`, `remplaces` et `a_remplacer` ; `?id_type=3` ajoute le détail par équipe. Visible du comité technique, des PCO et de la commission Logistique (`droits().materiel_voir`). Aucun e-mail n'est envoyé pour l'instant.

## Erreurs

| Code | HTTP | Signification |
|---|---|---|
| `mauvais_poste` | 403 | Le poste en cours n'est pas un poste Matériel |
| `categorie_requise` | 400 | Catégorie à indiquer pour la formation |
| `pas_formateur` | 409 | La personne n'a pas le rôle de formateur |
| `type_existant` | 409 | Un type de ce nom existe déjà |
| `type_introuvable` | 404 | Identifiant de type inconnu |
| `pas_scanner`, `pas_de_poste` | 403 | La personne n'a pas de poste de scan en ce moment |
| `scan_introuvable` | 404 | Identifiant de scan inconnu |
| `acces_refuse` | 403 | Droit insuffisant |
| `champ_invalide` | 400 | Champ absent ou mal formé |
| `rattachement_invalide` | 400 | Ni commission ni catégorie, ou les deux, ou rôle `categorie` sans catégorie |
| `plage_invalide` | 400 | Fin avant le début, ou plage de plus de 24 h |
| `pas_benevole` | 409 | La personne n'est pas un bénévole accepté |
| `disposition_existante` | 409 | Mise à disposition déjà active |
| `pas_scanner` | 409 | La personne ne peut pas recevoir de poste |
| `plage_en_conflit` | 409 | La personne a déjà un poste sur cette plage |
| `statut_invalide` | 409 | Déjà retirée, déjà annulée, plage terminée |
| `disposition_introuvable`, `plage_introuvable`, `formation_introuvable`, `categorie_introuvable`, `personne_introuvable` | 404 | Identifiant inconnu |

## Où est le code

| Fichier | Rôle |
|---|---|
| `lib/dispositions.js` | Bénévoles acceptés, mises à disposition, scanners, `peutScanner` |
| `lib/scanPostes.js` | Plannings, mon poste, horaires de repas |
| `lib/scans.js` | Enregistrement des scans, règles, mauvais contexte, correction |
| `lib/materiel.js` | Types de matériel, QR, remises, retours, bilan |
| `lib/formations.js` | Formations et notification des participants |
| `lib/rappels.js` | Rappel des postes non ouverts |
| `lib/scansHorsLigne.js` | Instantané pour l'appareil et synchronisation des scans hors ligne |
| `lib/permissions.js` | `peutVoirBenevoles`, `peutRepartirBenevoles`, `peutVoirPostes`, `peutGererPostes` |
| `src/app/api/benevoles/`, `src/app/api/scan/` | Les routes |

## Pas encore fait

- Un e-mail aux Logistique, comité technique et PCO quand un objet est rendu défectueux (aujourd'hui, seul le bilan le montre).
- Les notifications par **SMS ou WhatsApp** (Brevo) : seul l'e-mail est en place.
- La **planification** du rappel (voir « Rappel de planning ») : le code est prêt, la tâche planifiée est à brancher.
- Deux scans lus exactement en même temps pour le même badge pourraient passer tous les deux : la vérification se fait avant l'enregistrement, sans verrou.
