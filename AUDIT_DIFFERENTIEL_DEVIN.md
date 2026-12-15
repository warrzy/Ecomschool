# Audit différentiel — ECOM-SCHOOL

Date : 15 décembre 2026 (Europe/Paris).
Code de référence : `main` `147a859453cd47683c34f9045095d70cd57289fa`.
Audit historique : branche `cursor/audit-global-ecom-school-d898`, commit `9eea714`, PR #2 fermée. Cet historique reste sur sa branche. Il n’est pas réécrit.

Cet audit lit le code, le schéma, la CI, les routes publiques et la passation de la PR #5. Un manuel, un message de commit ou un statut « complète » dans la passation ne suffit pas à déclarer une fonctionnalité terminée.

## 1. Dépôt de référence

| Source | Constat |
| --- | --- |
| Remote `origin` de cet environnement | `https://github.com/warrzy/Ecomschool.git` |
| `https://github.com/digitouch-ecom-touch/Ecomschool` | HTTP 404. Aucun travail n’est mené sur cette URL. |
| Forks | Aucun fork listé pour `warrzy/Ecomschool`. |
| Branche par défaut | `main` |
| `develop` | Identique à `main` : `147a859`. |
| Propriétaire GitHub | `warrzy` |

Les SHA transmis par Devin correspondent à l’état distant relevé le 15 décembre 2026 :

