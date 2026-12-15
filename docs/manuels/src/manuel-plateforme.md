<!-- title: Manuel Administrateur plateforme ECOM-TOUCH -->
# Manuel administrateur plateforme — ECOM-TOUCH

Manuel de l'équipe ECOM-TOUCH : supervision multi-établissements sous
`/platform`. Cet espace est **distinct** des espaces écoles — il gère
les établissements clients, les offres commerciales, les abonnements et
la santé du service. Il n'accède **jamais** aux données des élèves.

## 1. Référentiel des établissements

**Menu :** Établissements (`/platform/schools`)

![Établissements](captures/platform-schools.png)

Table de tous les établissements : nom, code, ville, membres, années,
statut. Actions par ligne : **Fiche** (détail) et **Suspendre**
(suspension de l'accès — lecture seule côté école).

- **Créer un établissement** : identité, code unique, contact
  administrateur — l'onboarding invite ensuite le premier
  administrateur.

## 2. Onboarding

**Menu :** Création établissement (`/platform/onboarding`)

![Onboarding](captures/platform-onboarding.png)

Assistant de mise en service d'un nouveau client : création de
l'école → premier compte administrateur → vérifications de
provisionnement. À l'issue, l'école est autonome pour son paramétrage.

## 3. Offres et modules

**Menus :** Offres (`/platform/plans`), Modules (`/platform/modules`)

![Offres](captures/platform-plans.png)

- **Offres** : plans commerciaux (modules inclus, limites d'effectif,
  tarif).
- **Modules** : catalogue technique de la plateforme avec dépendances
  (ex. états comptables ⇒ comptabilité) — un module activé tire ses
  prérequis.

## 4. Abonnements et factures

**Menus :** Abonnements (`/platform/subscriptions`),
Factures (`/platform/invoices`)

![Abonnements](captures/platform-subscriptions.png)

- **Abonnements** : rattachement école ↔ offre, cycle mensuel/annuel, statut (*Essai → Actif → Impayé → Grâce → Suspendu → Expiré / Résilié*), échéance et accès **Gérer** vers la fiche établissement.
  - **Demandes de changement d'offre** : toute demande d'un établissement apparaît en attente et nécessite une validation explicite (**Approuver** ou **Refuser** — aucune activation automatique).
  - **Cycle de vie** : les transitions sont appliquées automatiquement par la tâche planifiée ou à la demande via **Appliquer le cycle de vie (grâce/suspension/expiration)**. Un abonnement **Suspendu** bascule l'école en lecture seule (données conservées) ; **Expiré** ou **Résilié** coupe l'accès.
- **Factures** : émission et suivi des factures plateforme.

## 5. Supervision

**Menu :** Supervision (`/platform/monitoring`)

![Supervision](captures/platform-monitoring.png)

Écran de supervision **en lecture seule** affichant l'état et la latence de la base de données, la version et l'uptime de l'application, le volume d'audit sur 24 h et les erreurs récentes, les compteurs d'utilisation globale (établissements actifs, comptes, élèves, inscriptions, paiements, factures SaaS), la répartition des abonnements par statut, les migrations déployées et les 15 derniers événements d'audit plateforme.

## 6. Automatisations

**Menu :** Automatisations (`/platform/automations`)

Suivi de la file de jobs PostgreSQL (en attente, en cours, terminés, `DEAD`), de l'état des canaux configurés (email, SMS, WhatsApp), des livraisons par canal (avec coût SMS cumulé), des jobs récents et des exécutions planifiées. Les comptes disposant du droit de gestion peuvent déclencher manuellement trois actions (chacune avec panneau de confirmation) :

- **Exécuter les jobs dus** : force l'exécution immédiate des jobs en attente sans perturber le cron.
- **Planifier le sweep SaaS** : planifie le passage quotidien (rappels d'abonnement, purge de rétention ; une seule exécution par jour).
- **Purge de rétention** : supprime définitivement les données dont la durée de rétention est expirée (livraisons, notifications, anciens journaux d'audit, invitations et jobs terminés) sur tous les établissements — action irréversible demandant de saisir `PURGER` pour confirmer.

## 7. Autres entrées

| Menu | Fonction |
|---|---|
| Demandes | Demandes d'inscription publiques d'écoles prospects |
| Administrateurs | Comptes de l'équipe plateforme |
| Audit | Journal d'audit plateforme — qui a fait quoi, quand |
| Assistance | Sessions d'assistance horodatées dans une école (motif obligatoire, email du responsable, durée max 72 h) — **visibles par l'école** (bandeau), tracées et sans contournement de permission |
| Profil | Votre compte |

## 8. Règles d'exploitation

- **Principe du moindre accès** : `/platform` ne lit pas les données
  métier des écoles ; l'assistance se fait par session dédiée, visible
  et expirante.
- **Suspendre ≠ supprimer** : la suspension préserve toutes les
  données et coupe l'accès ; la suppression n'existe pas en self-service.
- **Audit first** : toute action sensible (suspension, changement de
  plan, session d'assistance) est journalisée.
