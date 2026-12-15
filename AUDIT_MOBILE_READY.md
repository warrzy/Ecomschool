# Préparation mobile — ECOM-SCHOOL

Date : 15 décembre 2026 (Europe/Paris).
Code applicatif lu : `main` `147a859`. Stratégie lue : PR #5 (`docs/architecture/mobile-strategy.md`, `api-strategy.md`, `offline-sync.md`, `docs/roadmap/mobile-roadmap.md`).

## 1. Constat

Il n’existe aucune application Android ou iOS, aucun projet Expo, aucun client React Native, aucune route `/api/v1` dans `main`. La préparation mobile est documentaire et se trouve dans une PR ouverte, non fusionnée, non déployée.

Le backend web est réutilisable : services métier, Prisma, permissions, file de notifications, abonnements. L’authentification actuelle est NextAuth credentials, session web, JWT 12 h. Elle ne fournit pas d’access token court, de refresh token rotatif, ni de registre d’appareils.

## 2. Cible, telle que la PR #5 la décrit

Trois applications, un backend, une API, une base :

| Application | Profils | Hors connexion |
| --- | --- | --- |
| ECOM-SCHOOL Parents | parents, plusieurs enfants | consultation du dernier cache |
| ECOM-SCHOOL Élèves | élèves, lecture | consultation |
| ECOM-SCHOOL Pro | direction, scolarité, enseignant, caisse, finance, RH, secrétariat | appel, absences, notes en file locale ; encaissement confirmé uniquement par le serveur |

Le Super Admin reste sur le web. La comptabilité générale et la paie restent sur le web.

Stack étudiée dans la stratégie, non installée : React Native, Expo, Expo Router, TypeScript, TanStack Query, SQLite, SecureStore, Expo Notifications, FCM, APNs. Monorepo progressif, sans déplacer l’application Next.js.

## 3. Conditions avant d’écrire une application

1. API REST `/api/v1` qui appelle les services existants, sans recopier les Server Actions et sans exposer PostgreSQL.
2. OpenAPI, pagination, erreurs stables, limitation de débit, clé d’idempotence.
3. Access token court, refresh token hashé avec rotation et détection de réutilisation, révocation à la déconnexion, registre d’appareils.
4. Même isolation `SchoolMembership` et mêmes permissions que le web.
5. Synchronisation : `pull` depuis un curseur, `push` revalidé côté serveur. Les notes verrouillées et les paiements refusés hors ligne. Aucun reçu officiel généré sur l’appareil.
6. Purge du cache local à la déconnexion. Données des mineurs et données financières chiffrées au repos sur l’appareil (SecureStore pour les jetons, base locale chiffrée pour le cache).
7. Tests d’isolation inter-écoles et de matrice de permissions dans la CI, aujourd’hui absents.

## 4. Niveau

Préparation documentaire. Le produit web n’est pas bloqué par l’absence des applications. La commercialisation initiale ne dépend pas des trois stores.
