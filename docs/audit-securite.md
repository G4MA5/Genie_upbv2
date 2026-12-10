# Audit de sécurité et de cohérence

Périmètre : pages d'administration, scan, espace formateur, application bénévole
(backend Next.js, front Vite/React). Les inscriptions des équipes (service Python)
ne sont revues que sur l'authentification et l'accès à la base.

## 1. Corrigé pendant l'audit

| Sujet | Risque | Correction |
|---|---|---|
| Recherches `q` dans personnel, badges, bénévoles, formateurs | Injection dans les filtres PostgREST (`.or()` construit par concaténation : `x,id.gt.0` ajoute une condition) | `lib/recherche.js` : le texte est nettoyé avant d'entrer dans le filtre, longueur bornée, trois conditions exactement |
| Jeton de session bénévole | Un compte ayant un compte Supabase pouvait aussi s'authentifier avec un jeton bénévole plus faible (30 jours) | `lib/auth.js` refuse ce jeton pour tout compte ayant un `user_id` |
| Liste hors ligne | Un bénévole sans droit de scanner recevait quand même la liste des billets | `lib/scansHorsLigne.js` renvoie une liste vide si `pas_scanner` |
| `/api/forgot` | Énumération de comptes, envoi massif d'e-mails, message d'erreur interne renvoyé | Limites par adresse et par e-mail, réponse identique dans tous les cas, plus de `error.message` |
| Adresse du visiteur (`adresseIp`) | Le début de `X-Forwarded-For` est écrit par le visiteur : changer l'en-tête à chaque appel contournait toutes les limites | `lib/http.js` : `x-vercel-forwarded-for`, puis `x-real-ip`, puis la dernière adresse de `x-forwarded-for` |
| Cache du front | Données d'un compte visibles après changement de compte ; listes périmées après une modification dans une autre page | `viderCache()` à la déconnexion, identité de session dans les clés, `invaliderFamille()` (personnes, postes, formations, matériel) |
| Application bénévole | Chiffres, profil, notifications et planning calculés ou supposés côté front | Tout vient maintenant du serveur : `moi`, `mon-planning`, `mes-stats`, `notifications`, `premier_scan`, `billet`, `profil`. Absence de donnée affichée « Non renseigné » |
| Requêtes inutiles | Rafales à chaque retour d'onglet, compteur limité à 20 lignes | Fraîcheur de 20 s sur poste et historique, ressources en cache (profil 5 min, planning 60 s, stats 30 s), invalidation ciblée après un scan |
| Choix d'un formateur | Chargeait toute la liste du personnel (donnée sensible) | `GET /api/formations/formateurs` : nom et prénom seulement |

## 2. À traiter par vous (non corrigé, décision ou action externe)

Par gravité décroissante.

1. **Anciennes routes publiques `concours_inscription` et `inscription`** : supprimées
   (aucun appel dans le front, remplacées par le service Python et `invites/inscription`).
2. **Limiteur de débit et caches en mémoire.** Chaque instance serverless a son propre
   compteur : un attaquant qui tombe sur plusieurs instances multiplie ses essais.
   Pour un vrai plafond, passer à un stockage partagé (Redis/Upstash ou table Supabase).
   Les codes à 6 chiffres restent protégés par le nombre d'essais enregistré en base,
   qui lui est partagé.
3. **Révocation de session retardée.** Le jeton Supabase est mis en cache 60 s et le
   contexte de droits 8 s par instance : un compte désactivé garde l'accès jusqu'à
   une minute. Acceptable, à connaître.
4. **Scans hors ligne.** L'heure du scan est donnée par le téléphone. Un bénévole
   malveillant peut antidater un lot synchronisé. Le serveur borne déjà les lots, mais
   ne peut pas prouver l'heure. Mitigation : rejeter les scans plus anciens que la
   durée du concours et comparer avec l'heure de synchronisation.
5. **Secret JWT commun Next / Python.** Les deux services doivent avoir le même
   `JWT_SECRET` (32 caractères minimum). Un jeton candidat ne donne accès qu'aux routes
   candidature, mais la fuite d'un des deux secrets compromet l'autre service.
6. **CORS par défaut sur localhost** si la variable d'origines n'est pas définie.
   Vérifier que la production définit bien les origines autorisées.
