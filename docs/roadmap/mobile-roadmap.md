# Audit Consolidation & Feuille de Route Mobile — ECOM-SCHOOL

> Réalisé le 15/12/2026 en lecture seule / préparation documentaire non destructive. **Aucune fusion, suppression de branche, modification DNS, activation SMTP ou opération VPS n'a été exécutée.**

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

### 1.2 État des Pull Requests et analyse PR #1 vs `main`

- **PR #3 & #4 (`feat/i18n-p0`)** : fusionnées dans `main` le 15/11/2026.
- **PR #2 (`cursor/audit-global-ecom-school-d898`)** : ouverte, 266 commits de retard sur `main` (obsolète par rapport à `docs/audit-global-2026-11.md` déjà présent dans `main`).
- **PR #1 (`docs: manuel utilisateur par profil`)** — **alerte importante avant retargeting vers `main`** :
  - PR #1 a été rédigée sur `phase-10-production-readiness` (-64 commits par rapport à `main`) et crée `docs/manuel-utilisateur/` (7 chapitres, 41 captures).
  - Entre-temps, le commit `dfaab8f` sur `main` a déjà ajouté une suite documentaire plus récente dans **`docs/manuels/src/`** (10 manuels par profil incluant **RH, Paie, Comptable, Secrétaire**, + 80+ captures dans `docs/manuels/captures/`) ainsi que **`docs/utilisateur/`** (`GUIDE_UTILISATEUR.md`, `GUIDE_ADMIN_ETABLISSEMENT.md`).
  - **Recommandation** : **ne pas** changer aveuglément la cible de PR #1 vers `main` (cela créerait un doublon incomplet sans RH/Paie/Compta générale/i18n). Soit (a) reporter les 2 précisions vérifiées de PR #1 (portée de `/app/preferences` et détails plateforme Abonnements/Supervision/Automatisations) dans `docs/manuels/src/` puis fermer PR #1, soit (b) confirmer explicitement si vous souhaitez tout de même fusionner `docs/manuel-utilisateur/` tel quel dans `main`.

### 1.3 Cohérence GitHub vs Releases déployées (lecture seule)

- **Production (`https://ecomschool.fr`)** : en ligne (Nginx 1.24.0 + Next.js), `buildId` observé : `bgeRoVV_Cn1NjXF7Ts0X8`.
- **Préproduction (`https://preprod.ecomschool.fr`)** : en ligne, `buildId` observé : `gNBnt3bWnxqyf3cx9nCC2`.
- **Constat** : prod et préprod tournent sur **deux builds différents**. Le SHA Git exact déployé n'est pas exposé publiquement par HTTP (ce qui est sain pour la sécurité) et nécessite un relevé en lecture seule sur le VPS (après GO) :
  ```bash
  readlink -f /var/www/ecomschool/current /var/www/ecomschool-preprod/current
  ```

### 1.4 Audit de la CI (`.github/workflows/ci.yml`)

- **Workflow existant sur `main`** : 3 jobs (`check`, `recette`, `migrations`), déclenché sur push `main`/`phase-10-production-readiness` et PR `main`.
- **Anomalie bloquante actuelle** : les **10 derniers runs CI sur `main` ont échoué**. Le correctif existe déjà sur `origin/fix/ci-typegen` (`cfcd5ff` : ajout de `npx next typegen` avant `tsc` + service PostgreSQL pour `next build`).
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

## 5. Actions en attente de votre GO explicite

1. **CI** : ouvrir/fusionner le correctif `fix/ci-typegen` dans `main` pour repasser la CI au vert.
2. **PR #1 & PR #2** : confirmer si on reporte les 2 précisions de PR #1 dans `docs/manuels/src/` puis ferme PR #1 (et PR #2 obsolète), ou si vous souhaitez conserver `docs/manuel-utilisateur/`.
3. **Branches** : créer `develop` depuis `main` et autoriser (ou non) le nettoyage des 7 branches déjà fusionnées.
4. **VPS (lecture seule)** : autoriser la vérification des SHA déployés (`prod` vs `preprod`) et de l'état des crons / `restore-verify`.
5. **SMTP Phase 12** : valider Option A (SPF/DKIM sur `ecomschool.fr`) ou Option B (sous-domaine dédié), la boîte d'envoi et `EMAIL_SANDBOX_ALLOWLIST`.
