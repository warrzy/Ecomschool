# Backlog détaillé des prochaines évolutions — ECOM-SCHOOL

> **Ne pas développer simultanément toutes les phases.** Chaque phase démarre après validation de la précédente et GO explicite de l'utilisateur. Les 3 applications mobiles partagent **le même backend Next.js, la même API `/api/v1/*`, les mêmes services métier `src/lib/services/` et la même base PostgreSQL**.

---

## Prérequis immédiat — Fin de Phase 11 (Déblocage CI & VPS)

1. **Corriger les CVE bloquantes de `npm audit --audit-level=high --omit=dev`** (`cross-spawn`, `effect`/`prisma`, `unzipper`/`exceljs`) sans désactiver le contrôle CI ni casser Prisma 7 / ExcelJS.
2. **Fusionner [PR #6](https://github.com/warrzy/Ecomschool/pull/6)** (`fix/ci-typegen` → `main`) puis **[PR #5](https://github.com/warrzy/Ecomschool/pull/5)** (architecture + manuels consolidés + dossier `docs/handover/`) dès que la CI est 100 % verte.
3. **Mettre à jour `develop`** sur le nouveau `main` consolidé.
4. **Relever en lecture seule les SHA VPS** (`ecomschool-prod` vs `ecomschool-preprod`), PM2, crons, backups et `restore-verify` (commandes dans `docs/handover/INFRASTRUCTURE.md`).
5. **Activer la protection de branche sur `main`** (PR obligatoire + CI verte bloquante).

---

## Phase 12 — SMTP transactionnel (Hostinger)

Références : `docs/deployment/smtp-configuration.md`, `docs/architecture/notification-strategy.md`.

- **DNS (bloquant avant envoi réel)** : valider le choix **Option A** (ajout SPF + DKIM Hostinger sur `ecomschool.fr`, en conservant MX LWS) vs **Option B** (sous-domaine dédié ex. `notify.ecomschool.fr`, risque zéro sur le mail existant). Aucune modification DNS sans GO.
- **Abstraction `EmailTransport`** sous `src/lib/services/comm/email/` :
  - Connecteur `HostingerSmtpTransport` (Nodemailer, TLS/465 ou STARTTLS/587, timeout, pool borné).
  - Connecteur `MailpitTransport` pour dev/test local.
  - Conservation du mode `WebhookEmailTransport` existant (`EMAIL_PROVIDER_URL`) comme fallback.
- **Réutilisation intégrale du socle existant** :
  - File persistante PostgreSQL `Job` (`src/lib/services/comm/queue.ts`) — **pas de Redis**.
  - `MessageDelivery` (`src/lib/services/comm/deliver.ts`), déduplication `dedupKey` (`P2002`), retry exponentiel (2–60 min) → statut `DEAD`.
  - `MessageTemplate` (`src/lib/services/comm/templates.ts`) avec modèles HTML/texte responsives (bienvenue, réinitialisation MDP, invitation, reçu, alerte absence, bulletin publié, échéance abonnement).
- **Mode Sandbox préproduction** : `EMAIL_SANDBOX_MODE=true` + `EMAIL_SANDBOX_ALLOWLIST` empêchant tout envoi hors adresses autorisées.
- **Administration centrale `/platform/messaging`** : état du transport SMTP (sans exposer les secrets), bouton test d'envoi sur allowlist, historique `MessageDelivery`, filtres par école/canal/statut, rejeu des jobs `DEAD`.
- **Tests** : non-blocage métier en cas de panne SMTP, déduplication, retry/DEAD, sandbox allowlist, tests réels préprod (`SPF/DKIM/DMARC=PASS`) avant tout GO prod.

---

## Phase 13 — Marketing (MailerLite) et notifications multicanales

Référence : `docs/architecture/notification-strategy.md`.

- **MailerLite strictement séparé** (`src/lib/services/marketing/mailerlite.ts`) :
  - Réservé aux prospects, newsletters commerciales et communication B2B écoles.
  - **Interdiction absolue** de synchroniser les élèves, les parents mineurs ou d'y envoyer des emails transactionnels.
  - Webhook opt-out signé (`MAILERLITE_WEBHOOK_SECRET`).
- **Notifications internes** : enrichissement des événements métier sur `Notification` (`src/lib/services/notifications.ts`).
- **SMS & WhatsApp** : harmonisation sur `comm/deliver.ts` ; **aucun envoi réel activé sans GO explicite** (`WHATSAPP_DRY_RUN=1` par défaut).
- **Préférences & consentements** : cohérence `UserCommPreference` (`/app/preferences`), `GuardianCommConsent` (`Pédagogie → Parents`), `CommConsentEvent`, règle `TRANSACTIONAL` toujours autorisé, WhatsApp opt-in explicite.
- **Préparation Push** : modèle `MobileDevice` (token FCM/APNs, plateforme, langue, révocation à la déconnexion), envoi anonymisé sur écran verrouillé.

---

## Phase 14 — API Mobile Ready (`/api/v1`)

Références : `docs/architecture/api-strategy.md`, `docs/architecture/offline-sync.md`, `docs/architecture/multi-tenant-security.md`.

- **Authentification mobile dédiée** (sans casser NextAuth web) :
  - `POST /api/v1/auth/login`, `/refresh`, `/logout`, `/me`.
  - Access token JWT court (15 min) + refresh token rotatif hashé en base (`MobileSession`, `MobileDevice`) avec détection de réutilisation et révocation immédiate.
- **Middleware `withApiAuth`** :
  - Résolution tenant stricte via `SchoolMembership` (`ACTIVE`) + `School.status`.
  - Vérification RBAC + couverture abonnement.
  - Réponses JSON `401`/`403` standardisées (jamais `redirect()`).
- **Endpoints REST `/api/v1/*`** déléguant 100 % aux services `src/lib/services/` :
  - Parent, Élève, Enseignant, Pro/Direction, Caisse/Finance, Notifications, Documents.
- **Synchronisation offline-first** :
  - `GET /api/v1/sync/pull?since=<cursor>&entities=...`
  - `POST /api/v1/sync/push` avec `X-Idempotency-Key`, re-vérification des permissions/verrous côté serveur, rejet des notes verrouillées, **interdiction totale de validation de paiement ou de génération de reçu officiel hors ligne**.
- **Contrat & SDK** : spécification OpenAPI 3.1 générée/versionnée + client TypeScript typé partagé (`packages/api-client`).
- **Tests CI bloquants** : isolation multi-tenant inter-écoles, matrice RBAC, rotation/révocation refresh token, protection mineurs, idempotence sync.

---

## Phase 15 — Application ECOM-SCHOOL Parents (Android & iOS)

Référence : `docs/architecture/mobile-strategy.md`.

- Stack mutualisée React Native / Expo (monorepo progressif sans déplacer l'app web ni casser `deploy/scripts/deploy.sh`).
- Auth SecureStore + biométrie, sélecteur multi-enfants / multi-écoles.
- Consultation notes publiées, moyennes, bulletins PDF, emploi du temps, absences/justifications, annonces, demandes administratives, frais/échéanciers/reçus `REC-…`.
- Paiement Mobile Money **sandbox uniquement** (LIVE hors scope sans GO).
- Push FCM/APNs anonymisé + cache lecture SQLite offline.

---

## Phase 16 — Application ECOM-SCHOOL Pro (Android & iOS)

Référence : `docs/architecture/mobile-strategy.md`.

- Application unique multi-rôles (navigation dynamique pilotée par `/api/v1/me` : direction, gestionnaire, enseignant, comptable, caissier, secrétariat, RH/paie). **Pas de 4e app Super Admin.**
- **Enseignant** : emploi du temps, appel/absences et saisie de notes en mode offline-first (file `sync_outbox` SQLite), cahier de textes.
- **Direction / Gestionnaire / Secrétariat** : tableaux de bord, élèves, parents, annonces, validations.
- **Caissier / Comptable** : encaissements et reçus **strictement connectés au serveur** (jamais de reçu officiel hors ligne).

---

## Phase 17 — Application ECOM-SCHOOL Élèves (Android & iOS)

Référence : `docs/architecture/mobile-strategy.md`.

- Portail élève mobile **strictement en lecture seule** : emploi du temps, notes publiées, moyennes, bulletins PDF, devoirs/ressources, absences, bandeau notifications/push.
- Protection renforcée des mineurs (aucune mutation académique/financière, purge complète du cache SQLite local à la déconnexion).

---

## Phase 18 — Publication et industrialisation

- Tests sur appareils physiques Android entrée de gamme (connectivité instable / 3G) et iOS.
- Audit sécurité mobile (stockage chiffré, certificat/TLS, expiration sessions, révocation appareil).
- EAS Build / Submit vers **Google Play Store** et **Apple App Store** (3 fiches distinctes).
- Versioning minimum piloté par Super Admin, monitoring crash/performances, déploiement progressif (internal → closed beta → production).
