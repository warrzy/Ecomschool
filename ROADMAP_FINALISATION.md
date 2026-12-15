# Roadmap de finalisation — ECOM-SCHOOL

Date : 15 décembre 2026 (Europe/Paris).
Les lots suivent les constats de l’audit, pas seulement l’ordre envisagé au départ. La charge est décrite par les fichiers et le risque, pas par un calendrier.

Le plan A (correctif et typegen) est fusionné dans `main` le 15 décembre 2026, commit `752962f`. La consolidation documentaire suit. Le plan B attend un GO.

## Plan A — Correction de sécurité et consolidation GitHub

Objectif : une `main` dont la CI passe le seuil `high`, avec le typegen nécessaire au typecheck, puis la documentation de passation, puis `develop` alignée.

Dépendances : aucune dépendance métier. Bloque la fusion des PR #5 et #6.

Fichiers : `package.json`, `package-lock.json`, `.github/workflows/ci.yml`. Aucun service métier.

Complexité : faible sur le diff, élevée sur la non-régression Prisma et ExcelJS.

Risques : override `effect@3.22.6` incompatible avec `@prisma/config@7.10.1` ; override `unzipper@0.12.5` incompatible avec ExcelJS 4.4.0 ; `npm audit fix --force` qui descendrait Prisma en 6.12.0 ou ExcelJS en 3.4.0.

Tests : `npm audit --omit=dev --audit-level=high` ; `prisma generate` ; `next typegen` ; `tsc --noEmit` ; `eslint` ; build ; import et export Excel ; `deploy/tests/run.sh` ; recettes H12, CG et RH sur une base PostgreSQL jetable uniquement.

Critères d’acceptation :

- Plus aucune vulnérabilité high ou critical dans l’audit production, ou une incompatibilité documentée avec mesure compensatoire et avis toujours visible.
- Le job `check` atteint le typecheck et le termine sans erreur.
- Prisma 7.10 et les écrans Excel restent en place.
- Aucun seuil d’audit abaissé, aucune étape d’audit retirée.

Livrable : branche de correctif, PR vers `main`. Nom fonctionnel demandé : `fix/npm-audit-high`. Le nom git de cet agent, au moment du GO, suivra le préfixe `cursor/` et le suffixe `-d898` sauf instruction contraire.

Ordre de fusion, après GO et CI verte :

1. Correctif sécurité **et** le changement de la PR #6 (`next typegen` avant `tsc`, Postgres disponible pour le build). La PR #6 seule reste rouge, parce que l’audit échoue avant le typecheck.
2. Mettre à jour la PR #5 (documentation) sur ce résultat, résoudre les conflits de docs s’il y en a, attendre la CI.
3. Fusionner le correctif, puis la PR #5. Pas de squash forcé imposé ici : respecter le mode de fusion déjà utilisé sur le dépôt (les PR #3 et #4 ont été des merges).
4. Fast-forward de `develop` sur `main`. Pas de force-push. Aucune branche historique n’est supprimée.
5. La PR #6 peut alors être fermée comme reprise, si son commit est contenu dans le correctif. Elle n’est pas fermée tant que le typegen n’est pas dans `main`.

Protection de branche souhaitée ensuite : PR obligatoire et job `check` bloquant. Cela se règle dans GitHub, pas dans le code.

## Plan B — SMTP transactionnel

Dépend du plan A seulement pour que la CI puisse protéger le changement. Peut être spécifié avant, développé après GO.

Décision préalable, sans écrire de DNS : option B (sous-domaine `notifications.ecomschool.fr` ou `em.ecomschool.fr`) ou option C (SMTP LWS) si les quotas suffisent. L’apex conserve son MX, son SPF unique et son DMARC. `mail.ecomschool.fr` n’est pas réutilisé comme identité Hostinger.

Fichiers concernés, à étendre et non à doubler : `src/lib/services/comm/providers.ts`, `queue.ts`, `deliver.ts`, `templates.ts`, un transport sous `src/lib/services/comm/email/`, une page `/platform/messaging`, variables lues depuis l’environnement serveur.

Fonctions : transport SMTP (Nodemailer, port 465), conservation du webhook HTTP, Mailpit en local, sandbox `EMAIL_SANDBOX_MODE` + allowlist, modèles texte et HTML des événements déjà émis, écran Super Admin sans secret, test de connexion, envoi de test, historique, retry, rejeu des `DEAD`.

Complexité : moyenne. Le socle de file existe.

Risques : envoi réel avant alignement DNS ; fuite du mot de passe dans le client ou les logs ; bloquer une inscription parce que le SMTP est down. Parade : la file absorbe l’échec, l’opération métier reste commitée, sandbox en préproduction, secrets uniquement dans `shared/.env`.

Tests : déduplication, retry, passage en `DEAD`, allowlist qui refuse une adresse inconnue, métier qui réussit quand le transport lève une erreur, envoi de préproduction avec SPF et DKIM à `pass` avant tout GO de production.

