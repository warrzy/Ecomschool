# Audit RH, paie et comptabilité générale — ECOM-SCHOOL

Date : 15 décembre 2026 (Europe/Paris).
Code : `main` `147a859453cd47683c34f9045095d70cd57289fa`.

Historique : `AUDIT_RH_COMPTABILITE_360.md` du 14 novembre 2026 sur `cursor/audit-global-ecom-school-d898` (`9eea714`). À cette date, la RH et la paie étaient absentes et la comptabilité était un journal de caisse (10 comptes, 5 journaux, génération manuelle). Cet état est périmé pour `main`. Il reste vrai pour le build de production, dont les routes nouvelles répondent 404.

L’indice de novembre (comptabilité générale 2,65/12, RH 1,4/34) n’est pas recalculé en pourcentage. Le barème n’est pas réappliqué à une liste différente, ce qui fabriquerait un taux. Les statuts ci-dessous sont ceux de la matrice.

## 1. Comptabilité générale

Fichiers principaux : `src/lib/services/accounting.ts`, `accounting/statements.ts`, `statementMaps.ts`, `thirdparty.ts`, `assets.ts`, `closing.ts`, `engagement.ts`, `reconciliation.ts`. Modèles ajoutés : `AccountingThirdParty`, `AccountingAllocation`, `AccountingAsset`, `AssetSchedule`, `BankStatement`, `BankStatementLine`, `ExerciseMode` (`CASH` | `ACCRUAL`).

| Fonction | Preuve | Statut |
| --- | --- | --- |
| Plan comptable | `SYSCOHADA_STARTER` : 17 comptes (201, 281, 12, 411, 421, 422, 431, 401, 521, 571, 585, 605, 681, 62, 66, 701, 706), modifiable par école | Partiellement développée |
| Journaux | CA, BQ, MM, VE, OD | Partiellement développée |
| Écritures manuelles | service historique, écran comptabilité | Développée, recettes CG versionnées, non rejouées ici |
| Écritures automatiques | `generateEntries` reste une action déclenchée. La paie a son propre posting. L’encaissement n’écrit pas tout seul en engagement | Partiellement développée |
| Comptes généraux | oui, par école | Développée |
| Comptes auxiliaires / clients / fournisseurs | `AccountingThirdParty`, balance âgée élèves | Développée |
| Grand livre et balance | services historiques | Développée |
| Lettrage | `AccountingAllocation` | Partiellement développée |
| Rapprochement bancaire | `BankStatement`, `BankStatementLine`, route préproduction 200, production 404 | Développée, non déployée en production |
| Exercices, clôture, à-nouveaux | `closing.ts` : `carryForward`, bascule `migrateToAccrual` | Développée |
| Immobilisations et amortissements | linéaire et dégressif, cession, comptes 201 / 281 / 681 | Développée, non déployée en production |
| Provisions | aucun modèle ni service | Absente |
| Bilan et compte de résultat | `incomeStatement`, `balanceSheet`, mapping par classes, repli OHADA si le référentiel école est OHADA | Développée, à valider par un comptable, non déployée en production |
| Tableau des flux de trésorerie | aucune fonction | Absente |
| Budgets | aucun modèle | Absente |
| Exports | CSV des états, ExcelJS par ailleurs | Partiellement développée |
| Intégration paie | clés `PAYROLL:EXPENSE/PAYABLE/SOCIAL/ADVANCES` vers 66 / 422 / 431 / 421 | Développée |
| Intégration scolarité | maps `METHOD:*`, `FALLBACK:RECEIVABLE` vers 411 | Partiellement développée |

`statements.ts` lignes 18-24 : le mapping par défaut doit être validé par le référent comptable avant usage officiel. Cette phrase interdit de présenter les états comme une liasse SYSCOHADA conforme.

La comptabilité de caisse historique (journaux CA / BQ / MM, encaissements, reçus) reste le noyau déployé en production. La comptabilité d’engagement est un second mode, présent dans le code de `main`.

## 2. Ressources humaines

