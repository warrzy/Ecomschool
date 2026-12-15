<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md — Guide de reprise IA pour ECOM-SCHOOL

> **Point d'entrée obligatoire** : lisez `docs/handover/AI-HANDOVER.md` avant toute action. Il résume l'état exact du dépôt, les blocages en cours et la prochaine tâche prioritaire sans dépendre d'aucun historique de conversation externe.

## 1. Contexte et objectifs métier

- **Produit** : **ECOM-SCHOOL** (édité par ECOM-TOUCH), SaaS multi-tenant de gestion scolaire destiné au marché africain (lancement Burkina Faso, francophone + i18n P0 livré, comptabilité SYSCOHADA révisé, devises XOF/XAF/EUR/USD).
- **Environnements** :
  - Production : `https://ecomschool.fr`
  - Préproduction : `https://preprod.ecomschool.fr`
  - Dépôt GitHub : `https://github.com/warrzy/Ecomschool`
- **Vision cible** : consolider la plateforme web existante, intégrer la messagerie transactionnelle (SMTP Hostinger) puis le marketing séparé (MailerLite), exposer une API REST commune `/api/v1/*`, et bâtir 3 applications mobiles React Native / Expo (**Parents**, **Pro**, **Élèves**) partageant **le même backend, les mêmes services métier et la même base PostgreSQL**.
- **Règle d'or** : **ne jamais reconstruire depuis zéro** et **ne jamais créer de backend indépendant par application mobile**.

## 2. Stack technique

- **Framework** : Next.js `16.4.1` (App Router), React `19.3.0`, TypeScript, Tailwind CSS.
- **ORM / BDD** : Prisma `7.10.x` (`prisma.config.ts`), PostgreSQL `16` (~209 modèles/enums dans `prisma/schema.prisma`).
- **Auth & Validation** : NextAuth `4.24.15` (`CredentialsProvider`, bcrypt, throttle/verrouillage persistant, JWT 12 h), Zod `4.6.5`.
- **Runtime / Infra** : Node.js `24`, Nginx, PM2, VPS Hostinger KVM 2 (`147.79.118.212`, Ubuntu 24.04).

## 3. Organisation du dépôt

- `src/app/` :
  - `(public)/`, `/login`, `/tarifs`, `/verify` : pages publiques.
  - `app/` : espace établissement (direction, secrétariat, finances, caisse, compta SYSCOHADA, RH, paie, pilotage).
  - `teacher/` : portail enseignant.
  - `parent/` : portail parent.
  - `student/` : portail élève (lecture seule).
  - `platform/` : espace Super Admin ECOM-TOUCH (abonnements, offres, modules, supervision, automatisations, audit, assistance).
  - `api/` : Route Handlers existants (`auth/[...nextauth]`, `cron`, `documents/verify/[code]`, `webhooks/mobile-money/[providerId]`). Cible future : `api/v1/*`.
- `src/lib/services/` : ~75 services métier réutilisables (académique, finances, comptabilité SYSCOHADA, RH/paie, abonnements, `comm/*`, `payments/*`, portails). **Toute logique métier reste ici.**
- `src/lib/auth/`, `src/lib/tenant/`, `src/lib/permissions/` : authentification, résolution de tenant (`SchoolMembership`), guards RBAC et droits d'abonnement.
- `prisma/` : `schema.prisma`, `migrations/`, `seed*`.
- `deploy/` : scripts d'exploitation (`deploy.sh`, `rollback.sh`, `backup.sh`, `restore.sh`, `restore-verify.sh`, `monitor.sh`, `healthcheck.sh`), configs `nginx/`, `pm2/`, `cron/`, et tests stubs `deploy/tests/run.sh`.
- `docs/` :
  - `docs/handover/` : dossier complet de passation IA.
  - `docs/architecture/` : stratégies mobile, API `/api/v1`, notifications, offline-sync, sécurité multi-tenant, i18n, compta SYSCOHADA, RH/paie.
  - `docs/deployment/smtp-configuration.md` : audit DNS et architecture SMTP.
  - `docs/roadmap/mobile-roadmap.md` : audit consolidation et feuille de route Phases 11–18.
  - `docs/manuels/src/` : source unique des manuels utilisateurs par profil (livrables générés via `tools/docs/build.mjs`).

## 4. Commandes essentielles

```bash
# Installation (Node 24)
npm ci

# Génération Prisma + types Next.js (obligatoire avant tsc)
DATABASE_URL="postgresql://ci:ci@localhost:5432/ci" npx prisma generate
npx next typegen

# Contrôles statiques
npm run typecheck
npm run lint
npm run build

# Tests des scripts d'exploitation (sans VPS ni BDD)
bash deploy/tests/run.sh

# Audit sécurité dépendances (bloquant en CI)
npm audit --audit-level=high --omit=dev

# Migrations (dev local uniquement)
npm run db:migrate

# Migrations (préprod / prod uniquement — JAMAIS reset ni db push)
npx prisma migrate deploy
```

