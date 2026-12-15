# Audit Consolidation & Feuille de Route Mobile — ECOM-SCHOOL

> Mis à jour le 15/12/2026 après consolidation technique et préparation de la passation IA (voir aussi `docs/handover/AI-HANDOVER.md`). **Aucune suppression de branche, modification DNS, activation SMTP réelle, migration prod ou opération d'écriture VPS n'a été exécutée.**

---

## 1. Audit GitHub — Cartographie des branches, PR et CI

### 1.1 Branches distantes (`origin/*`) vs `origin/main` (`147a859`)

| Branche | Dernier SHA | Date | Avance / Retard vs `main` | Statut |
| --- | --- | --- | --- | --- |
| `origin/main` | `147a859` | 2026-11-15 | 0 / 0 | **Branche principale** (inclut `phase-10-production-readiness` + 64 commits : Compta générale, RH/Paie, Lot 0 CI/permissions, durcissement deploy, manuels, i18n P0) |
| `origin/fix/ci-typegen` | `cfcd5ff` | 2026-11-15 | **+1 / 0** | **Non fusionnée** — corrige l'échec actuel du job CI `check` (`npx next typegen` avant `tsc` + service PostgreSQL pour `next build`) |
| `origin/devin/1794223531-manuel-utilisateur` | `ceb8b71` | 2026-12-15 | **+3 / -64** | **PR #1 ouverte** (cible `phase-10-production-readiness`). Voir § 1.2 |
| `origin/cursor/audit-global-ecom-school-d898` | `9eea714` | 2026-11-14 | **+2 / -266** | **PR #2 ouverte** (base très ancienne ; `docs/audit-global-2026-11.md` est déjà présent sur `main`) |
| `origin/feat/i18n-p0` | `5026768` | 2026-11-15 | 0 / -2 | Fusionnée dans `main` (PR #3 et #4) |
| `origin/fix/deploy-hardening` | `f39e09d` | 2026-11-14 | 0 / -28 | Déjà fusionnée dans `main` |
| `origin/feat/compta-generale` | `4da5b3c` | 2026-11-14 | 0 / -56 | Déjà fusionnée dans `main` |
| `origin/docs/architecture-rh-compta` | `bd26bf2` | 2026-11-14 | 0 / -60 | Déjà fusionnée dans `main` |
| `origin/lot0/ci-github` | `7c8963b` | 2026-11-14 | 0 / -62 | Déjà fusionnée dans `main` |
| `origin/lot0/nav-permissions` | `d6c64cb` | 2026-11-14 | 0 / -63 | Déjà fusionnée dans `main` |
| `origin/phase-10-production-readiness` | `ec62b59` | 2026-11-08 | 0 / -64 | Entièrement incluse dans `main` |
| `origin/phase-2-multitenant` | `6a87361` | 2026-10-11 | 0 / -250 | Entièrement incluse dans `main` |

> **Tags Git** : aucun tag de release (`v*`) n'existe encore sur le dépôt. Aucune branche n'a été supprimée.

### 1.2 État des Pull Requests (après consolidation du 15/12/2026)

- **PR #3 & #4 (`feat/i18n-p0`)** : fusionnées dans `main` le 15/11/2026.
- **PR #1 (`docs: manuel utilisateur par profil`)** : **fermée après consolidation** — les deux précisions vérifiées (portée de `/app/preferences` + consentements SMS/WhatsApp parents + bandeau élève ; détails `/platform/subscriptions`, `/platform/monitoring` et `/platform/automations` dont `PURGER`) ont été reportées dans la source unique `docs/manuels/src/` (PR #5) afin d'éviter deux ensembles de manuels redondants.
- **PR #2 (`cursor/audit-global-ecom-school-d898`)** : **fermée (obsolète confirmée)** — basée sur le commit initial `9811e0a` (266 commits derrière `main`, antérieure à RH, Paie, Comptabilité SYSCOHADA et i18n P0).
- **PR #5 (`devin/1797348430-consolidation-mobile-architecture` → `main`)** : **ouverte** — 7 documents d'architecture/roadmap/SMTP + manuels consolidés `docs/manuels/src/` + `AGENTS.md` + 6 documents `docs/handover/*`. En attente de CI verte (`npm audit`) avant fusion.
- **PR #6 (`fix/ci-typegen` → `main`)** : **ouverte** — corrige `npx next typegen` + service PostgreSQL dans le job `check`. Jobs `Recette`, `Migrations` et `Devin Review` verts ; `Typecheck, lint, build` bloqué sur `npm audit` préexistant sur `main`.

### 1.3 Cohérence GitHub vs Releases déployées (lecture seule)

- **Production (`https://ecomschool.fr`)** : en ligne (Nginx 1.24.0 + Next.js), `buildId` observé : `bgeRoVV_Cn1NjXF7Ts0X8`.
- **Préproduction (`https://preprod.ecomschool.fr`)** : en ligne, `buildId` observé : `gNBnt3bWnxqyf3cx9nCC2`.
- **Constat** : prod et préprod tournent sur **deux builds différents**. Le SHA Git exact déployé n'est pas exposé publiquement par HTTP (ce qui est sain pour la sécurité) et nécessite un relevé en lecture seule sur le VPS (après GO) :
  ```bash
  readlink -f /var/www/ecomschool-prod/current /var/www/ecomschool-preprod/current
  ```

### 1.4 Audit de la CI (`.github/workflows/ci.yml`)

- **Workflow existant sur `main`** : 3 jobs (`check`, `recette`, `migrations`), déclenché sur push `main`/`phase-10-production-readiness` et PR `main`.
- **Anomalies bloquantes vérifiées (15/12/2026)** :
  1. `npx next typegen` + service PostgreSQL manquants dans `check` → correctif `cfcd5ff` ouvert dans **PR #6** (vérifié localement : `prisma generate`, `next typegen`, `tsc --noEmit` et `eslint` passent à 0 erreur).
  2. **`npm audit --audit-level=high --omit=dev` échoue en CI** (exit code 1) sur `main`, PR #5 et PR #6 : **5 vulnérabilités `high` + 1 `critical`** (`cross-spawn`, `effect`/`@prisma/config`/`prisma`, `unzipper`/`exceljs`). Conformément aux règles de sécurité, le contrôle n'a pas été désactivé et les PR #5 et #6 ne sont pas fusionnées tant que ces CVE ne sont pas résolues proprement (voir `docs/handover/KNOWN-ISSUES.md`).
- **Manques par rapport à la CI cible (§ 4 du cahier des charges)** :
  - Tests unitaires dédiés (`vitest` ou `node --test`).
  - Tests d'intégration API `/api/v1` + isolation multi-tenant + matrice RBAC.
  - Tests E2E Playwright (le dépôt a `@playwright/test` et `playwright.config.ts`, mais aucun job E2E dans `ci.yml`).
  - Règles de protection de branche sur `main` (PR obligatoire + checks CI bloquants + zéro déploiement prod auto).

---

## 2. Stratégie Git, versions et déploiements proposée

- **Branches** :
  - `main` : version stable déployable en production (protégée, CI verte obligatoire, tags `vX.Y.Z`).
  - `develop` : branche d'intégration continue déployée sur **préproduction** (`preprod.ecomschool.fr`).
  - `feature/*`, `fix/*`, `hotfix/*` : branches courtes issues de `develop` (ou `main` pour `hotfix/*`, reporté ensuite dans `develop`).
- **Releases** : tags SemVer (`v1.0.0`, `v1.1.0`, …) avec notes de version ; déploiement production manuel et explicite via `deploy/scripts/deploy.sh` sur un tag validé en préprod (jamais de déploiement prod automatique).
- **Nettoyage** : après GO, archiver/supprimer les branches déjà 100 % fusionnées dans `main` (7 branches à 0 commit d'avance).

---

## 3. Feuille de route consolidée (rapprochée de `docs/plan-finalisation-2026-11.md`)

> Rapprochement : les lots `I1` (sauvegardes/restore), `I2` (dépendances), `I5`/`I6` (portails enseignant/élève), `J1` (RH/Paie) et `i18n P0` ont déjà été réalisés ou livrés sur `main`. Le lot `I3` (notifications) devient **Phases 12–13** ; le lot `I4` (paiements LIVE) reste **bloqué hors phase** jusqu'à GO explicite.

| Phase | Contenu clé | Complexité | Dépendances | Critères d'acceptation |
| --- | --- | --- | --- | --- |
| **Phase 11 — Consolidation technique** | Fusionner `fix/ci-typegen`, statuer sur PR #1 & #2, vérifier SHA prod/préprod + crons/restore-verify, créer `develop`, renforcer CI (unit + isolation + E2E Playwright) | **S–M** | GO branche/PR + relevé VPS lecture seule | CI verte sur `main` et PR, 0 écart prod/GitHub non documenté, protection branche active |
| **Phase 12 — Messagerie transactionnelle (SMTP)** | Abstraction `comm/email/` + Nodemailer Hostinger SMTP, mode sandbox préprod + Mailpit dev, UI Super Admin `/platform/messaging`, templates HTML/texte responsive, branchement événements réels | **M** | Choix DNS (Option A/B), boîte validée, identifiants `shared/.env` | Test SMTP vert en préprod, `SPF/DKIM/DMARC=PASS` sur allowlist, non-blocage métier prouvé, 0 secret exposé |
| **Phase 13 — Marketing & Multicanal** | Module `marketing/mailerlite.ts` isolé (prospects/newsletters uniquement), harmonisation préférences/consentements, préparation canaux push (`MobileDevice`) | **M** | Clé API MailerLite (optionnelle si différée), Phase 12 | Séparation stricte SMTP vs MailerLite vérifiée, 0 élève/parent synchronisé, opt-out respecté |
| **Phase 14 — API Mobile Ready (`/api/v1`)** | Auth mobile (JWT 15 min + refresh rotatif `MobileSession`), wrapper `withApiAuth` (RBAC + abonnement + tenant), endpoints `/api/v1/*`, OpenAPI 3.1, client TS `packages/api-client`, `/api/v1/sync`, tests isolation | **L** | Phase 11 (CI verte) | 100 % des services réutilisés sans duplication, suite tests isolation multi-tenant + RBAC + rotation refresh verte en CI |
| **Phase 15 — App ECOM-SCHOOL Parents** | Workspaces mobiles Expo/RN, auth SecureStore + biométrie, multi-enfants / multi-écoles, notes/bulletins/EDT/absences/frais/reçus, Mobile Money **sandbox**, push FCM/APNs, cache lecture offline | **L** | Phase 14 | Parcours parent e2e multi-enfants validé sur préprod, isolation inter-écoles prouvée, push écran verrouillé anonymisé |
| **Phase 16 — App ECOM-SCHOOL Pro** | UI dynamique par rôle/permissions (`/api/v1/me`), direction, gestionnaire, enseignant (appel/absences/notes offline), caissier (encaissements serveur uniquement), finance | **XL** | Phase 14, socle mobile Phase 15 | Recette complète 9 profils Pro, synchro offline appel/notes avec gestion conflits, 0 reçu officiel hors ligne |
| **Phase 17 — App ECOM-SCHOOL Élèves** | Portail élève mobile lecture seule (EDT, notes, bulletins, devoirs/ressources, absences, push), protection mineurs | **M** | Phase 14, socle mobile Phase 15 | Aucune mutation note/finance possible, isolation élève prouvée, purge locale à la déconnexion |
| **Phase 18 — Publication & Industrialisation** | Tests appareils Android entrée de gamme + iOS, durcissement sécurité mobile, EAS Build/Submit Google Play & App Store, versioning minimum Super Admin, déploiement progressif | **L** | Phases 15–17, comptes stores Google/Apple | Validation stores sans rejet, monitoring crash/perf actif, runbook release mobile |

---

## 4. Risques principaux et mitigations

1. **Rejet SPF/DMARC si Hostinger SMTP est activé avant alignement DNS** → bloqué par `EMAIL_SANDBOX_MODE=true` jusqu'au choix Option A/B et test réel sur allowlist.
2. **Dérive entre `main` et la production actuelle** → relevé lecture seule des liens `current` prod/préprod avant toute fusion/déploiement.
3. **CI actuellement rouge sur `main`** → priorité n° 1 de Phase 11 : intégrer `origin/fix/ci-typegen` avant tout nouveau PR de code.
4. **Duplication de logique web/mobile** → règle stricte : les Route Handlers `/api/v1/*` délèguent 100 % du métier à `src/lib/services/` et `src/lib/validations/`.
5. **Cohérence financière en mode hors connexion** → interdiction technique et UI d'émettre un reçu ou de marquer un paiement validé sans confirmation serveur.

---

## 5. Décisions encore nécessaires avant Phase 12

1. **Déblocage CI (`npm audit`)** : valider la remédiation des 3 sources CVE (`cross-spawn`, `effect`/`prisma`, `unzipper`/`exceljs`) pour fusionner PR #6 et PR #5 dans `main` avec CI 100 % verte, puis aligner `develop`.
2. **Relevé SSH VPS (lecture seule)** : exécuter les commandes lecture seule de `docs/handover/INFRASTRUCTURE.md` pour relever les SHA exacts de prod/préprod, l'état PM2, les sauvegardes et `restore-verify`.
3. **SMTP Phase 12** : valider **Option A** (SPF/DKIM Hostinger sur `ecomschool.fr`) ou **Option B** (sous-domaine transactionnel dédié), la boîte d'envoi confirmée et `EMAIL_SANDBOX_ALLOWLIST` pour la préprod.
4. **Nettoyage ultérieur des branches** : aucune branche n'a été supprimée ; confirmer ultérieurement si les 7 branches déjà fusionnées peuvent être archivées.
