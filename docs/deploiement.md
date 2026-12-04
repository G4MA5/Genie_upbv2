# Push, CI/CD et sous-domaine admin

Dépôt : `G4MA5/Genie_upbv2`. Branches de référence : `genie-backend` et `genie-frontend`.
Les deux branches de travail ont des noms différents car elles sont dans le même dépôt.

## 0. Avant de pousser le front

La liste des fichiers modifiés contient des écrans sur lesquels le collègue travaille
(`ValidationEquipes.tsx`, `FicheEquipeAdmin.tsx`) et d'autres écrans admin et formateur
dont les données fictives ont été retirées. Le prévenir avant la fusion. Ces écrans ne
peuvent pas être simplement retirés du commit : le suivi des équipes est affiché dedans.

## 1. Backend

```powershell
cd "C:\Users\HP\Desktop\GAMA_LABS\genie upb\backend\genieupb-backend"
```

```powershell
git switch -c divine-admin-back
```

```powershell
git add .github .env.example lib/auth.js lib/emails.js lib/permissions.js lib/motDePasse.js lib/personnel.js lib/suivi.js src/app/api/connexion src/app/api/forgot src/app/api/reset src/app/api/droits src/app/api/mot-de-passe src/app/api/personnel src/app/api/suivi docs/api-personnel.md docs/api-suivi-equipes.md docs/deploiement.md
```

```powershell
git status
```

Ne doivent PAS être ajoutés : `.env`, `.env.local`, `package-lock.json`, `database/`, bénévoles, `dev`, `mock-pco`.

```powershell
git commit -m "Personnel, mot de passe provisoire, suivi des equipes et CI"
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
git add .github vercel.json pnpm-workspace.yaml src
```

```powershell
git status
```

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

Attendre que les contrôles passent au vert. Ne pas fusionner avant l'étape 4.

## 4. Réglages en ligne (avant la fusion)

Backend, projet Vercel `genie-upb-edition3` (Settings, Environment Variables) :

| Variable | Valeur |
|---|---|
| `FRONT_ORIGINS` | `https://www.le-genie-upb.com,https://le-genie-upb.com,https://admin.le-genie-upb.com` |
| `FRONT_RESET_URL` | `https://admin.le-genie-upb.com/reset-password` |
| `EQUIPES_API_URL` | `https://genie-upb-edition3.vercel.app` |
| `ADMIN_API_KEY` | la même clé que celle du service Python |

Vérifier que `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BADGES_SERVICE_URL` et `BADGES_SERVICE_KEY` sont présents.
Settings, Functions, Function Region : Stockholm (`arn1`).

Service des badges (Render) : même `FRONT_ORIGINS`.

Supabase, Authentication, URL Configuration, Redirect URLs : ajouter
`https://admin.le-genie-upb.com/reset-password`.

Base de données : si les rôles ne sont pas encore en place en production, exécuter
`database/personnel/roles_et_benevoles.sql` et la requête du premier administrateur.

## 5. Sous-domaine admin

1. Projet Vercel du frontend : Settings, Domains, ajouter `admin.le-genie-upb.com`.
2. Chez le registraire du domaine : créer l'enregistrement CNAME `admin` avec la valeur affichée par Vercel.
3. Variables du frontend : `VITE_API_URL=https://genie-upb-edition3.vercel.app` et `VITE_BADGES_URL` (adresse Render).
   Elles sont lues au build : redéployer après toute modification.

C'est la même application que le site principal. `vercel.json` renvoie la racine du
sous-domaine vers `/admin/connexion`. La session est propre au sous-domaine.

## 6. CI/CD

- CI : `.github/workflows/ci-backend.yml` et `ci-frontend.yml` se lancent sur les pull requests et les push.
- CD : Vercel et Render redéploient après fusion, s'ils sont reliés au dépôt. Vérifier la branche de
  production de chacun (`genie-backend` pour l'API et les badges, `genie-frontend` pour le site).
- GitHub, Settings, Branches : protéger `genie-backend` et `genie-frontend`, exiger une pull request
  et la réussite des contrôles (droits d'administration du dépôt nécessaires).
- Render : Settings, Auto-Deploy, choisir "After CI Checks Pass".

La CI vérifie la construction et l'absence de fichier `.env`. Elle ne lance pas encore de tests automatiques.

## 7. Après le déploiement

1. `https://admin.le-genie-upb.com` ouvre la connexion du personnel.
2. Créer une personne avec une adresse à soi : deux e-mails reçus.
3. Se connecter avec le mot de passe provisoire : le changement est exigé.
4. Ouvrir Équipes avec un compte responsable de catégorie : seule sa catégorie apparaît.
5. Inscription d'un invité et espace candidat : toujours fonctionnels.

En cas de problème : Vercel, Deployments, choisir le déploiement précédent, Instant Rollback.
