# 7. Plateforme ECOM-TOUCH

[← Sommaire](README.md)

Ce chapitre s'adresse à l'équipe ECOM-TOUCH qui exploite ECOM-SCHOOL pour le compte des établissements clients. L'espace plateforme (`/platform`) est séparé des espaces établissement.

| Profil | Accès |
| --- | --- |
| Propriétaire plateforme (`PLATFORM_OWNER`) | Tout l'espace plateforme |
| Commercial plateforme (`PLATFORM_SALES`) | Offres, modules, abonnements et factures ; pas de création d'établissement ni de gestion des administrateurs |

## 7.1 Vue générale

**Vue générale** (`/platform`) résume l'activité : établissements, abonnements, facturation et alertes.

![Vue générale de la plateforme](img/70-plateforme-tableau-de-bord.png)

## 7.2 Établissements clients

- **Établissements** (`/platform/schools`) : liste des établissements clients, leur statut et leur abonnement ; accès à la fiche de chaque établissement.
- **Demandes** (`/platform/signup-requests`) : demandes déposées depuis la page publique **Inscription**. Étudiez-les puis acceptez ou refusez.
- **Création établissement** (`/platform/onboarding`) : crée un établissement, son offre et son premier compte administrateur. L'administrateur reçoit ensuite ses accès et paramètre son établissement (voir [chapitre 2](02-direction-etablissement.md)).

![Établissements clients](img/71-plateforme-etablissements.png)

![Création d'un établissement](img/72-plateforme-creation.png)

## 7.3 Offres, modules et abonnements

- **Modules** (`/platform/modules`) : fonctionnalités activables (élèves, emplois du temps, notes, bulletins, finances, portail parents…).
- **Offres** (`/platform/plans`) : formules commerciales, avec leur prix mensuel/annuel, leurs limites (élèves, utilisateurs) et leurs modules.
- **Abonnements** (`/platform/subscriptions`) : liste les abonnements de chaque établissement (offre, cycle mensuel/annuel, statut, échéance et accès **Gérer** vers la fiche établissement).
  - **Demandes de changement d'offre** : lorsqu'un établissement demande un changement d'offre, la demande apparaît en attente et nécessite une validation explicite (**Approuver** ou **Refuser** — aucune activation automatique).
  - **Cycle de vie** : les transitions (*Essai → Actif → Impayé → Grâce → Suspendu → Expiré / Résilié*) sont appliquées automatiquement par la tâche planifiée, ou à la demande via le bouton **Appliquer le cycle de vie (grâce/suspension/expiration)**. Un abonnement **Suspendu** laisse l'établissement en lecture seule (données conservées) ; **Expiré** ou **Résilié** coupe l'accès.
- **Factures** (`/platform/invoices`) : factures émises aux établissements et leur règlement.

Les modules d'un établissement découlent de son offre : un module retiré devient inaccessible dans l'établissement.

![Abonnements](img/73-plateforme-abonnements.png)

## 7.4 Exploitation

- **Administrateurs** (`/platform/administrators`) : comptes de l'équipe ECOM-TOUCH et leurs rôles.
- **Supervision** (`/platform/monitoring`) : écran de supervision en lecture seule affichant l'état et la latence de la base de données, la version et l'uptime de l'application, le volume d'audit sur 24 h et les erreurs récentes, les compteurs d'utilisation globale (établissements actifs, comptes, élèves, inscriptions, paiements, factures SaaS), la répartition des abonnements par statut, les migrations déployées et les 15 derniers événements d'audit plateforme.
- **Automatisations** (`/platform/automations`) : suivi de la file de jobs (en attente, en cours, terminés, morts), de l'état des canaux configurés (email, SMS, WhatsApp), des livraisons par canal (avec coût SMS cumulé), des jobs récents et des exécutions planifiées. Les comptes disposant du droit de gestion peuvent déclencher manuellement trois actions (chacune avec panneau de confirmation) :
  - **Exécuter les jobs dus** : force l'exécution immédiate des jobs en attente sans perturber le cron.
  - **Planifier le sweep SaaS** : planifie le passage quotidien (rappels d'abonnement, purge de rétention ; une seule exécution par jour).
  - **Purge de rétention** : supprime définitivement les données dont la durée de rétention est expirée (livraisons, notifications, anciens journaux d'audit, invitations et jobs terminés) sur tous les établissements — action irréversible demandant de saisir `PURGER` pour confirmer.
- **Audit** (`/platform/audit`) : journal des actions sensibles.
- **Assistance** (`/platform/support`) : ouverture d'une **session d'assistance contrôlée** sur un établissement. Choisissez l'établissement, saisissez un **motif** (obligatoire), l'email du responsable de l'établissement qui l'autorise et une durée en heures (72 h maximum), puis **Démarrer**. Chaque session est journalisée et visible par l'établissement ; elle ne contourne aucune permission scolaire.
- **Profil** (`/platform/profile`) : votre compte.

![Assistance](img/74-plateforme-assistance.png)
