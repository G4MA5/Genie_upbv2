# Push, CI/CD et sous-domaine admin

Dépôt : `G4MA5/Genie_upbv2`. Branches de référence : `genie-backend` et `genie-frontend`.
Les deux branches de travail ont des noms différents car elles sont dans le même dépôt.

## 0. Avant de pousser le front

La liste des fichiers modifiés contient des écrans sur lesquels le collègue travaille
(`ValidationEquipes.tsx`, `FicheEquipeAdmin.tsx`) et d'autres écrans admin et formateur
dont les données fictives ont été retirées. Le prévenir avant la fusion. Ces écrans ne
peuvent pas être simplement retirés du commit : le suivi des équipes est affiché dedans.

## 1. Backend

La branche `divine-admin-back` est déjà commitée et poussée. Il reste à ajouter la
vérification de production et ce guide :

```powershell
cd "C:\Users\HP\Desktop\GAMA_LABS\genie upb\backend\genieupb-backend"
```

```powershell
git add .github/workflows/verification-production.yml docs/deploiement.md
```

```powershell
git commit -m "CI/CD : verification apres mise en production"
```

```powershell
git push https://github.com/G4MA5/Genie_upbv2.git divine-admin-back
```

## 2. Frontend

```powershell
cd "C:\Users\HP\Desktop\GAMA_LABS\genie upb\backend\Genie_upbv2"
```

```powershell
git switch -c divine-admin-front
```

```powershell
git add -u
```

```powershell
git add .github src/components/admin src/components/ui/EnteteAdmin.tsx src/components/ui/EtatRequete.tsx src/pages/admin/PersonnelAdmin.tsx src/pages/admin/BadgesAdmin.tsx src/pages/publique/Connexion.tsx src/pages/publique/ResetMotDePasse.tsx src/pages/publique/MotDePasseProvisoire.tsx src/services/badges.ts src/services/cache.ts src/services/donneesAdmin.ts src/services/droits.ts src/services/personnel.ts src/services/suivi.ts
```

```powershell
git status
```

Les fichiers bénévoles et `DOCUMENTATION_API_FRONT.md` restent non suivis.

```powershell
git commit -m "Administration : connexion du personnel, personnel, badges, suivi des equipes et CI"
```

```powershell
git push -u origin divine-admin-front
```

## 3. Pull requests

Sur GitHub, ouvrir deux pull requests :

- `divine-admin-back` vers `genie-backend`
- `divine-admin-front` vers `genie-frontend`

- https://github.com/G4MA5/Genie_upbv2/compare/genie-backend...divine-admin-back?expand=1
- https://github.com/G4MA5/Genie_upbv2/compare/genie-frontend...divine-admin-front?expand=1

Attendre que les contrôles passent au vert. Ne pas fusionner avant l'étape 4.
Fusionner le backend d'abord, vérifier, puis le frontend.

## 4. Réglages en ligne (avant la fusion)

Backend, projet Vercel `genie-upb-edition3` (Settings, Environment Variables) :

| Variable | Valeur |
|---|---|
| `FRONT_ORIGINS` | `https://www.le-genie-upb.com,https://le-genie-upb.com,https://admin.le-genie-upb.com` |
| `FRONT_RESET_URL` | `https://admin.le-genie-upb.com/reset-password` |
| `EQUIPES_API_URL` | `https://genie-upb-edition3.vercel.app` |
| `ADMIN_API_KEY` | la même clé que celle du service Python |

Vérifier que `BREVO_API_KEY` et `BREVO_SENDER_EMAIL` sont présents. `BADGES_SERVICE_URL` et
`BADGES_SERVICE_KEY` ne servent que si les badges tournent sur un serveur séparé.
Settings, Functions, Function Region : Stockholm (`arn1`).

Au 4 décembre 2026, les badges répondent sur le projet Vercel ci-dessus et les adresses
Render d'exemple n'existent pas. Si un serveur Render séparé est utilisé, y mettre le même `FRONT_ORIGINS`.

Supabase, Authentication, URL Configuration, Redirect URLs : ajouter
`https://admin.le-genie-upb.com/reset-password`.

Base de données : si les rôles ne sont pas encore en place en production, exécuter
`database/personnel/roles_et_benevoles.sql` et la requête du premier administrateur.

## 5. Sous-domaine admin

1. Projet Vercel du frontend : Settings, Domains, ajouter `admin.le-genie-upb.com`.
2. Chez le registraire du domaine : créer l'enregistrement CNAME `admin` avec la valeur affichée par Vercel.
3. Variables du frontend : `VITE_API_URL`, `VITE_BADGES_URL` et `VITE_EQUIPES_API_URL`,
   toutes à `https://genie-upb-edition3.vercel.app` (autre adresse pour les badges seulement s'ils
   sont sur un serveur séparé).
   Elles sont lues au build : redéployer après toute modification.

C'est la même application que le site principal. `vercel.json` renvoie la racine du
sous-domaine vers `/admin/connexion`. La session est propre au sous-domaine.

## 6. CI/CD

- CI : `.github/workflows/ci-backend.yml` et `ci-frontend.yml` se lancent sur les pull requests et les push.
- CD : Vercel redéploie après fusion s'il est relié au dépôt `G4MA5/Genie_upbv2`. Vérifier dans
  chaque projet (Settings, Git) le dépôt et la branche de production : `genie-backend` pour l'API,
  `genie-frontend` pour le site.
- `verification-production.yml` contrôle les adresses publiques après chaque mise en production.
- GitHub, Settings, Branches : protéger `genie-backend` et `genie-frontend`, exiger une pull request
  et la réussite des contrôles (droits d'administration du dépôt nécessaires).
- Si Render est utilisé : Settings, Auto-Deploy, "After CI Checks Pass".

La CI vérifie la construction et l'absence de fichier `.env`. Elle ne lance pas encore de tests automatiques.

## 7. Après le déploiement

1. `https://admin.le-genie-upb.com` ouvre la connexion du personnel.
2. Créer une personne avec une adresse à soi : deux e-mails reçus.
3. Se connecter avec le mot de passe provisoire : le changement est exigé.
4. Ouvrir Équipes avec un compte responsable de catégorie : seule sa catégorie apparaît.
5. Inscription d'un invité et espace candidat : toujours fonctionnels.

En cas de problème : Vercel, Deployments, choisir le déploiement précédent, Instant Rollback.
