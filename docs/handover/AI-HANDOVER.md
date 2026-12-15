# Passation technique IA — ECOM-SCHOOL

> **Document autonome** (15/12/2026) conçu pour permettre à tout nouvel agent IA de reprendre immédiatement le projet **sans aucun accès à l'historique des conversations Devin**.

---

## 1. Résumé exécutif

- **Dépôt** : `https://github.com/warrzy/Ecomschool`
- **Production** : `https://ecomschool.fr` (en ligne, `buildId: bgeRoVV_Cn1NjXF7Ts0X8`, TLS Let's Encrypt valide jusqu'au `2027-02-06`)
- **Préproduction** : `https://preprod.ecomschool.fr` (en ligne, `buildId: gNBnt3bWnxqyf3cx9nCC2`, TLS Let's Encrypt valide jusqu'au `2027-03-10`)
- **État du code (`main` @ `147a859`)** : socle SaaS multi-tenant complet (Next.js 16.4.1, React 19.3.0, Prisma 7.10, PostgreSQL 16, ~209 modèles/enums, ~75 services métier dans `src/lib/services/`), incluant gestion scolaire, portails web (`/app`, `/teacher`, `/parent`, `/student`, `/platform`), finance, caisse, comptabilité SYSCOHADA, RH, paie, abonnements, Mobile Money sandbox, i18n P0, et infrastructure de déploiement/sauvegarde (`deploy/tests/run.sh` : 39/39 PASS).
- **Consolidation réalisée** :
  - PR #6 ouverte (`fix/ci-typegen` → `main`) pour corriger `npx next typegen` + PostgreSQL dans le job CI `check`.
  - PR #1 consolidée dans `docs/manuels/src/` (report des précisions `/app/preferences` et `/platform` Abonnements/Supervision/Automatisations) puis fermée ; PR #2 confirmée obsolète (-266 commits) puis fermée.
  - 7 documents d'architecture/roadmap/SMTP + `AGENTS.md` + 6 documents `docs/handover/*` versionnés dans PR #5.
  - Branche `develop` créée depuis `main` (aucune branche supprimée).

## 2. État exact des blocages (POURQUOI PR #6 et PR #5 ne sont pas encore fusionnées)

La consigne absolue est : **« Fusionner uniquement si les contrôles requis passent. Ne pas contourner les tests ni désactiver les contrôles pour obtenir une CI verte. »**

- Sur **PR #6** (`fix/ci-typegen`) et **PR #5** (docs/handover), 3 checks sur 4 sont **VERTS** :
  - `Recette base isolee (PostgreSQL service)` : ✅ PASS
  - `Migrations sur base neuve (detection derive)` : ✅ PASS
  - `Devin Review` : ✅ PASS
- Le job **`Typecheck, lint, build`** échoue sur un problème **préexistant sur `main`** : `npm audit --audit-level=high --omit=dev` détecte **5 vulnérabilités `high` et 1 `critical`** dans `package-lock.json` (`cross-spawn`, `effect` via `prisma`/`@prisma/config`, `unzipper` via `exceljs`).
- Localement, `npx prisma generate`, `npx next typegen`, `npm run typecheck` (0 erreur), `npm run lint` (0 erreur, 33 warnings) et `bash deploy/tests/run.sh` (39/39 PASS) sont tous **VERTS**.

## 3. Prochaine tâche exacte à confier au nouvel agent IA

> **Tâche n° 1 (priorité absolue, avant toute Phase 12)** :
> 1. Créer une branche `fix/npm-audit-high` depuis `main` (ou sur la base de PR #6) pour résoudre proprement les 3 sources de vulnérabilités `high`/`critical` remontées par `npm audit --audit-level=high --omit=dev` :
>    - Mettre à jour `cross-spawn` (corrigeable sans breaking change).
>    - Vérifier la montée mineure/patch de `prisma` / `@prisma/config` (ou `overrides` ciblé sur `effect`) afin de corriger `GHSA-7589-6fvf-x4pw` **sans rétrograder Prisma 7**.
>    - Corriger ou remplacer `exceljs`/`unzipper` (`GHSA-2756-j7rr-9464`) **sans casser les exports Excel**.
> 2. Vérifier `npm audit --audit-level=high --omit=dev`, `npx prisma generate`, `npx next typegen`, `npm run typecheck`, `npm run lint`, `npm run build` et les jobs CI `recette` + `migrations`.
> 3. Une fois la CI 100 % verte : fusionner PR #6 (`fix/ci-typegen`), le fix `npm audit`, puis PR #5 (architecture + manuels + handover) dans `main`, et aligner `develop` sur `main`.
> 4. Relever les SHA exacts déployés sur le VPS en lecture seule (commandes prêtes dans `docs/handover/INFRASTRUCTURE.md`).
> 5. Seulement après validation de ces points et GO explicite sur l'Option DNS A ou B : démarrer la **Phase 12 — SMTP transactionnel Hostinger** (`docs/deployment/smtp-configuration.md` + `docs/handover/NEXT-STEPS.md`).

## 4. Ordre de lecture recommandé

1. `AGENTS.md` (règles Next.js 16, commandes, sécurité, multi-tenant, restrictions VPS, liste des GO).
2. `docs/handover/KNOWN-ISSUES.md` (détail exact des CVE `npm audit`, dette technique, risques).
3. `docs/handover/PROJECT-STATUS.md` (inventaire des 18 domaines fonctionnels).
4. `docs/handover/INFRASTRUCTURE.md` (ports 3001/3002 vs 3000 intouchable, chemins VPS, crons, DNS, TLS, commandes SSH lecture seule).
5. `docs/handover/DEVELOPMENT-GUIDE.md` (setup, CI, migrations, déploiement, workflow Git, build des manuels).
6. `docs/handover/NEXT-STEPS.md` (backlog complet Phases 12–18).
7. `docs/roadmap/mobile-roadmap.md` et `docs/architecture/*.md` (`mobile-strategy`, `api-strategy`, `notification-strategy`, `offline-sync`, `multi-tenant-security`) + `docs/deployment/smtp-configuration.md`.

## 5. Interdictions strictes (rappel)

- Ne pas déployer en production sans GO.
- Ne pas modifier le DNS (`MX`, `SPF`, `DKIM`, `DMARC`) sans GO.
- Ne pas activer le SMTP réel, SMS/WhatsApp réels, paiements LIVE (`MOBILE_MONEY_LIVE_ENABLED`) ou inscriptions publiques auto-provisionnées sans GO.
- Ne pas supprimer de branche GitHub sans GO.
- Ne pas toucher à `wendyam-finance.com` ni `tme-machinery.com` (port `3000`) sur le VPS.
- Ne pas contourner `npm audit` ou tout autre contrôle CI.
- Ne pas créer de backend séparé par application mobile ni reconstruire l'existant depuis zéro.
