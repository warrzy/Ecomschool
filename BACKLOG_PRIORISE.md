# Backlog priorisé — ECOM-SCHOOL

Date : 15 décembre 2026 (Europe/Paris).
Source : audit de `main` `147a859`, écart production / préproduction, CI du 15 décembre 2026.
Historique : `BACKLOG_PRIORISE.md` du 14 novembre 2026 sur `cursor/audit-global-ecom-school-d898`. Les tickets de cet historique qui sont réalisés dans `main` sont marqués faits. Les autres restent ouverts seulement s’ils ont été revus.

## Fait depuis novembre, dans `main`

- CI créée (job encore rouge).
- i18n P0 fusionnée (PR #3, #4).
- Rôle `BURSAR` créé par le bootstrap.
- Rôle `HR_MANAGER` et permissions `hr.*`, `payroll.*`.
- Lots CG-1 à CG-6 et RH-1 à RH-9 dans le code et en préproduction.
- Plan de démarrage porté de 10 à 17 comptes, clés de paie sémantiques.
- Scripts de recette CG, RH et démo par profil.
- Dossier de passation et stratégies mobile / SMTP dans la PR #5, non fusionnée.

## P0 — bloquant CI et vérité de production

| Id | Sujet | Preuve | Suite |
| --- | --- | --- | --- |
| AUD-101 | `cross-spawn` 7.0.6 critique | `npm audit`, GHSA Windows | override `7.1.2` |
| AUD-102 | `effect` 3.20.0 haute via Prisma 7.10.1 | GHSA-7589-6fvf-x4pw | override `3.22.6`, sinon mesure compensatoire documentée |
| AUD-103 | `unzipper` 0.10.14 haute via ExcelJS 4.4.0 | GHSA-2756-j7rr-9464 | override `0.12.5`, rejouer Excel |
| AUD-104 | CI stoppée avant typecheck | runs PR #5, #6 et `main` | embarquer le typegen de la PR #6 dans le correctif |
| AUD-105 | SHA prod et préprod inconnus | routes 404 contre 200 | commandes SSH en lecture seule |
| AUD-106 | Recettes CG et RH hors CI | `ci.yml` ne lance que H12 | les ajouter sur base de service |

## P1 — pilote commercial

| Id | Sujet |
| --- | --- |
| AUD-110 | Recette des profils démo en préproduction, sans mot de passe dans Git |
| AUD-111 | SMTP option B ou C, sandbox, réutilisation de `Job` et `MessageDelivery` |
| AUD-112 | Déploiement de `main` en production uniquement après SHA, migrations et GO |
| AUD-113 | Validation comptable du mapping des états et du plan de 17 comptes |
| AUD-114 | Ne pas activer `isRegulatory` avant des taux CNSS / IUTS écrits et signés |
| AUD-115 | Next.js 16.5.x pour les avis modérés, dans un commit lisible |
| AUD-116 | Test d’isolation inter-écoles dans la CI |
| AUD-117 | Clôture d’année : bloquer si des obligations ouvertes restent |
| AUD-118 | Vérifier `allowMultipleEnrollments` et l’écran des préférences (`preferences.read`) |

## P2 — après le pilote

| Id | Sujet |
| --- | --- |
| AUD-120 | Tableau des flux de trésorerie |
| AUD-121 | Lettrage plus complet que `AccountingAllocation` |
| AUD-122 | Alerte d’expiration de contrat via la file |
| AUD-123 | PDF de bulletin de paie confirmé en recette |
| AUD-124 | Playwright sur connexion, note, encaissement, refus de permission |
| AUD-125 | API `/api/v1`, jetons, OpenAPI |
| AUD-126 | MailerLite prospects uniquement |
| AUD-127 | Séries de lycée si un établissement pilote le demande |

## P3 — hors pilote

| Id | Sujet |
| --- | --- |
| AUD-130 | Provisions, budgets |
| AUD-131 | Recrutement, évaluations, organigramme |
| AUD-132 | Maternelle par compétences |
| AUD-133 | Université LMD |
| AUD-134 | Applications Parents, Pro, Élèves, stores |
| AUD-135 | SoftPay, LIVE Mobile Money, SMS et WhatsApp réels |
| AUD-136 | Virement bancaire des salaires |

## Tickets de novembre

Les correctifs alors ouverts sur la génération manuelle, SoftPay absent, et `BURSAR` non créé : `BURSAR` est fait ; la génération d’écritures est toujours manuelle ; SoftPay est toujours absent. Les numéros AUD-040 à AUD-043 restent dans le rapport historique et ne sont pas renumérotés. La suite utile est AUD-101 et suivants.

## Hors backlog de développement

- Ne pas modifier le DNS, les MX, ni ajouter un second SPF sans GO.
- Ne pas afficher les secrets de CI ni les mots de passe démo.
- Ne pas toucher `wendyam-finance.com` ni `tme-machinery.com`.
- Ne pas supprimer les branches `phase-10-production-readiness`, `cursor/audit-global-ecom-school-d898`, ni les branches Devin.