Critères d’acceptation : aucun mot de passe dans le navigateur ni dans Git ; aucun MX modifié ; un seul SPF par nom ; préproduction incapable d’écrire hors allowlist.

Livrable : PR dédiée après le GO du plan B. MailerLite n’en fait pas partie.

## Lot 1 — Audit actualisé

Fait par la présente PR documentaire. Aucune modification applicative.

## Lot 2 — CI métier

Après le plan A. Ajouter au job recette, sur Postgres de CI, les scripts `scripts/cg1` à `scripts/cg6` et `scripts/rh1`, plus un test d’isolation minimal (deux écoles, un parent ne lit pas l’autre). Playwright reste un lot suivant : le dépôt a la dépendance, pas de parcours versionné.

Fichiers : `.github/workflows/ci.yml`, éventuellement un script d’orchestration. Complexité moyenne. Risque : recettes non idempotentes ou trop longues. Critère : job vert sur base vide, zéro accès aux bases du VPS.

## Lot 3 — Recette par profil et pilote

Dépend du SHA préproduction, pas d’un développement. Comptes du script démo, mots de passe en environnement. Critère : chaque profil de `MATRICE_RECETTE_PAR_PROFIL.md` a une connexion, un menu conforme et un refus conforme. Livrable : compte-rendu hors Git des mots de passe, écarts corrigés dans une PR séparée.

Priorité commerciale : haute. C’est la porte du pilote primaire / collège / lycée.

## Lot 4 — Aligner la production

Dépend des lots 2 et 3, du relevé SSH, et d’un GO de déploiement. Migrations RH et CG à appliquer sur `ecomschool_prod` uniquement dans la procédure de déploiement déjà versionnée, avec release précédente conservée. Risque principal : déployer `main` sur une base en retard, ou l’inverse. Critère : les routes `/app/rh` et `/app/comptabilite/etats` répondent 200, les écoles existantes se connectent, le lien `current` précédent reste restaurable.

## Lot 5 — Finalisation scolaire et financière du pilote

Fonctions : clôture d’année réellement bloquante quand les notes ou les créances ouvertes l’exigent, règle `allowMultipleEnrollments` vérifiée, relances branchées sur le SMTP du plan B, séries seulement si un lycée pilote le demande. Complexité moyenne. Fichiers sous `src/lib/services` scolaire et finance, pas une réécriture.

Priorité commerciale : haute pour le pilote, sans attendre la liasse complète.

## Lot 6 — Comptabilité générale présentable

Dépend d’un référent comptable. Étendre le plan au-delà de 17 comptes selon ses instructions, valider `statementMaps.ts`, ajouter le tableau des flux s’il le retient, laisser les provisions et les budgets si le pilote n’en a pas besoin. Complexité élevée sur le fond métier, moyenne sur le code (le moteur d’états existe). Critère : le comptable signe le mapping. Tant qu’il ne l’a pas fait, les écrans gardent la mention déjà présente dans le code.

## Lot 7 — RH et paie présentables

Le moteur reste. Le travail est la validation des formules CNSS et IUTS, puis l’activation explicite de `isRegulatory`, les alertes de fin de contrat via la file, et la recette de confidentialité (le rôle RH ne voit pas les bulletins). Recrutement, évaluations et organigramme viennent après le pilote. Complexité élevée à cause du droit social, pas à cause du schéma.

## Lot 8 — MailerLite et canaux complémentaires

Après le SMTP transactionnel. Service séparé `src/lib/services/marketing/`. Prospects et campagnes seulement. Aucune synchronisation d’élèves, de parents ou d’enseignants. SMS et WhatsApp restent dry-run jusqu’à un GO propre. Complexité moyenne.

## Lot 9 — API mobile

`/api/v1`, OpenAPI, access token, refresh rotatif, appareils, pagination, idempotence, mêmes services. Tests d’isolation obligatoires. Complexité élevée. Ne pas déplacer l’application Next.js. Les paiements et les reçus exigent une réponse serveur.

## Lot 10 — Applications

Parents, puis Pro, puis Élèves. Expo, code partagé, SQLite chiffré, SecureStore, purge à la déconnexion. L’appel et les notes peuvent partir d’une file locale. L’encaissement non. Publication Play et App Store en dernier. Complexité élevée. Priorité commerciale : après le pilote web.

## Ordre retenu

1. Audit (fait).
2. Plan A.
3. Consolidation PR #6 dans le plan A, puis PR #5, puis `develop`.
4. Relevé infrastructure.
5. Plan B SMTP.
6. Recette par profil.
7. Pilote scolaire et financier, y compris les finitions du lot 5.
8. Déploiement de la préproduction vers la production, sur GO.
9. Comptabilité présentable (lot 6).
10. RH et paie réglementaires (lot 7).
11. MailerLite.
12. API, puis Parents, Pro, Élèves, stores.

L’université reste hors de cet ordre : elle n’a aucun socle de données. L’ouvrir avant le pilote retarderait une commercialisation déjà défendable sur le primaire, le collège et le lycée.
