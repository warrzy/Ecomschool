# Maturité commerciale — ECOM-SCHOOL

Date : 15 décembre 2026 (Europe/Paris).
Code : `main` `147a859`. Déploiement constaté par HTTP le même jour.

## 1. Niveau atteint

Échelle demandée :

1. Démonstration.
2. Pilote contrôlé.
3. Commercialisation initiale.
4. ERP scolaire 360°.
5. Écosystème web et mobile.

**Niveau atteint : 2 — pilote contrôlé**, sur le périmètre scolaire et financier de caisse, et seulement si l’établissement accepte une exploitation accompagnée.

La production répond sur la scolarité, la finance scolaire, la caisse et la comptabilité de caisse historique. Elle ne répond pas sur le personnel, la paie, les états financiers, les tiers, les immobilisations ni le rapprochement. Ces modules sont dans `main` et répondent en préproduction. Les vendre comme disponibles en production serait inexact.

Le niveau 4 n’est pas atteint. Le niveau 5 n’est pas commencé dans le code.

## 2. Périmètre défendable aujourd’hui

Défendable en pilote, sur la production actuelle :

- Années, classes, matières, enseignants, élèves, parents.
- Inscriptions, réinscriptions, admissions avec validation.
- Emplois du temps, absences, retards, notes, moyennes, bulletins, délibérations.
- Frais, échéanciers, encaissements, paiements partiels, reçus, impayés, caisse.
- Portails web parent, élève, enseignant, administration d’établissement, super admin.
- Multi-établissement, abonnements, suspension, journaux d’audit.

À présenter comme préproduction, après recette des profils, avant toute promesse commerciale :

- Dossiers du personnel, contrats, congés, présences.
- Paie configurable, sans barème légal burkinabè activé.
- Comptabilité d’engagement, tiers, lettrage, immobilisations, rapprochement, bilan et compte de résultat par classes. Le plan livré compte 17 comptes de démarrage. Le mapping des états est à faire valider par un comptable. Ce n’est pas une liasse SYSCOHADA certifiée.

Hors périmètre commercial :

- Université, LMD, crédits, mémoires, diplômes.
- Maternelle par compétences.
- Recrutement, évaluations, organigramme.
- Tableau des flux, provisions, budgets.
- SMTP, SMS, WhatsApp et Mobile Money en mode réel (LIVE coupé, `MOBILE_MONEY_LIVE_ENABLED` doit rester différent de `true`).
- Applications mobiles et mode hors connexion.
- Conformité réglementaire de paie (CNSS, IUTS) : les formules réglementaires sont volontairement inactives.

## 3. Par type d’établissement

| Établissement | Pilote scolaire et financier | Réserve |
| --- | --- | --- |
| Maternelle | démonstration possible sur le modèle primaire | pas de compétences, pas de livret maternelle |
| Primaire | pilote défendable | séries et programmes nationaux à paramétrer |
| Collège | pilote défendable | même réserve |
| Lycée | pilote défendable | les séries ne sont pas un modèle dédié |
| Formation professionnelle | démonstration | pas de référentiel de titres ni de stages structurés |
| Institut supérieur | non | pas de semestre, crédits, UE |
| Université | non | aucun modèle faculté / département / LMD |
| Groupe scolaire | pilote sur plusieurs écoles du même tenant | la consolidation financière de groupe n’est pas un module |

## 4. Indispensable avant une première commercialisation au-delà du pilote

La commercialisation initiale n’attend pas les trois applications mobiles.

1. Relever les SHA de production et de préproduction, puis n’aligner la production qu’après recette et plan de rollback.
2. CI verte (dépendances hautes et critiques, typegen, typecheck).
3. Recette des profils en préproduction, droits et isolation inclus.
4. SMTP transactionnel en sandbox, puis envoi réel limité, pour les invitations, mots de passe et reçus. Un pilote peut démarrer avec remise en main propre des accès si l’e-mail n’est pas encore signé, à condition de le dire.
5. Dire explicitement dans l’offre que la paie légale et la liasse SYSCOHADA ne sont pas au catalogue de cette première version.
6. Laisser les paiements LIVE, les inscriptions publiques automatiques et les envois de masse désactivés tant qu’un GO séparé n’est pas donné.

## 5. Réponses directes

ECOM-SCHOOL peut être proposé aujourd’hui comme pilote accompagné de gestion scolaire et de finance de scolarité, pour le primaire, le collège et le lycée. Il ne peut pas être vendu comme un ERP 360°, ni comme une suite mobile, ni comme un logiciel de paie ou de comptabilité SYSCOHADA prêt pour un expert-comptable.
