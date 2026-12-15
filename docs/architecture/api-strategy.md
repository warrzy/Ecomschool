# Stratégie API Commune (`/api/v1`) — ECOM-SCHOOL

> Document d'architecture non destructif (Phase 11 — Consolidation).

## 1. Audit de l'architecture Next.js actuelle (`main`)

- **Pages & mutations web** : majoritairement basées sur des **React Server Components** + **Server Actions** (`actions.ts` dans `src/app/app/(tenant)/`, `src/app/parent/`, `src/app/student/`, `src/app/teacher/`, `src/app/platform/`).
- **Route Handlers existants (`src/app/api/`)** — seulement **4 routes** :
  1. `src/app/api/auth/[...nextauth]/route.ts` — NextAuth v4 (`CredentialsProvider`, session JWT 12 h via cookies).
  2. `src/app/api/cron/route.ts` — Exécution planifiée des jobs, automatisations, maintenance Mobile Money et purge de rétention (protégée par `CRON_SECRET` en temps constant).
  3. `src/app/api/documents/verify/[code]/route.ts` — Vérification publique de documents administratifs (QR code).
  4. `src/app/api/webhooks/mobile-money/[providerId]/route.ts` — Callbacks signés des prestataires Mobile Money.
- **Point fort majeur** : la logique métier est déjà largement découplée dans **`src/lib/services/`** (~75 fichiers de services métier réutilisables) et validée par **Zod v4** dans **`src/lib/validations/`** (17 fichiers).
- **Point d'attention** : les guards actuels (`src/lib/tenant/context.ts` et `src/lib/permissions/guard.ts`) appellent `redirect("/login")` / `redirect("/app/forbidden")` (Next.js App Router). Pour l'API REST `/api/v1/*`, il faut un adaptateur d'authentification/autorisation dédié qui retourne des réponses JSON HTTP (`401`, `403`, `404`, `422`, `429`) en réutilisant les mêmes fonctions sous-jacentes de `src/lib/permissions/rbac.ts` et `src/lib/services/platform/modules.ts`.

## 2. Principes de l'API REST versionnée `/api/v1`

- **Zéro dépendance au rendu web** : les applications mobiles n'appellent jamais de Server Actions.
- **Façades fines** : chaque Route Handler `/api/v1/*` valide les entrées (Zod), vérifie le contexte auth + RBAC + abonnement + tenant, appelle directement le service dans `src/lib/services/`, et formate la réponse.
- **Exposition minimale** : n'exposer que les endpoints réellement consommés par les applications mobiles.

### Cartographie cible des endpoints vers les services existants

| Préfixe | Usage principal | Services métier réutilisés (`src/lib/services/`) |
| --- | --- | --- |
| `/api/v1/auth/*` | Login, refresh (rotation), logout, logout-all, appareils, reset password | `lib/auth/password.ts`, `lib/auth/ratelimit.ts`, `comm/automations.ts` (`delivery.password_reset`) |
| `/api/v1/me` | Profil, memberships actives, école sélectionnée, rôles, permissions effectives, modules d'abonnement | `permissions/rbac.ts`, `platform/modules.ts` |
| `/api/v1/schools` | Liste des écoles autorisées pour l'utilisateur, infos établissement, années/périodes | `schools.ts`, `academic.ts` |
| `/api/v1/students` | Liste/recherche paginée, fiche élève, inscriptions (Pro) ; profil personnel (Élève) | `students.ts`, `enrollments.ts`, `portal/student.ts` |
| `/api/v1/parents` | Enfants vérifiés (`StudentGuardian`), tableau de bord parent, demandes | `portal/parent.ts`, `guardians.ts`, `parent-requests.ts` |
| `/api/v1/teachers` | Classes & matières affectées (`TeachingAssignment`) | `teachers.ts`, `classes.ts` |
| `/api/v1/classes` | Classes, effectifs, matières | `classes.ts`, `subjects.ts` |
| `/api/v1/attendance` | Appel, saisie/consultation absences & retards | `attendance.ts` |
| `/api/v1/grades` | Évaluations, saisie/consultation notes, moyennes, bulletins | `grading/*`, `deliberations.ts` |
| `/api/v1/timetables` | Emplois du temps, séances | `schedules.ts` |
| `/api/v1/homework` | Contenus de cours, devoirs, ressources pédagogiques | `CourseContent` (extension progressive si besoin) |
| `/api/v1/payments` | Frais, échéances, encaissements, reçus PDF, intents Mobile Money | `finance/fees.ts`, `finance/payments.ts`, `portal/parentPayments.ts`, `payments/mobileIntents.ts` |
| `/api/v1/invoices` | Factures scolaires / reçus / PDF signés | `pdf/invoice.ts`, `pdf/receipt.ts`, `pdf/report-card.ts` |
| `/api/v1/documents` | Documents administratifs et scolaires (téléchargement contrôlé) | `documents.ts`, `administrative-docs.ts` |
| `/api/v1/notifications` | Liste paginée, non-lues, marquer lu, préférences, enregistrement token push | `notifications.ts`, `comm/preferences.ts` + nouveau service `DevicePushToken` |
| `/api/v1/subscriptions` | Statut abonnement & entitlements de l'école (lecture) | `platform/subscriptions.ts`, `platform/modules.ts` |
| `/api/v1/sync` | Pull différentiel + push batch offline-first | Moteur de synchro (`docs/architecture/offline-sync.md`) |