Fichiers : `src/lib/services/hr/employees.ts`, `leaves.ts`, `dashboard.ts`. Permissions : `hr.read`, `hr.manage`. Rôle `HR_MANAGER` créé par `scripts/rh1/bootstrap-hr-permissions.ts`, sans droit de paie. L’employé (`Employee`) est distinct de `Teacher` et de `User` (liens optionnels `teacherId`, `userId`, matricule, identifiant national).

| Fonction | Statut |
| --- | --- |
| Dossier du personnel, enseignant rattaché ou non | Développée (écran `/app/rh`, préproduction 200, production 404) |
| Documents administratifs du dossier | Développée (`addDocument`) |
| Contrats, avenants (`amendsContractId`), salaire de base, activation, sortie | Développée |
| Renouvellement explicite, promotion, mutation | Absente comme parcours ; un avenant peut porter une modification de contrat |
| Affectation pédagogique | Déjà portée par le module enseignant, séparée du dossier RH |
| Organigramme | Absent |
| Présences du personnel | Développée (`markAttendance`, `attendanceReport`) |
| Pointage horaire | Absent (statut journalier, pas une pointeuse) |
| Congés, soldes, règles, provision annuelle | Développée |
| Recrutement | Absent |
| Évaluations | Absentes |
| Statistiques | Tableau de bord `hrDashboard` |
| Alerte d’expiration de contrat | À confirmer à l’usage ; pas de job dédié identifié comme notification SMTP |

Les recettes `scripts/rh1/recette-rh1.ts` à `recette-rh78.ts` sont dans le dépôt. Elles n’ont pas été exécutées ici.

## 3. Paie

Fichier : `src/lib/services/hr/payroll.ts`, `payrollPosting.ts`. Permissions : `payroll.read`, `payroll.manage`, accordées à `ADMIN_SCHOOL` et au compte démo paie, pas à `HR_MANAGER`.

Le moteur évalue des formules `fixed`, `percent`, `rate_x_qty` et `table`. Le commentaire d’en-tête du service est explicite : aucun paramètre réglementaire CNSS ou fiscal du Burkina Faso n’est fourni ni activé. Un composant `isRegulatory` est ignoré tant qu’une validation officielle n’existe pas.

Campagne : création, calcul, validation, annulation, rectification (`rectifyRun`) parce que le bulletin validé ne se réécrit pas. Avances plafonnées (`PayrollConfig.advanceCapBp`, défaut 3 000 points de base, soit 30 %). Les vacations s’appuient sur les séances faites (lot RH-7). Écriture : charge 66, net dû 422, social 431, avances 421, via les clés sémantiques. Lien possible vers une dépense.

| Fonction | Statut |
| --- | --- |
| Salaire de base, primes, indemnités, retenues, avances | Développée, par formules configurées |
| Vacations | Développée, liée aux séances |
| Heures supplémentaires | Possibles seulement si une formule est configurée ; pas de règle légale livrée |
| Cotisations sociales et fiscales | Absentes en tant que barèmes ; le poste 431 existe pour recevoir un montant calculé par une formule non réglementaire |
| Brut / net | Calculé par le moteur de formules |
| Préparation, validation, clôture de campagne | Développée |
| Bulletin | Données figées après validation ; PDF à confirmer sur l’écran de préproduction |
| Historique, états | Développée |
| Paiement des salaires (virement effectif) | L’écriture et le lien de dépense existent ; aucun connecteur bancaire de paiement de salaires |
| Confidentialité | Permissions séparées de la RH |
| Annulation | Développée avant validation ; après validation, rectification |
| Conformité Burkina Faso | Non établie, et volontairement non simulée |

## 4. Conséquence de déploiement

Tant que la production répond 404 sur `/app/rh` et `/app/comptabilite/etats`, ces modules ne sont pas en service pour les établissements réels. Les activer exige le SHA de la release, la liste des migrations non encore appliquées sur `ecomschool_prod`, une répétition sur `ecomschool_preprod`, et un GO de déploiement. Cette reprise ne fait aucune de ces actions.

## 5. Université

Aucun modèle faculté, département, filière, parcours, UE, crédit, semestre pédagogique, session de rattrapage, compensation, stage, mémoire, soutenance ou diplôme. Les vacataires ne sont pas un statut universitaire ; une vacation de paie peut exister pour un employé. La gestion universitaire est absente, y compris en préproduction.