## 5. Conventions de développement

- Lire les guides Next.js 16 sous `node_modules/next/dist/docs/` avant d'écrire du code.
- Éditions minimales et ciblées ; pas de duplication de logique entre web (Server Actions) et mobile (`/api/v1/*`).
- Toute entrée utilisateur est validée par Zod (`src/lib/validations/`).
- Toute mutation sensible écrit un événement dans le journal d'audit.
- Ne jamais commiter de fichiers temporaires, secrets ou doublons documentaires.
- Workflow Git : `main` (prod protégée) ← `develop` (préprod) ← `feature/*` / `fix/*` / `hotfix/*`.

## 6. Règles de sécurité et multi-tenant (non négociables)

- **Isolation tenant stricte** : l'établissement actif est résolu uniquement via `SchoolMembership` (`ACTIVE`) et `School.status`, **jamais** via le champ legacy `User.schoolId` ni un `schoolId` non vérifié envoyé par le client.
- **RBAC + Abonnement** : toute route établissement vérifie la permission RBAC ET la couverture du module par l'abonnement actif (`src/lib/permissions/guard.ts`). Pour `/api/v1/*`, retourner JSON `401`/`403` (jamais `redirect()`).
- **Secrets** : stockés uniquement dans `shared/.env` (mode `600`) hors dépôt. Jamais de secret en base, dans GitHub, dans les logs, dans les réponses API ou dans une app mobile cliente.
- **Base de données** : ne jamais exposer PostgreSQL directement aux applications mobiles.
- **Paiements** : `MOBILE_MONEY_LIVE_ENABLED` reste désactivé sans GO explicite ; aucun paiement hors ligne ne peut être validé ni générer un reçu officiel.
- **Mineurs** : les élèves (`/student`) sont strictement en lecture seule sur leur propre dossier.
- **CI** : ne jamais contourner les tests ni désactiver les contrôles (`npm audit`, `typecheck`, `lint`, `build`, `recette`, `migrations`) pour obtenir une CI verte.

## 7. Restrictions VPS

- Le VPS Hostinger (`147.79.118.212`) héberge aussi `wendyam-finance.com` et `tme-machinery.com` (port `3000`). **Ne jamais y toucher.**
- ECOM-SCHOOL utilise exclusivement `127.0.0.1:3001` (préprod, `ecomschool-preprod`) et `127.0.0.1:3002` (prod, `ecomschool-prod`) avec `--only` sous PM2.
- Jamais de `prisma migrate reset` ni `prisma db push` sur préprod ou prod.

## 8. Fonctionnalités à préserver impérativement

- Séparation stricte `/platform` (Super Admin sans accès direct aux données élèves) vs `/app` vs `/teacher` vs `/parent` vs `/student`.
- Sessions d'assistance contrôlées (`/platform/support`, motif obligatoire, max 72 h, bandeau visible par l'école, journalisées).
- Cycle de vie des abonnements et validation manuelle des changements d'offre.
- Comptabilité SYSCOHADA révisé (écritures équilibrées, clôtures, journaux, balance, grand livre), RH et Paie.
- File de jobs PostgreSQL (`Job`), `MessageDelivery`, préférences (`UserCommPreference`) et consentements (`GuardianCommConsent`).
- Déploiements atomiques par releases versionnées (`deploy/scripts/deploy.sh`, rollback `< 5 s`, dumps pré-migration).

## 9. Opérations nécessitant un GO explicite de l'utilisateur

- Fusion importante dans `main` (uniquement avec CI verte).
- Suppression de branche GitHub ou modification structurelle du dépôt.
- Migration ou modification de base de données de production.
- Déploiement en production.
- Modification DNS (`MX`, `SPF`, `DKIM`, `DMARC`).
- Activation du SMTP réel, d'envois massifs, de SMS/WhatsApp réels, de paiements LIVE ou des inscriptions publiques.
- Toute opération d'administration (écriture) sur le VPS.

## 10. Documents à lire avant de commencer

1. `docs/handover/AI-HANDOVER.md` (résumé exécutif et prochaine tâche exacte)
2. `docs/handover/PROJECT-STATUS.md` (inventaire fonctionnel complet)
3. `docs/handover/KNOWN-ISSUES.md` (anomalies, blocage CI `npm audit`, dette technique)
4. `docs/handover/INFRASTRUCTURE.md` (VPS, ports, crons, DNS, TLS)
5. `docs/handover/DEVELOPMENT-GUIDE.md` (setup, tests, CI, migrations, déploiement)
6. `docs/handover/NEXT-STEPS.md` (backlog détaillé Phases 12–18)
7. `docs/roadmap/mobile-roadmap.md` et `docs/architecture/*.md`
