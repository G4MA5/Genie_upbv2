# Suivi des équipes par catégorie

Lecture seule. La validation et le refus des équipes restent dans le service Python (`inscriptions-equipes`).

## Route

`GET /api/suivi/equipes?categorie=1&etat=soumise&q=kone` (API principale, en-tête `Authorization: Bearer <jeton>`)

| Rôle | Catégories visibles |
|---|---|
| PCO, comité technique | toutes |
| Responsable de catégorie | la sienne |
| Autres | aucune (403) |

Paramètres facultatifs : `categorie` (identifiant), `etat` (`brouillon`, `soumise`, `validee`, `refusee`), `q` (nom d'équipe, nom, prénoms ou matricule d'un membre).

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
