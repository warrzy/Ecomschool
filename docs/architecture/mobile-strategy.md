# Stratégie Mobile — ECOM-SCHOOL

> Document d'architecture non destructif (Phase 11 — Consolidation). Aucun changement structurel du dépôt ne sera exécuté sans validation explicite (GO).

## 1. Principes directeurs

- **Backend unique** : les trois applications mobiles et la plateforme web partagent le même backend Next.js, les mêmes services métier (`src/lib/services/`) et la même base PostgreSQL via Prisma. Aucun backend indépendant par application.
- **Zéro duplication métier** : toutes les règles (RBAC, isolation multi-tenant, couverture par abonnement `isPermissionCoveredBySubscription`, calculs financiers/pédagogiques) restent côté serveur.
- **Super Admin web uniquement** : l'administration centrale SaaS (`/platform`) reste une interface web responsive. Pas de 4e application mobile dans cette feuille de route.
- **Adaptation marché africain** : smartphones Android d'entrée de gamme, faible bande passante, FCFA/XOF (et multi-devises via `src/lib/format/money.ts` + `src/lib/config/countries.ts`), mode hors connexion maîtrisé.

## 2. Les trois applications mobiles cibles

| Application | Public cible | Identifiant cible (exemple) | Mode hors connexion | Spécificités |
| --- | --- | --- | --- | --- |
| **ECOM-SCHOOL Parents** | Parents et responsables légaux (`PARENT`) | `fr.ecomschool.parents` | Lecture cachée (notes, EDT, bulletins PDF téléchargés, notifications, devoirs) | Multi-enfants et multi-établissements (liens `StudentGuardian` vérifiés), paiement Mobile Money (sandbox tant que LIVE non autorisé) |
| **ECOM-SCHOOL Élèves** | Élèves et étudiants (`STUDENT`) | `fr.ecomschool.eleves` | Lecture cachée (EDT, notes, bulletins, devoirs, ressources) | Protection des mineurs, lecture seule stricte sur notes/finances, UI adaptée à l'âge/niveau |
| **ECOM-SCHOOL Pro** | Direction, admin école, gestionnaire, enseignant, comptable, responsable financier, caissier, secrétaire | `fr.ecomschool.pro` | Lecture + écriture différée (appel/absences, saisie notes) ; **jamais de validation financière locale** | Navigation dynamique pilotée par `/api/v1/me` (rôles RBAC + modules de l'abonnement) |

## 3. Cartographie des fonctionnalités par profil et analyse des écarts

| Profil | Existant web (`main`) | Réutilisable pour mobile | Écarts à combler pour mobile |
| --- | --- | --- | --- |
| **Parent** | Portail `/parent`, `services/portal/parent.ts`, `parentPayments.ts`, `StudentGuardian`, `GuardianCommConsent` | Services lecture enfants/notes/bulletins/frais/reçus, intents Mobile Money (`services/payments/mobileIntents.ts`) | Endpoints `/api/v1/parents/*`, sélecteur multi-établissements sécurisé, préférences push parent, push FCM/APNs |
| **Élève** | Portail `/student`, `services/portal/student.ts`, `CourseContent`, `CourseSchedule`, `AttendanceRecord` | Services lecture EDT, notes, bulletins, absences, contenus de cours (`CourseContent`) | Endpoints `/api/v1/students/me/*`, modèle devoirs/exercices dédié si `CourseContent` insuffisant, calendrier examens |
| **Enseignant** | Portail `/teacher`, `services/attendance.ts`, `services/grading/*`, `services/schedules.ts` | Saisie présences, saisie notes, EDT, classes affectées (`TeachingAssignment`) | Endpoints `/api/v1/teachers/*` & `/api/v1/attendance` / `/api/v1/grades`, file de synchro offline appel/notes |
| **Direction / Admin école** | Espace `/app`, `services/dashboard.ts`, `services/students.ts`, `services/announcements.ts` | KPIs, effectifs, impayés, annonces, inscriptions | Endpoints `/api/v1/schools/*`, tableaux de bord synthétiques paginés |
| **Gestionnaire / Secrétaire** | `services/students.ts`, `enrollments.ts`, `reenrollment.ts`, `admissions.ts`, `administrative-docs.ts` | CRUD élèves, inscriptions, dossiers, absences, documents | Endpoints REST + génération/téléchargement PDF sécurisé |
| **Caissier** | `services/finance/payments.ts`, `fees.ts`, `accounts.ts`, `pdf/receipt.ts` | Encaissements, échéances, recherche élèves, reçus PDF | Endpoints `/api/v1/payments`, garde-fous stricts : aucun reçu officiel hors ligne |
| **Comptable / Resp. financier** | `services/finance/*`, `services/accounting/*`, `services/hr/*` | Recettes, dépenses, impayés, trésorerie, rapports | Synthèse mobile en consultation + validations autorisées ; SYSCOHADA complet conservé sur web |

## 4. Stack technique mobile retenue

- **Framework** : React Native + **Expo** (managed workflow / prebuild EAS) + **TypeScript** strict.
- **Navigation** : **Expo Router** (routage fichier + deep links natifs pour les notifications push).
- **Données & cache** : **TanStack Query** (cache HTTP, pagination, retry, invalidation) + **expo-sqlite** (persistance locale chiffrée pour l'offline-first).
- **Sécurité locale** : **expo-secure-store** (refresh token + clé de chiffrement SQLite), **expo-local-authentication** (biométrie facultative).
- **Push** : **Expo Notifications** adossé à **FCM** (Android) et **APNs** (iOS).
- **Mutualisation** : 1 base de code partagée générant 3 binaires distincts (identités, icônes, `bundleIdentifier`/`package`, permissions store et cycles de release indépendants).

## 5. Structure monorepo cible et migration progressive

Structure cible indicative :

```text
ecomschool/
  apps/
    web/                 # Application Next.js existante (déplacée en étape 2 uniquement après GO)
    mobile-parents/
    mobile-eleves/
    mobile-pro/
  packages/
    api-client/          # Client TypeScript généré depuis OpenAPI (/api/v1)
    types/               # Contrats DTO partagés web/mobile
    validation/          # Schémas Zod mutualisés (issus de src/lib/validations/)
    design-system/       # Composants UI React Native partagés
    auth/                # Client OAuth/JWT + rotation refresh token + SecureStore
    notifications/       # Enregistrement push + deep-linking
    offline-sync/        # File de mutations SQLite + moteur pull/push
  prisma/
  docs/
  deploy/
```

### Stratégie de migration sans risque pour la production

1. **Étape 0 (Phase 14 — immédiat après GO, zéro impact prod)** : conserver l'app web à la racine (`src/`, `prisma/`, `deploy/`) intacte. Aucun changement dans `deploy/scripts/deploy.sh`, PM2 ou Nginx. Exposer `/api/v1/*` directement depuis `src/app/api/v1/`.
2. **Étape 1 (Phase 15 — ajout des workspaces mobiles)** : activer `workspaces` npm (`mobile/*`, `packages/*`) tout en laissant l'app web à la racine. Les builds web (`npm ci && npm run build`) restent 100 % compatibles avec `deploy/scripts/deploy.sh`.
3. **Étape 2 (optionnelle, post-Phase 16 et sur GO dédié)** : déplacer l'app web dans `apps/web/` uniquement après adaptation et validation complète de `deploy/scripts/deploy.sh` et de `.github/workflows/ci.yml` en préproduction.

## 6. Paiements mobiles et règles des stores

- **Frais scolaires (Parents)** : biens/services physiques hors application (scolarité) → paiements Mobile Money (Orange Money, Moov Money, PayDunya) autorisés hors In-App Purchase selon les règles Google Play / App Store, à confirmer lors de la soumission (catégorie Éducation, paiement de frais scolaires réels).
- **Abonnements SaaS (Établissements)** : facturation B2B gérée sur le web (`/app/subscription` et `/platform/invoices`), non vendue en In-App Purchase dans l'app Pro.
- **Activation** : aucun paiement LIVE dans cette phase (`MOBILE_MONEY_LIVE_ENABLED=false`).
