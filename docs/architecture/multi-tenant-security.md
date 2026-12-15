# Sécurité et Isolation Multi-Tenant — ECOM-SCHOOL

> Document d'architecture non destructif (Phase 11 — Consolidation).

## 1. Fondations existantes (`main`)

ECOM-SCHOOL applique déjà plusieurs garde-fous multi-tenant solides à préserver et étendre à l'API `/api/v1` :

- **Rattachement par `SchoolMembership`** : `src/lib/auth/options.ts` et `src/lib/tenant/context.ts` ne s'appuient plus sur le champ legacy `User.schoolId` ; l'établissement actif est résolu depuis `SchoolMembership` avec `status = "ACTIVE"` et `School.status = "ACTIVE"`.
- **Double verrouillage RBAC + Abonnement** : `requireSchoolPermission()` (`src/lib/permissions/guard.ts`) vérifie à la fois `userHasSchoolPermission()` et `isPermissionCoveredBySubscription()` (en suspension, les lectures restent possibles, les écritures sont bloquées).
- **Vérification d'appartenance ressource** : `assertSchoolResourceAccess(ctx, resourceSchoolId)` et filtres `where: { schoolId }` dans les services `src/lib/services/`.
- **Notifications isolées par tenant** : `schoolScope(schoolId)` dans `src/lib/services/notifications.ts` (correctif M5) garantit qu'un utilisateur membre de plusieurs écoles ne reçoit que les notifications de l'école active + globales (`schoolId: null`).
- **Protection authentification** : coût bcrypt constant (`dummyCompare`), throttle mémoire (`throttleKey`), verrouillage persistant (`isLocked` / `recordLoginFailure` dans `src/lib/auth/ratelimit.ts`), comparaison en temps constant `timingSafeEqual` sur `/api/cron`.
- **Secrets fournisseurs** : convention `src/lib/services/payments/providers/secrets.ts` — la base stocke uniquement des noms de variables d'environnement (`*Ref`), jamais de secret en clair, jamais renvoyé au client.
- **Traçabilité & rétention** : `AuditLog` (`src/lib/services/audit.ts`) et purge configurable (`src/lib/services/retention.ts`, `RETENTION_*_DAYS`).

## 2. Règles strictes pour l'API `/api/v1` et les applications mobiles

1. **Ne jamais faire confiance au `schoolId` client** :
   - Pour les utilisateurs mono-école, `schoolId` est dérivé côté serveur.
   - Pour les utilisateurs multi-établissements (ex. parent ayant des enfants dans deux écoles ECOM-SCHOOL, ou enseignant intervenant dans deux établissements), le client peut envoyer `X-School-Id`, mais le serveur **valide obligatoirement** qu'il existe une `SchoolMembership` `ACTIVE` (et pour un parent, un lien `StudentGuardian` vérifié pour l'enfant demandé) avant toute lecture ou écriture.
2. **Contrôle systématique RBAC + Entitlements sur chaque Route Handler** :
   - Créer un wrapper unique `withApiAuth(req, { scope: "school" | "platform" | "portal", permission?, allowSuspendedRead? })` qui retourne `401`/`403` JSON — interdit d'accéder à `prisma` dans un Route Handler `/api/v1/*` sans passer par ce wrapper et les services de `src/lib/services/`.
3. **Protection des données des mineurs** :
   - L'app **Élèves** est en lecture seule sur notes, résultats, absences et finances (aucun endpoint d'écriture exposé au rôle `STUDENT`).
   - Les fichiers/documents (bulletins, reçus, pièces administratives) sont servis via endpoints authentifiés vérifiant `(schoolId, studentId/guardianId)` — jamais d'URL statique publique non signée.
   - Notifications push sans données scolaires ou financières sensibles sur l'écran verrouillé.
   - Suppression intégrale du cache SQLite local et des fichiers temporaires à la déconnexion.
4. **Protection des données financières** :
   - Zéro validation locale de paiement hors ligne ; zéro génération de numéro de reçu officiel hors serveur.
   - Idempotence obligatoire (`X-Idempotency-Key`) sur les encaissements et intents Mobile Money.
   - Aucun paiement LIVE activé (`MOBILE_MONEY_LIVE_ENABLED=false`).
5. **Protection des secrets** :
   - PostgreSQL n'est jamais exposé publiquement (écoute locale VPS uniquement) ni aux applications mobiles.
   - Aucune clé SMTP, MailerLite, PayDunya/Mobile Money, `CRON_SECRET` ou `MOBILE_JWT_SECRET` ne figure dans les applications mobiles, le dépôt GitHub, les logs ou les réponses API.

## 3. Plan de tests de sécurité et d'isolation (bloquant en CI)

À intégrer dans `.github/workflows/ci.yml` (dès Phase 11 / 14) :

| Contrôle | Ce qui est vérifié |
| --- | --- |
| **Isolation multi-tenant** | Création de 2 écoles A et B en base isolée : un token/session de A reçoit `403`/`404` sur tout `studentId`, `paymentId`, `documentId`, `notificationId`, `templateId` de B (web + `/api/v1`). |
| **RBAC & abonnements** | Matrice par rôle (`PARENT`, `STUDENT`, `TEACHER`, `CASHIER`, `BURSAR`, `ADMIN_SCHOOL`, `PLATFORM_SALES`, `PLATFORM_OWNER`) + école suspendue (écriture refusée, lecture autorisée) + module non souscrit (`403`). |
| **Auth mobile** | Access token expiré → `401` ; refresh token déjà utilisé (rejeu) → révocation de toute la famille `MobileSession` ; user suspendu → rejet immédiat. |
| **Audit dépendances & secrets** | `npm audit --audit-level=high --omit=dev` (déjà en CI) + vérification absence de secrets hardcodés. |