## 3. Conventions de contrat API

- **Format de réponse standardisé** :
  - Succès : `{ "ok": true, "data": ..., "meta": { "cursor"?: string, "hasMore"?: boolean, "serverTime": string } }`
  - Erreur : `{ "ok": false, "error": { "code": "FORBIDDEN", "message": "...", "details"?: [...] }, "requestId": "..." }`
- **Pagination** : par curseur (`?cursor=...&limit=20`, max `100`) pour les flux mobiles (notifications, paiements, absences), avec filtres explicites (`academicYearId`, `periodId`, `classroomId`, `updatedSince`).
- **Idempotence** : en-tête obligatoire `X-Idempotency-Key` (UUID v4) sur toutes les mutations sensibles (encaissements, saisie d'appel/notes, intents Mobile Money, push offline), dédupliqué en base PostgreSQL.
- **Rate limiting** : réutilisation et renforcement de `src/lib/auth/ratelimit.ts` (login, refresh, reset-password, endpoints d'écriture).
- **Documentation & SDK** : spécification **OpenAPI 3.1** générée/validée depuis les schémas Zod (`docs/api/openapi-v1.yaml`), servant à générer le client TypeScript dans `packages/api-client/`.
- **Compatibilité ascendante** : évolution additive dans `/api/v1`, en-tête `X-App-Version` / `X-App-Platform` pour gestion de version minimale depuis le Super Admin.

## 4. Stratégie d'authentification mobile

Le système web NextAuth (`src/lib/auth/options.ts`, cookie JWT 12 h) reste **strictement inchangé**. L'authentification mobile s'ajoute en parallèle sous `/api/v1/auth/*` :

1. **Access Token (JWT signé HS256/EdDSA, secret distinct `MOBILE_JWT_SECRET`)** :
   - Durée courte : **15 minutes**.
   - Claims minimaux : `sub` (userId), `sid` (sessionId), `did` (deviceId), `app` (`parents` | `eleves` | `pro`), `iat`, `exp`.
   - Aucune permission figée dans le token : les rôles, `SchoolMembership` actifs et entitlements d'abonnement sont vérifiés côté serveur.
2. **Refresh Token (opaque 256 bits aléatoire, stocké haché SHA-256 en base)** :
   - Durée : **30 jours** (glissant, plafond absolu 90 jours).
   - **Rotation stricte** à chaque `/api/v1/auth/refresh` : l'ancien refresh token est invalidé immédiatement ; toute réutilisation d'un token déjà tourné révoque toute la famille de session (détection de vol).
   - Stocké uniquement dans **SecureStore** (Keychain iOS / Keystore Android) côté appareil. Jamais de mot de passe stocké localement.
3. **Modèle Prisma cible (Phase 14)** :
   - `MobileDevice` (`id`, `userId`, `platform`, `appId`, `deviceName`, `appVersion`, `pushToken`, `pushEnabled`, `lastSeenAt`, `revokedAt`).
   - `MobileSession` (`id`, `userId`, `deviceId`, `refreshTokenHash`, `familyId`, `expiresAt`, `revokedAt`, `createdAt`, `rotatedAt`).
4. **Révocation & sécurité** :
   - Déconnexion d'un appareil (`POST /api/v1/auth/logout`) ou de tous les appareils (`POST /api/v1/auth/logout-all`).
   - Suspension d'utilisateur (`User.status !== ACTIVE`) ou de `SchoolMembership` → rejet immédiat sur toute requête API (`401`/`403`).
   - Sélection d'établissement : en-tête `X-School-Id` validé systématiquement contre les `SchoolMembership` actifs de l'utilisateur (et pour un parent, contre les liens `StudentGuardian` vérifiés).
   - Biométrie locale : déverrouillage optionnel de l'accès à SecureStore sur l'appareil (ne remplace pas l'authentification serveur).
