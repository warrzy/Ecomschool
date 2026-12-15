# Audit global actualisé — ECOM-SCHOOL

Date : 15 décembre 2026 (Europe/Paris).
Dépôt : `https://github.com/warrzy/Ecomschool`, branche `main`, commit `147a859453cd47683c34f9045095d70cd57289fa`.

Historique conservé : audit du 14 novembre 2026 sur `cursor/audit-global-ecom-school-d898` (commit `9eea714`, PR #2 fermée). Les conclusions de novembre ne sont reprises que lorsqu’elles ont été revérifiées.

Aucun code applicatif n’a été modifié. Aucune base active n’a été écrite. Aucune PR n’a été fusionnée. Aucun DNS n’a été changé.

## 1. Réponses obligatoires

**Dépôt de référence.** `warrzy/Ecomschool`. L’URL `digitouch-ecom-touch/Ecomschool` répond 404. `develop` est identique à `main`. Les SHA de `main`, `develop`, de la PR #5 et de la PR #6 annoncés par Devin sont exacts au 15 décembre 2026.

**Développements depuis l’audit de novembre.** Le produit qui était sur `phase-10-production-readiness` est dans `main`. S’y ajoutent la comptabilité générale (tiers, lettrage, états, immobilisations, rapprochement, clôture, engagement), les ressources humaines, un moteur de paie configurable, l’i18n P0, la CI, le rôle `BURSAR` réellement créé, le rôle `HR_MANAGER`, et des scripts de recette. Détail : `AUDIT_DIFFERENTIEL_DEVIN.md`.

**ERP scolaire 360°.** Non. La gestion scolaire et la finance de scolarité forment un produit exploitable en pilote. La comptabilité générale, la RH et la paie sont un socle réel, incomplet au regard d’une liasse SYSCOHADA et d’une paie légale burkinabè, et absent du build de production. L’université est absente. Le mobile est un dossier de conception dans la PR #5.

**Module RH.** Partiel. Dossiers, contrats, documents, congés, soldes, présences et sorties existent, avec écrans et permissions. Recrutement, évaluations, organigramme, promotions et mutations structurées sont absents. Le responsable RH seedé ne reçoit pas les droits de paie.

**Paie.** Opérationnelle comme moteur de formules, sur `main` et en préproduction (la route répond). Les barèmes réglementaires sont désactivés tant qu’ils ne sont pas validés. Aucun taux CNSS ni IUTS n’est livré. Les bulletins validés sont immuables ; la correction passe par une rectification. L’écriture comptable de paie existe (`postPayrollToAccounting`). Ce n’est pas une paie légale prête à l’emploi.

**Comptabilité générale.** Étendue et utilisable pour un pilotage interne : journaux, écritures, grand livre, balance, tiers, lettrage partiel, immobilisations linéaires et dégressives, rapprochement bancaire, bilan et compte de résultat par classes, à-nouveaux, bascule caisse / engagement. Le plan livré compte 17 comptes de démarrage. `statements.ts` indique que le mapping doit être validé par un référent comptable avant usage officiel. Pas de tableau des flux de trésorerie, pas de provisions, pas de budget. La conformité SYSCOHADA n’est pas déclarée.

**Gestion universitaire.** Absente. Pas de faculté, département, UE, crédits ECTS, semestre LMD, rattrapage, compensation, stage, mémoire ni diplôme. `SchoolType` reste `PRIMARY | MIDDLE | HIGH | MIXED | OTHER`.

**Profils.** Seedés : `PLATFORM_OWNER`, `PLATFORM_SALES`, `ADMIN_SCHOOL`, `TEACHER`, `PARENT`, `STUDENT`, `FINANCE_MANAGER`, `CASHIER`, `BURSAR`, `HR_MANAGER`. Le script de préproduction ajoute des comptes démo pour la comptabilité, la RH, la paie, le secrétariat, la caisse, l’enseignant, le parent et l’élève. Il n’y a pas de rôle directeur distinct, ni d’étudiant. Mots de passe hors Git. Présence réelle en préproduction non vérifiée par une connexion. Voir `MATRICE_RECETTE_PAR_PROFIL.md`.

**Déployé.** Production : scolarité, finance scolaire, caisse, comptabilité historique, documents administratifs. Production : les routes RH, paie, états, tiers, immobilisations et rapprochement répondent 404. Préproduction : ces routes répondent 200. SHA des deux releases inconnus. Voir `AUDIT_INFRASTRUCTURE_PRODUCTION.md`.

**Risques de sécurité qui restent.** CI rouge : 1 critique (`cross-spawn` 7.0.6) et 5 hautes (`effect` 3.20.0 via Prisma 7, `unzipper` 0.10.14 via ExcelJS), plus 7 modérées dont Next 16.4.x. Écart de version entre production et préproduction. Secrets SMTP et de paiement absents du dépôt, présence sur le VPS non lue. Paiements LIVE et envois réels doivent rester coupés. Voir `AUDIT_SECURITE_DEPENDANCES.md`.

**Correction propre de `npm audit`.** Overrides `cross-spawn@7.1.2`, `effect@3.22.6`, `unzipper@0.12.5`, puis régénération du lockfile et rejeu Prisma, Excel, typecheck. Pas de `--force`. Pas de descente Prisma 6 ni ExcelJS 3. Si `effect@3.22.6` casse `@prisma/config`, documenter et compenser, sans masquer l’avis.

**Fusion des PR #5 et #6.** La PR #6 n’ajoute que `next typegen` (et Postgres pour le build) dans la CI. Elle ne corrige pas l’audit, et la CI s’arrête avant le typecheck. Ordre : d’abord une branche de correctif qui contient les overrides et le typegen de la PR #6 ; ensuite mettre à jour la PR #5 sur ce résultat ; fusionner seulement après CI verte et GO ; fast-forward de `develop` sur `main`. Pas de force-push. Pas de suppression de branche.

**SMTP.** Réutiliser `Job`, `MessageDelivery`, préférences et consentements. Recommandation DNS : sous-domaine transactionnel (option B), SPF unique sur ce sous-domaine, MX de l’apex inchangé. L’option C (SMTP LWS) est à chiffrer avant d’écarter Hostinger. Détail : `AUDIT_SMTP_NOTIFICATIONS.md`.

**Préparation mobile.** Documentaire, dans la PR #5 uniquement. Aucune application, aucune route `/api/v1`. Voir `AUDIT_MOBILE_READY.md`.

**Commercialisation.** Pilote contrôlé pour le primaire, le collège et le lycée, sur la scolarité et la finance de scolarité. Pas un ERP 360°. Voir `RAPPORT_MATURITE_COMMERCIALE.md`.

**Dix actions suivantes.**

1. GO du plan A, puis branche de correctif dépendances + typegen.
2. CI verte sur cette branche (audit high, typecheck, lint, build, recettes sur base jetable, import/export Excel).
3. Mettre à jour la PR #5, puis fusionner dans l’ordre du plan A après GO.
4. Aligner `develop` sur `main` sans force-push.
5. Relever en SSH lecture seule les SHA `current`, PM2, crons, sauvegardes et restore-verify.
6. Recette des profils en préproduction, sans publier les mots de passe.
7. Décider l’option SMTP B ou C, sans modifier le DNS avant un GO séparé.
8. Faire valider le plan de 17 comptes et le mapping des états par un comptable avant toute communication « SYSCOHADA ».
9. Faire valider les barèmes CNSS / IUTS avant d’activer `isRegulatory`.
10. N’aligner la production sur `main` qu’avec un plan de rollback et après la recette. L’API mobile vient ensuite, pas avant le pilote.

## 2. Architecture constatée

Next.js 16.4 (App Router), React 19.3, TypeScript 5, Tailwind 4, Prisma 7.10 avec `@prisma/adapter-pg`, PostgreSQL, NextAuth 4 credentials, Zod 4, PDFKit, ExcelJS 4.4.0. 121 modèles, 88 enums, 65 migrations, 82 services, 99 pages.

Multi-tenant par `School`, `SchoolMembership` et filtres `schoolId`, plus RBAC. Le champ historique `User.schoolId` ne doit pas servir à résoudre le tenant.

CI : `.github/workflows/ci.yml`, Node 24, sur `main` et les PR vers `main`. Elle ne se déclenche pas sur `develop`. Job `check` rouge. Job recette : base neuve, bootstrap, puis seulement la recette comptable H12 (`scripts/h12/comptabilite-recette.ts`). Les recettes CG et RH ne sont pas dans ce job. Job migrations : `migrate deploy` sur base vide et `migrate diff --exit-code`, vert. Playwright est une dépendance de développement ; aucun job E2E ne l’exécute. Il n’y a pas de script `npm test`.

`deploy/tests/run.sh` rejoué le 15 décembre 2026 : 39 PASS / 0 FAIL. Ce sont des contrôles de scripts de déploiement, pas des tests métier.

## 3. Domaines

Le détail ligne à ligne est dans `MATRICE_FONCTIONNELLE.md`. La lecture RH, paie et comptabilité est dans `AUDIT_RH_COMPTABILITE_360.md`.

| Domaine | État au 15 décembre 2026 |
| --- | --- |
| Gestion scolaire | Opérationnelle sur le socle primaire, collège, lycée. Maternelle par compétences absente. |
| Finance scolaire et caisse | Opérationnelle, déployée en production. |
| Comptabilité générale | Développée sur `main`, répond en préproduction, absente du build de production, non certifiée SYSCOHADA. |
| RH | Partielle, même écart de déploiement. |
| Paie | Moteur réel, barèmes légaux inactifs, même écart de déploiement. |
| Université | Absente. |
| Administration SaaS | Opérationnelle (écoles, offres, cycle d’abonnement, audit, supervision). |
| Paiements | PayDunya et saisie manuelle Orange Money / Moov. SoftPay non implémenté. LIVE désactivé. |
| Notifications | Internes opérationnelles. E-mail = webhook HTTP. SMTP absent. |
| Mobile | Non développé. |

## 4. Plans

Les plans A et B sont détaillés dans `ROADMAP_FINALISATION.md`. Ils attendent un GO avant toute modification applicative.

## 5. Preuves techniques de cette reprise

- `git fetch` et comparaison des SHA annoncés.
- `gh` : état des PR #1 à #6, runs CI en échec sur le job `check`, log d’audit du run `49585499359`.
- Comptages : 121 modèles, 88 enums, 65 migrations, 82 services, 99 pages.
- `npm audit --omit=dev --json` : 1 critique, 5 hautes, 7 modérées.
- `npm view` : `cross-spawn@7.1.2`, `effect@3.22.6`, `unzipper@0.12.5`, Prisma 7 dernière stable `7.10.1`, ExcelJS dernière `4.4.0`, Next `16.5.1`.
- HTTP production / préproduction sur les routes RH et comptabilité avancée.
- DNS public MX, SPF, DMARC.
- `deploy/tests/run.sh` : 39/39.
- Lecture de `src/lib/services/hr/payroll.ts`, `accounting/statements.ts`, `accounting.ts` (`SYSCOHADA_STARTER`), `comm/providers.ts`, bootstraps de permissions, `scripts/preprod/demo-accounts.ts`.
- Passation lue sur `devin/1797348430-consolidation-mobile-architecture`, pas sur `main`.
