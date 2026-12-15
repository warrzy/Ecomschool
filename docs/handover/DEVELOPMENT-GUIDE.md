# Guide de développement & d'exploitation — ECOM-SCHOOL

## 1. Prérequis locaux

- **Node.js** : `24.x` (parité CI et VPS).
- **PostgreSQL** : `16.x`.
- **Variables locales** : copier `.env.example` vers `.env` et renseigner `DATABASE_URL`, `AUTH_SECRET`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `CRON_SECRET`.

## 2. Installation et commandes de contrôle

```bash
npm ci

# Générer Prisma Client + types Next.js (obligatoire avant tsc)
DATABASE_URL="postgresql://ci:ci@localhost:5432/ci" npx prisma generate
npx next typegen

# Vérifications statiques
npm run typecheck    # tsc --noEmit
npm run lint         # eslint
npm run build        # next build (requiert une BDD migrée pour les pages publiques prérendues)

# Audit dépendances (contrôle bloquant en CI)
npm audit --audit-level=high --omit=dev

# Tests unitaires/stubs des scripts d'exploitation (sans VPS ni BDD)
bash deploy/tests/run.sh
```

## 3. Pipeline CI (`.github/workflows/ci.yml`)

Trois jobs sur `push` (`main`, `phase-10-production-readiness`) et `pull_request` (`main`) :

1. **`check` (`Typecheck, lint, build`)** : `npm ci` → `npm audit --audit-level=high --omit=dev` → `prisma generate` → (`next typegen` dans PR #6) → `typecheck` → `lint` → (`prisma migrate deploy` dans PR #6) → `build`.
2. **`recette` (`Recette base isolee`)** : PostgreSQL 16 service → `prisma migrate deploy` → bootstrap + scripts de recette métier isolée.
3. **`migrations` (`Migrations sur base neuve`)** : applique l'historique complet depuis zéro et vérifie l'absence de dérive entre `prisma/schema.prisma` et `prisma/migrations/`.

> **Règle absolue** : ne jamais désactiver ni affaiblir un contrôle CI pour obtenir une coche verte.

## 4. Procédure de migration Prisma

- **Développement local** :
  ```bash
  npm run db:migrate -- --name <nom_explicite>
  ```
- **Préproduction / Production** :
  - Automatisée dans `deploy/scripts/deploy.sh` avec **dump PostgreSQL pré-migration** obligatoire avant `npx prisma migrate deploy`.
  - **Interdit** : `prisma migrate reset`, `prisma db push` sur préprod ou prod.
  - **Rollback BDD** : jamais de downgrade automatique — utiliser `deploy/scripts/restore.sh <dump-pre-migrate>` puis `deploy/scripts/rollback.sh`.

## 5. Procédure de déploiement (manuelle, après GO)

```bash
# Sur le VPS, sous l'utilisateur deploy (exemple préprod ; adapter APP_ROOT pour prod)
sudo -u deploy bash /var/www/ecomschool-preprod/current/deploy/scripts/deploy.sh <branch-or-tag>

# Vérification post-déploiement
bash /var/www/ecomschool-preprod/current/deploy/scripts/healthcheck.sh

# Rollback applicatif (< 5 s)
sudo -u deploy bash /var/www/ecomschool-preprod/current/deploy/scripts/rollback.sh [release]
```

## 6. Workflow Git recommandé

- **`main`** : branche stable déployable en production (protégée, CI verte obligatoire, tags SemVer `vX.Y.Z`).
- **`develop`** : branche d'intégration continue déployée sur `preprod.ecomschool.fr`.
- **`feature/<slug>`**, **`fix/<slug>`** : branches courtes créées depuis `develop` et fusionnées par PR.
- **`hotfix/<slug>`** : branche issue de `main` pour correctif urgent prod, fusionnée dans `main` puis reportée dans `develop`.
- **Aucune suppression de branche** sans autorisation explicite.

## 7. Documentation utilisateurs (`docs/manuels/`)

- **Source unique de vérité** : `docs/manuels/src/*.md` + `docs/manuels/captures/*.png`.
- **Régénération des livrables dérivés** (HTML, PDF, DOCX, ZIP sous `docs/livrables-commerciaux/`) :
  ```bash
  cd tools/docs && npm ci && node build.mjs
  ```
  *(Note : `tools/docs/build.mjs` utilise Playwright/Chromium et inscrit des chemins `file:///` absolus dans `docs/livrables-commerciaux/html/` ; exécuter sur le poste de packaging avant livraison commerciale.)*
