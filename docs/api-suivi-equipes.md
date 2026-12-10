# Suivi des équipes par catégorie

La liste est en lecture seule. Les décisions passent par cette API, qui contrôle les droits puis demande au service Python (`inscriptions-equipes`) de les appliquer.

| Route (`POST`) | Depuis l'état | Effet |
|---|---|---|
| `/api/suivi/equipes/{id}/valider` | `soumise`, `attente` | `validee` ; badges QR créés et envoyés par e-mail |
| `/api/suivi/equipes/{id}/refuser` avec `{ "motif" }` | `soumise`, `attente`, `validee` | `refusee` ; QR désactivés si besoin, membres prévenus, l'équipe peut corriger et resoumettre |
| `/api/suivi/equipes/{id}/attente` | `soumise` | `attente` (liste d'attente) ; membres prévenus |

Droits : responsable de la catégorie avec le droit de modifier, PCO, comité technique. Variables nécessaires : `EQUIPES_API_URL` et `ADMIN_API_KEY`. Avant le déploiement, lancer `inscriptions-equipes/sql/06_liste_attente.sql`.

## Route

`GET /api/suivi/equipes?categorie=1&etat=soumise&q=kone` (API principale, en-tête `Authorization: Bearer <jeton>`)

| Rôle | Catégories visibles |
|---|---|
| PCO, comité technique | toutes |
| Responsable de catégorie | la sienne |
| Autres | aucune (403) |

Paramètres facultatifs : `categorie` (identifiant), `etat` (`brouillon`, `soumise`, `attente`, `validee`, `refusee`), `q` (nom d'équipe, nom, prénoms ou matricule d'un membre).

## Réponse

```json
{ "status": "ok", "conditions_disponibles": true, "total": 1,
  "categories": [ { "id": 1, "titre": "Droit", "total": 3, "brouillon": 1, "soumise": 1, "validee": 1, "refusee": 0 } ],
  "equipes": [ { "id": 12, "nom": "Les Juristes", "etat": "brouillon",
    "categorie": { "id": 1, "titre": "Droit" }, "concours": { "id": 4, "titre": "..." },
    "cree_le": "...", "soumise_le": null, "validee_le": null, "motif_refus": null,
    "nombre_membres": 4, "min_membres": 6, "max_membres": 6, "places_restantes": 2,
    "conditions": [ { "code": "...", "libelle": "...", "ok": false, "detail": "..." } ],
    "membres": [ { "id_user": 30, "est_chef": true, "matricule": "...", "nom": "...", "prenom": "...",
                   "filiere": "SJAP", "niveau": "L2", "genre": "F", "email": "...", "numero": "..." } ] } ] }
```

Les compteurs de `categories` ne dépendent pas des filtres `etat` et `q`. La date de naissance n'est jamais renvoyée.

## Conditions des équipes

Elles viennent du service Python (`GET /api/admin/equipes`), pour que les règles restent à un seul endroit. Il faut sur l'API principale :

- `EQUIPES_API_URL` : adresse du service Python (sans `/api`) ;
- `ADMIN_API_KEY` : la même valeur que pour le service Python. Elle reste côté serveur.

Sans elles, ou si le service ne répond pas, la réponse contient `conditions_disponibles: false` et `conditions: null` : la liste reste utilisable. Les conditions sont gardées 30 secondes en mémoire.

## Affluence sur le site (temps réel)

`GET /api/suivi/affluence` (API principale, en-tête `Authorization: Bearer <jeton>`)

Réservé aux responsables : comité technique, PCO, responsables de catégorie et de commission (champ `affluence_voir` de `GET /api/droits`). Les autres reçoivent 403.

Compare ce qu'on attend à ce qu'on a réellement, d'après les scans d'entrée et de sortie de la journée de concours (qui repart à zéro à 5 h, heure d'Abidjan).

- `attendus` : badges actifs de la catégorie de personnes (une personne, un badge actif).
- `entres` : personnes ayant au moins une entrée valide aujourd'hui.
- `sur_place` : entrées dont le dernier passage du jour est une entrée.
- `sortis` : entrés puis ressortis.
- `absents` : attendus pas encore entrés (jamais négatif).

Un scan annulé n'est pas compté. Les badges de matériel sont ignorés.

```json
{
  "status": "ok",
  "mis_a_jour_le": "2026-12-09T10:15:00.000Z",
  "depuis": "2026-12-09T05:00:00.000Z",
  "total": { "attendus": 420, "entres": 310, "sur_place": 280, "sortis": 30, "absents": 110 },
  "par_type": [
    { "type": "participant", "libelle": "Participants", "attendus": 300, "entres": 240, "sur_place": 215, "sortis": 25, "absents": 60 }
  ]
}
```

La réponse est mise en mémoire 15 s côté serveur : le front peut interroger toutes les 30 s sans surcharger la base.

## Présences sur toute la durée du concours

`GET /api/suivi/presences` (API principale, en-tête `Authorization: Bearer <jeton>`)

Réservé au comité technique (champ `presences_voir` de `GET /api/droits`), les autres reçoivent 403. Limité à 20 appels par minute.

Une personne est présente un jour si elle a au moins une entrée valide ce jour-là. Elle est « présente tous les jours » si c'est vrai pour chacun des jours demandés. Le jour de concours repart à zéro à 5 h (heure d'Abidjan) : le jour `2027-01-27` va de 05:00 ce jour-là à 05:00 le lendemain. Un scan annulé n'est pas compté. Un badge réémis ne crée pas une deuxième personne.

Paramètres, tous facultatifs :

| Paramètre | Rôle |
|---|---|
| `type` | `participant`, `invite` (par défaut), `jure`, `encadreur`, `formateur`, `organisateur`, `partenaire` |
| `filiere` | par exemple `MIAGE` (casse sans importance, comparaison exacte) |
| `niveau` | par exemple `L2` |
| `jours` | jours de concours `AAAA-MM-JJ` séparés par des virgules. Par défaut : la variable `INVITES_JOURS` |
| `format` | `json` (par défaut) ou `csv` (fichier téléchargeable, séparateur `;`, lisible dans Excel) |

Exemple : `GET /api/suivi/presences?type=invite&filiere=MIAGE&niveau=L2`

```json
{
  "status": "ok", "type": "invite", "filiere": "MIAGE", "niveau": "L2",
  "jours": ["2027-01-27", "2027-01-28", "2027-01-29", "2027-01-30"],
  "total": 42, "presents_tous_les_jours": 17,
  "personnes": [
    {
      "id": 12, "nom": "KONE", "prenom": "Awa", "matricule": "...", "filiere": "MIAGE", "niveau": "L2", "email": "...",
      "nombre_jours_presents": 4, "present_tous_les_jours": true,
      "jours": [
        { "jour": "2027-01-27", "present": true, "premiere_entree": "2027-01-27T08:05:00.000Z", "derniere_sortie": "2027-01-27T17:40:00.000Z" }
      ]
    }
  ]
}
```

Les personnes présentes tous les jours viennent en premier. `derniere_sortie` est `null` quand la sortie n'a pas été scannée : le temps passé sur place n'est alors pas calculé plutôt qu'inventé.

## Assiduité aux formations

Règle commune aux deux routes ci-dessous :
- Une séance compte quand elle est terminée (date et heure de fin passées, heure d'Abidjan). Les séances à venir ne comptent pas.
- Chaque membre d'une équipe est convoqué à toutes les séances de la catégorie de l'équipe.
- Présent = badge scanné au poste de présence de la séance, scan non annulé. Une séance sans scan est une absence. Un badge réémis ne crée pas une deuxième personne.
- `taux` = présences divisées par présences attendues, en pourcentage entier. `null` quand aucune séance n'est terminée : rien n'est inventé.

### Par équipe (responsables) : `GET /api/formations/assiduite?categorie=1`

API principale, jeton du personnel. Responsable de catégorie : sa catégorie ; PCO et comité technique : toutes. Sans droit de suivre les équipes : 403.

```json
{
  "status": "ok",
  "categories": [{ "id": 1, "titre": "Informatique", "nombre_seances": 3 }],
  "total": 12,
  "equipes": [
    {
      "id": 5, "nom": "Les Alpha", "categorie": { "id": 1, "titre": "Informatique" },
      "nombre_seances": 3, "nombre_membres": 5, "taux": 80,
      "membres": [{ "id_user": 9, "nom": "KONE", "prenom": "Awa", "matricule": "...", "presents": 3, "absents": 0, "taux": 100 }]
    }
  ]
}
```

### Pour le participant : `GET /api/espace/assiduite`

Service des inscriptions (FastAPI), jeton du candidat (le même que `GET /api/espace`). Une entrée par équipe active du candidat.

```json
{
  "equipes": [
    {
      "id": 5, "nom": "Les Alpha", "categorie": "Informatique", "nombre_seances": 3,
      "moi": {
        "presents": 2, "taux": 67,
        "seances": [{ "id": 1, "titre": "Atelier 1", "date": "2027-01-20", "heure_debut": "09:00", "heure_fin": "11:00", "lieu": "Salle A", "present": true, "heure_presence": "2027-01-20T09:04:00+00:00" }]
      },
      "equipe": { "taux": 73, "membres": [{ "prenom": "Awa", "nom_initiale": "K", "moi": true, "presents": 2, "taux": 67 }] }
    }
  ]
}
```

Le participant ne voit des autres membres que le prénom, l'initiale du nom et leur taux.

## Statut d'une séance : démarrer, clôturer, annuler, rouvrir

À lancer d'abord dans Supabase, avant de déployer : `database/scan/statut_seance.sql` (ajoute `statut`, `motif_statut`, `statut_le`, `statut_par`, `demarree_le` à `seance`; relançable sans risque). Sans ce script, les routes de formation et d'assiduité répondent par une erreur.

Le début et la fin se décident **à la main**. Une séance doit être démarrée pour recevoir des scans de présence. Statut enregistré (`statut`) : `prevue` (au départ), `en_cours`, `cloturee`, `annulee`.

Le serveur ajoute `etat` à chaque séance (`GET /api/formations`, `GET /api/formations/mes-seances`, création et modification), déduit du statut et de l'heure d'Abidjan :

| `etat` | Sens |
|---|---|
| `a_venir` | prévue, pas démarrée, l'heure de fin n'est pas passée |
| `non_demarree` | prévue, jamais démarrée, l'heure de fin est passée : n'entre pas dans l'assiduité |
| `en_cours` | démarrée à la main, l'heure de fin n'est pas passée |
| `terminee` | démarrée, l'heure de fin est passée (sans heure de fin : fin de journée) |
| `cloturee` | close à la main |
| `annulee` | annulée avec un motif : ignorée dans l'assiduité |

Une séance compte dans l'assiduité si elle a été démarrée puis terminée ou clôturée. Une séance jamais démarrée ou annulée ne compte jamais.

Routes (POST, API principale) :

| Route | Qui | Effet |
|---|---|---|
| `POST /api/formations/{id}/demarrer` | formateur de la séance, responsables de la catégorie (droit de modifier), PCO, comité technique | statut `en_cours` : la présence peut être scannée. Refusé si annulée, clôturée ou déjà démarrée. |
| `POST /api/formations/{id}/cloturer` | idem | statut `cloturee` : compte comme terminée tout de suite, plus aucun scan. Refusé si non démarrée. |
| `POST /api/formations/{id}/annuler` `{ "motif": "...", "notifier": true }` | responsables de la catégorie (droit de modifier), PCO, comité technique | motif obligatoire (3 à 300 caractères). Retire les postes de présence à venir (les bénévoles reçoivent une notification), prévient les participants par e-mail sauf `notifier: false`. Réponse : `postes_retires`, `notification`. |
| `POST /api/formations/{id}/rouvrir` `{ "notifier": true }` | responsables de la catégorie, PCO, comité technique | une séance clôturée repasse `en_cours` ; une séance annulée repasse `prevue` et les participants sont prévenus. Les postes retirés à l'annulation ne reviennent pas : à réattribuer. |

Effets sur le scan : un scan de présence est refusé tant que la séance n'est pas démarrée (`formation_non_demarree`), ou si elle est annulée (`formation_annulee`) ou clôturée (`formation_cloturee`). On ne peut plus attribuer de poste de présence à une séance annulée ou clôturée (409 `formation_close`). Le moment exact reste borné par la plage horaire du poste.
Erreurs : 409 `statut_invalide`.

## Accès des comités Communication et Sécurité

Les membres de ces deux commissions (`resp_commission`) ont, en consultation seulement : le tableau de bord avec le nombre de personnes sur le site, et le calendrier des formations (`GET /api/formations`). Ils ne créent ni ne modifient rien et ne voient ni les listes de présence, ni les équipes. Le front lit `formations_presences` pour afficher ou non l'assiduité.
