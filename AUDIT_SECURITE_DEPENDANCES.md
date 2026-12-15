# Audit de sécurité des dépendances — ECOM-SCHOOL

Date : 15 décembre 2026 (Europe/Paris).
Arbre analysé : `main` `147a859`. Les sections 1 et 2 décrivent cet état, avant correctif.

## Mise à jour — 15 décembre 2026, 18:35 (Europe/Paris)

Le correctif du §3 est dans `main` via la PR #8, commit de fusion `752962f813be67dcd6853fb94504a47c439af785`.

| Paquet | Avant (`147a859`) | Après (`752962f`) |
| --- | --- | --- |
| cross-spawn | 7.0.6 | 7.1.2 |
| effect | 3.20.0 | 3.22.6, override sous `@prisma/config` |
| unzipper | 0.10.14 | 0.12.5, override sous `exceljs` |
| prisma / exceljs | 7.10.1 / 4.4.0 | inchangés |

`npm audit --omit=dev` après correctif : 0 critique, 0 haute, 7 modérées, 0 faible. Le seuil `high` passe. Les 7 modérées restent visibles (`next` 16.4.1, `glob`, `archiver`, `archiver-utils`, `zip-stream`, `uuid`, et la chaîne déclarée sur `exceljs`). Ce n’est pas une absence de vulnérabilités. `exceljs` et `unzipper` sont hors bundle Next (`serverExternalPackages`) à cause du `require` optionnel de `@aws-sdk/client-s3` dans unzipper 0.12.5. Le SDK n’est pas installé.

## 1. Résultat

`npm audit --omit=dev` se termine en échec.

| Gravité | Nombre |
| --- | --- |
| Critique | 1 |
| Haute | 5 |
| Modérée | 7 |
| Total | 13 |

Le seuil CI `--audit-level=high` échoue à cause de la critique et des hautes. Les 7 modérées ne font pas échouer ce seuil, mais elles restent dans le rapport.

Le job GitHub `Typecheck, lint, build` des PR #5 (`49585499359`) et #6, ainsi que celui de `main`, s’arrête à cette étape. Les jobs « Recette base isolée » et « Migrations sur base neuve » sont verts. L’audit empêche d’atteindre `prisma generate`, `next typegen`, `tsc` et `eslint` dans la CI.

Contrôles rejoués hors CI, sans base de données :

- `deploy/tests/run.sh` : 39 PASS / 0 FAIL.
- `prisma generate`, `tsc` et `eslint` n’ont pas été rejoués ici. La passation les annonce verts après `next typegen` (0 erreur TypeScript, 0 erreur ESLint, 33 avertissements). Cette reprise ne les reprend pas comme preuve fraîche.

## 2. Chaînes et conditions

### 2.1 `cross-spawn` 7.0.6 — critique

Avis :

- GHSA-ghv9-86vm-4v8m — injection de commande Windows (fichiers `.bat` / `.cmd`), versions `>=7.0.0 <7.1.0`.
- GHSA-m6qr-m48x-3xhh — injection d’arguments Windows, `>=7.0.4 <7.1.0`.
- GHSA-w3gc-668g-rf8f — injection de commande Windows hors nom de programme simple, `>=7.0.0 <7.1.1`.

Installé : `7.0.6`, via ESLint (dépendance de développement) et via `prisma` → `@prisma/dev` → `foreground-child`. `@prisma/client` (dépendance de production) déclare `prisma` en `peerOptional`, ce qui fait remonter la chaîne dans l’audit `--omit=dev`.

Correction publiée : `7.1.1` et `7.1.2`. `npm audit` indique un correctif sans rupture majeure (`fix: true`). `cross-spawn` 8.0.0 existe et n’est pas nécessaire.

Exploitation : les avis concernent Windows. Le VPS est Ubuntu et la CI GitHub est Linux. Le risque d’exploitation sur le runtime scolaire est faible. Le contrôle CI reste rouge, et un poste de développement Windows qui lancerait des commandes construites à partir d’entrées non fiables resterait exposé. Le correctif est compatible et doit être appliqué.

### 2.2 `effect` 3.20.0 — haute, via Prisma 7

Avis : GHSA-7589-6fvf-x4pw, ReDoS dans la regex compilée de `Schema.TemplateLiteral`, versions `<=3.22.0`.

Chaîne : `@prisma/client` → `prisma@7.10.1` → `@prisma/config@7.10.1` → `effect@3.20.0`.

`npm audit fix --force` propose `prisma@6.12.0`. C’est une descente de version majeure, incompatible avec le schéma et le client Prisma 7 déjà en production de code. Cette commande est exclue.