| Branche | SHA annoncé | SHA distant |
| --- | --- | --- |
| `main` | `147a859…` | identique |
| `develop` | `147a859…` | identique |
| `fix/ci-typegen` (PR #6) | `cfcd5ff…` | identique |
| `devin/1797348430-consolidation-mobile-architecture` (PR #5) | `3fdd456…` | identique |

PR : #1 fermée non fusionnée ; #2 fermée non fusionnée (ancien audit) ; #3 et #4 fusionnées dans `main` ; #5 ouverte (documentation, manuels, passation) ; #6 ouverte (ordre `next typegen` dans la CI). Aucune branche historique listée dans la mission n’a été supprimée.

`main` contient désormais le produit. `phase-10-production-readiness` (`ec62b59`) est un ancêtre de `main`. Le constat de novembre (« `main` n’est que le socle d’octobre ») est périmé.

## 2. Ce qui a changé depuis l’audit de novembre

Mesure sur `main` `147a859` :

| Indicateur | Novembre (phase-10 `ec62b59`) | 15 décembre (`main`) |
| --- | --- | --- |
| Modèles Prisma | 102 | 121 |
| Enums | — | 88 |
| Migrations | 55 | 65 |
| Services `src/lib/services` | 70 | 82 |
| Pages `page.tsx` | — | 99 |
| CI | absente | présente, rouge sur le job `check` |
| Plan de démarrage SYSCOHADA | 10 comptes, 5 journaux | 17 comptes, 5 journaux, clés sémantiques de paie |
| Rôle `BURSAR` | nommé, non créé par le bootstrap | créé dans `scripts/h12/bootstrap-accounting-permissions.ts` |
| Rôle `HR_MANAGER` | absent | créé par `scripts/rh1/bootstrap-hr-permissions.ts` |
| Internationalisation P0 | absente | fusionnée (PR #3 et #4) |

Lots intégrés dans `main` après la phase 10, d’après l’historique et le code présent :

- Comptabilité générale CG-1 à CG-6 : tiers, lettrage partiel, états (bilan et résultat), immobilisations et amortissements, rapprochement bancaire, clôture, à-nouveaux, bascule caisse / engagement.
- Ressources humaines et paie RH-1 à RH-9 : employés distincts des enseignants, contrats, documents, congés, présences, moteur de paie à formules, avances, bulletins, écritures de paie, rectification.
- Recettes versionnées : `scripts/cg1` à `scripts/cg6`, `scripts/rh1`, `scripts/preprod/recette-metier-360.ts`. Elles n’ont pas été rejouées dans cet audit (aucune base active n’a été touchée).
- File PostgreSQL `Job`, `MessageDelivery`, préférences et consentements : déjà présentes en novembre, toujours le socle des notifications.
- Tests de déploiement `deploy/tests/run.sh` : 39 PASS / 0 FAIL, rejoués le 15 décembre 2026 sur l’arbre de `main`.

## 3. Écarts entre la passation et le code

La passation (PR #5, non fusionnée) est utile et globalement fidèle sur l’architecture, la CI et l’infrastructure. Plusieurs statuts « complète » dépassent ce que le code prouve.

| Affirmation de la passation | Preuve dans le code ou en ligne |
| --- | --- |
| Comptabilité SYSCOHADA complète sur `main` | Moteur réel : journaux, écritures, balance, grand livre, tiers, lettrage (`AccountingAllocation`), immobilisations, rapprochement, bilan et compte de résultat par classes. Le plan livré reste un plan de démarrage de 17 comptes. Le commentaire de `statements.ts` exige une validation par un référent comptable avant usage officiel. Pas de tableau des flux de trésorerie, pas de provisions, pas de budget. |
| Paie complète | Moteur déterministe (fixe, pourcentage, taux × quantité, barème). Les composants `isRegulatory` sont ignorés tant qu’une validation officielle n’est pas fournie. Aucun barème CNSS ni IUTS du Burkina Faso n’est livré ni activé. |
| RH complète | Dossiers, contrats, documents, congés, soldes, présences. Recrutement, évaluations, organigramme, promotions et mutations structurées : absents. |
| Gestion scolaire complète, y compris maternelle | Cycles primaire / collège / lycée couverts par le modèle scolaire existant. Pas de suivi par compétences de maternelle. Les séries restent un contournement de nommage. |
| Prod et préprod à vérifier | Vérifié en HTTP : la production répond 404 sur `/app/rh`, `/app/rh/paie`, `/app/comptabilite/etats`, `/app/comptabilite/tiers`, `/app/comptabilite/immobilisations`, `/app/comptabilite/rapprochement`. La préproduction répond 200 sur ces chemins. |
| `buildId` prod `bgeRoVV_Cn1NjXF7Ts0X8` et préprod `gNBnt3bWnxqyf3cx9nCC2` | Non réextraits du HTML dans cette reprise. Les feuilles CSS diffèrent (`3ib5d72tkceg3.css` en production, `2kt8m7zixa5j2.css` en préproduction), ce qui confirme deux builds. Les SHA déployés restent inconnus. |
| ~209 modèles et enums, ~75 services | Comptage de cette reprise : 121 modèles, 88 enums (209 au total), 82 fichiers de services. |
| CI bloquée par `npm audit` | Confirmé sur le run `49585499359` (PR #5) et le run de `main` : le job `check` échoue à l’étape d’audit ; recettes isolées et migrations neuves sont vertes. |

## 4. Fonctionnalités nouvelles, améliorées, absentes

Nouvelles dans `main` depuis novembre : RH (personnel non enseignant), paie configurable, comptabilité d’engagement, tiers et balance âgée, lettrage, immobilisations, rapprochement bancaire, états financiers par mapping, clôture et à-nouveaux, i18n P0, CI, rôle caissier `BURSAR`, rôle `HR_MANAGER`, comptes de recette par profil (script, mots de passe hors dépôt).

Améliorées : génération manuelle d’écritures toujours présente ; le plan de démarrage a été étendu pour la paie et les amortissements ; les clés comptables de paie sont sémantiques (`PAYROLL:EXPENSE`, etc.) et remappables.

Toujours absentes du code applicatif de `main` : université LMD, flux de trésorerie, provisions, budgets, recrutement, évaluations, organigramme, SMTP, MailerLite, API `/api/v1`, applications mobiles, mode hors connexion.

Présentes dans la PR #5 uniquement (non déployées, non fusionnées) : manuels, stratégies mobile / API / offline / notifications, guide SMTP, dossier `docs/handover/`.

## 5. Déploiement

La production sert encore les écrans de la comptabilité de caisse et les documents administratifs (`/app/comptabilite` et `/app/documents-administratifs` répondent 200). Elle ne sert pas les routes ajoutées par les lots CG et RH.

La préproduction sert ces routes. Le code de `main` est donc plus proche de la préproduction que de la production. Sans SSH, le SHA exact de chaque release reste inconnu. Aucun déploiement n’a été lancé.
