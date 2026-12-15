# Stratégie Hors Connexion et Synchronisation — ECOM-SCHOOL

> Document d'architecture non destructif (Phase 11 — Consolidation). Conçue pour les contraintes de connectivité et de consommation de données mobiles en Afrique de l'Ouest.

## 1. Matrice offline-first par profil

| Profil / App | Lecture hors connexion (cache local) | Écriture hors connexion (file locale) | Interdictions strictes hors connexion |
| --- | --- | --- | --- |
| **Parents** | Dernières notes synchronisées, EDT, bulletins PDF déjà téléchargés, dernières notifications, devoirs/contenus, état des frais à la dernière synchro | Aucune mutation critique (brouillon de message/demande éventuellement) | Aucun paiement Mobile Money hors ligne |
| **Élèves** | EDT, notes publiées, bulletins téléchargés, devoirs, ressources téléchargées à la demande, notifications | Aucune (lecture seule stricte) | Aucune modification de notes/résultats/finances |
| **Enseignants (Pro)** | Classes affectées, listes d'élèves autorisées, EDT, évaluations ouvertes | **Appel en classe**, **saisie absences/retards**, **saisie de notes** sur périodes ouvertes | Publication de bulletins / délibérations |
| **Gestionnaires / Secrétaires (Pro)** | Listes élèves/classes autorisées, dossiers consultés | Saisie présences, préparation de brouillons administratifs | Clôture d'année, suppression définitive |
| **Caissier / Finance (Pro)** | Recherche élèves, état des échéances à la dernière synchro | Préparation d'un brouillon d'encaissement mis en file (statut visuel explicite *« En attente de confirmation serveur »*) | **Aucun paiement ne peut être affiché comme validé ni donner lieu à un reçu officiel ou numéro de quittance avant confirmation serveur.** |

## 2. Stockage local sécurisé et minimisation des données

- **Moteur** : **SQLite** (`expo-sqlite`) avec chiffrement de la base locale (SQLCipher / chiffrement applicatif des colonnes sensibles dont la clé est stockée dans **SecureStore**).
- **Minimisation (protection des mineurs)** :
  - Ne synchroniser que le périmètre strictement autorisé par le rôle (ex. un enseignant ne reçoit que les élèves de ses `TeachingAssignment`, un parent uniquement ses enfants `StudentGuardian`).
  - Les documents PDF (bulletins, reçus, pièces) ne sont téléchargés qu'à la demande de l'utilisateur (téléchargement facultatif pour économiser la data).
  - **Purge complète à la déconnexion** (ou à la révocation distante de la session) : suppression de la base SQLite locale, du cache TanStack Query et des fichiers PDF en cache.

## 3. File de mutations locales (`outbox`)

Chaque action créée hors ligne est enregistrée localement dans une table `sync_outbox` :

| Champ | Rôle |
| --- | --- |
| `id` | UUID v4 généré par le client — sert aussi de `X-Idempotency-Key` côté serveur |
| `schoolId` | Établissement actif au moment de la saisie |
| `entity` | Ex. `attendance.record`, `grade.upsert`, `payment.draft` |
| `payload` | Données validées localement par le schéma Zod partagé (`packages/validation`) |
| `clientTimestamp` | Horodatage ISO-8601 local (informatif ; le serveur reste l'horloge de référence) |
| `baseVersion` | Version / `updatedAt` connu de l'entité pour détecter les conflits |
| `status` | `PENDING` → `SYNCING` → `SYNCED` \| `CONFLICT` \| `REJECTED` |
| `attempts` / `lastError` | Gestion des reprises exponentielles après interruption réseau |

## 4. Protocole `/api/v1/sync`

1. **Pull différentiel (`GET /api/v1/sync/pull?since=<cursor>&entities=...`)** :
   - Ne renvoie que les enregistrements modifiés/supprimés depuis `since` dans le périmètre `(userId, schoolId, role, entitlements)`.
   - Réponse compacte paginée avec nouveau curseur `nextCursor` et `serverTime`.
   - Permet de limiter fortement la consommation de données mobiles.
2. **Push batch idempotent (`POST /api/v1/sync/push`)** :
   - Envoie un lot ordonné d'opérations de `sync_outbox`.
   - Chaque opération est traitée indépendamment dans le service métier existant, avec déduplication persistante par `id` (`SyncOperationLog` en PostgreSQL) : un rejeu réseau renvoie le résultat déjà enregistré sans créer de doublon.
   - Retourne un statut par opération : `APPLIED`, `DUPLICATE_OK`, `CONFLICT` (avec valeur serveur actuelle), `FORBIDDEN` (permission ou période expirée), `VALIDATION_ERROR`.

## 5. Résolution des conflits et permissions expirées

- **Règle générale** : **le serveur fait foi**.
- **Présences (`AttendanceRecord`)** : clé naturelle `(schoolId, studentId, date, session)` ; si déjà justifiée ou modifiée par la direction entre-temps, le serveur renvoie `CONFLICT` (la justification administrative n'est jamais écrasée silencieusement).
- **Notes (`Grade`)** : si la période est verrouillée (`CLOSED` / publiée) entre la saisie hors ligne et la synchro, le serveur renvoie `REJECTED (PERIOD_LOCKED)` et l'app informe l'enseignant.
- **Permissions / abonnement expirés** : si le rôle, la `SchoolMembership` ou le module d'abonnement a été retiré hors ligne, le serveur rejette la mutation (`403`), l'app bloque la file, rafraîchit `/api/v1/me` et affiche un message explicite.
- **Indicateur utilisateur** : bandeau discret indiquant l'état (*En ligne / Hors ligne*, nombre d'actions en attente, dernière synchronisation, bouton *Synchroniser maintenant*).