Versions `effect` 3.22.1 à 3.22.6 existent et sortent de la plage vulnérable. La dernière 7.x de Prisma au 15 décembre 2026 est `7.10.1` : aucune 7.x plus récente n’embarque déjà un `effect` corrigé. Prisma 8 est encore en release candidate (`8.0.0-rc.43`) et n’est pas un chemin de correction.

Correctif compatible à valider : override npm de `effect` vers `3.22.6`, puis `prisma generate`, typecheck et une recette sur base jetable. `effect` sert ici au chargeur de configuration Prisma, pas au traitement des requêtes métier Next.js. Un override dans la même branche 3.22 est le chemin le moins risqué. S’il casse `@prisma/config`, le documenter et garder Prisma 7.10.1 avec une mesure compensatoire (ne pas exposer d’entrée utilisateur aux templates Effect), sans abaisser le seuil CI et sans masquer l’avis.

### 2.3 `unzipper` 0.10.14 — haute, via ExcelJS 4.4.0

Avis : GHSA-2756-j7rr-9464, écriture de fichier arbitraire (Zip Slip) par contournement du contrôle de préfixe frère, versions `<=0.12.4`.

Chaîne : dépendance directe `exceljs@4.4.0` → `unzipper@^0.10.11` résolu en `0.10.14`.

`npm audit fix --force` propose `exceljs@3.4.0`. ExcelJS 4.4.0 est la dernière version publiée. Descendre en 3.4.0 casserait les imports et exports Excel. Cette commande est exclue.

Correctif publié : `unzipper@0.12.5`. Chemin propre : override `unzipper` vers `0.12.5`, puis rejouer un import et un export Excel représentatifs (élèves, notes, balance). Si l’API utilisée par ExcelJS 4.4.0 est incompatible, conserver ExcelJS et refuser les classeurs dont l’archive contient des chemins `../` avant de les passer au parseur, en le documentant comme mesure compensatoire temporaire.

Les avis modérés portés par la même chaîne (`glob`, `archiver`, `archiver-utils`, `zip-stream`, `rimraf`, `uuid`) ne bloquent pas `--audit-level=high`. Les traiter dans le même lot s’ils suivent l’override, sans changer de bibliothèque Excel.

### 2.4 `next` 16.4.x — modérée

La plage signalée est `16.0.0 - 16.4.4`. Le paquet déclare `next@^16.4.1`. La dernière version vue le 15 décembre 2026 est `16.5.1`.

Avis modérés : fuite de cache `use cache`, contournement SVG de l’optimisation d’images, exposition de cookie HttpOnly sur le runtime Edge, injection de réponse en auto-hébergement. Ils ne font pas échouer le seuil `high`. Une montée vers `16.5.x` dans la même branche majeure est le correctif naturel, à isoler du lot critique afin de pouvoir relire le journal Next.js. L’application n’utilise pas le runtime Edge pour l’authentification principale (NextAuth credentials, Node).

## 3. Plan de remédiation (à exécuter seulement après GO)

Branche prévue : `fix/npm-audit-high`, créée depuis `main`. Nom git de travail de cet agent : préfixe `cursor/` et suffixe `-d898`, sauf consigne contraire au moment du GO.

1. Ajouter des overrides, sans `--force` :
   - `cross-spawn` → `7.1.2`
   - `effect` → `3.22.6`
   - `unzipper` → `0.12.5`
2. `npm install` pour régénérer le lockfile, puis `npm audit --omit=dev --audit-level=high`.
3. `prisma generate`, `next typegen`, `tsc --noEmit`, `eslint`, build.
4. Export et import Excel sur un fichier de test local.
5. Recette comptable et RH sur une base PostgreSQL jetable uniquement.
6. Si `effect@3.22.6` casse Prisma, retirer cet override, documenter l’incompatibilité et la mesure compensatoire, et laisser l’avis visible. Ne pas descendre Prisma en version 6. Ne pas désactiver l’étape d’audit. Ne pas monter le seuil.

La montée de `next` vers `16.5.x` peut suivre dans le même lot si le journal de version est court, ou dans un commit séparé si elle touche le comportement de cache.

## 4. Ce qui est exclu

- `npm audit fix --force`
- Désactivation de `npm audit` ou passage du seuil à `critical` ou `moderate` pour « faire passer » la CI
- Suppression des recettes ou des tests de déploiement
- Remplacement d’ExcelJS sans preuve que les écrans d’import et d’export restent équivalents