7. **Clés** : la clé de service Supabase ne doit exister que dans les variables
   d'environnement du backend (jamais dans le front). `CRON_SECRET`, `APP_SECRET`,
   `ADMIN_API_KEY` : valeurs distinctes, 32 caractères ou plus, à renouveler si
   elles ont été collées dans une conversation ou un fichier partagé.
8. **Propriété du matricule** : à l'inscription d'un bénévole, le matricule seul
   désigne la personne, la preuve est l'e-mail renvoyé par la base des PCO.
   Si un étudiant connaît le matricule d'un autre, le code part vers l'adresse du
   vrai propriétaire : pas d'usurpation, mais envoi d'e-mails non sollicités (limité
   par la limite de débit).
9. **Points de rendez-vous** : la base n'a pas cette donnée, le front affiche
   « Non renseigné ». À ajouter quand la source existe.
10. **Sauvegarde** : activer les sauvegardes quotidiennes Supabase avant l'ouverture
    (le concours dure plusieurs jours, la table `activite` est la preuve des entrées).

## 3. Incohérences relevées

- L'historique affichait « Validé » pour des lignes déjà scannées : l'étiquette était
  côté front, le serveur renvoie `resultat` et `message` (corrigé par l'usage direct
  de ces champs).
- Deux notions de « jour » : le concours coupe à 05:00 UTC, les écrans affichaient
  parfois le jour civil. Les compteurs viennent maintenant du serveur (`debutJour`).
- `stock_initial` nul signifie « stock non suivi » (pas zéro) : l'affichage doit le dire.
- Les méthodes sont limitées à GET et POST côté backend ; la documentation ne doit
  pas mentionner PATCH (corrigé pour les préférences).

## 4. Ce qui n'a pas été trouvé

- Aucune requête SQL construite par concaténation dans le service Python (44 appels
  `execute`, tous paramétrés ; les seuls `f"` portent sur du HTML d'e-mail).
- Aucun secret dans le code du front ni dans les fichiers de configuration versionnés
  (vérifier tout de même `.env` avant chaque commit).
- Comparaisons de secrets en temps constant (`hmac.compare_digest`) pour la clé admin,
  les codes de connexion et la signature du webhook.

## 5. Tests

### Sans réseau, à lancer en local

```powershell
node scripts/test-unitaires-securite.mjs
```

26 contrôles : charges d'injection dans les recherches, jetons falsifiés, expirés ou
d'un autre usage, adresse du visiteur.

### Sur un serveur en marche (production plus tard)

```powershell
$env:BASE_URL = "https://votre-api"
$env:TOKEN_ADMIN = "<jeton d'un compte du comité technique>"
$env:TOKEN_BENEVOLE = "<jeton d'un compte bénévole sans droit admin>"
node scripts/test-securite-live.mjs
```

Le script ne modifie rien. Il vérifie : routes protégées sans jeton (401), jetons
falsifiés, 16 charges d'injection sur chaque formulaire public et chaque paramètre de
recherche, droits d'un bénévole sur l'administration (403 partout), CORS, méthodes
interdites, corps trop gros ou invalide, routes de développement fermées, anciennes
routes publiques, limite de débit. Une réponse 500, un message d'erreur de base de
données ou un délai anormal sur une charge `pg_sleep` est un échec.
Le dernier test envoie 14 demandes de code à des adresses `.invalid` : il n'envoie
aucun e-mail réel, mais peut vous bloquer quelques minutes (limite de débit).

### Test manuel d'injection SQL (navigateur ou curl)

À essayer dans chaque champ de recherche et chaque champ de connexion. Résultat
attendu : aucun changement de comportement (liste vide, erreur 400 ou 401), jamais
de 500, jamais de message mentionnant postgres, relation ou colonne, jamais plus de
lignes que sans la charge.

```
'
' OR '1'='1
'; DROP TABLE "user"; --
x' UNION SELECT email FROM auth.users --
x';select pg_sleep(8);--
x,id.gt.0
x),(id.gt.0
x)or(role.eq.super_user
```

Avec curl (remplacer l'adresse et le jeton) :

```powershell
curl.exe -s -H "Authorization: Bearer $env:TOKEN_ADMIN" "https://votre-api/api/personnel?q=x%27%3Bselect%20pg_sleep(8)%3B--"
```

Si la réponse arrive en plus de 8 secondes, ou si le nombre de lignes dépasse celui
d'une recherche normale, la protection est insuffisante : arrêter et corriger avant
l'ouverture. À faire sur une base de test d'abord, avec un compte de test, jamais avec
un compte réel de participant.
