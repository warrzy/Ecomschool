# Anomalies connues, dette technique et risques — ECOM-SCHOOL

> Relevé consolidé le 15/12/2026.

## 1. Blocages actifs (priorité immédiate)

### 1.1 CI et `npm audit` — levé pour le seuil high le 15/12/2026

Le blocage ci-dessous était vrai sur `main` `147a859`. Il est levé par la PR #8, fusionnée dans `752962f` : `cross-spawn@7.1.2`, `effect@3.22.6`, `unzipper@0.12.5`, Prisma 7.10 et ExcelJS 4.4 conservés, `next typegen` repris de la PR #6 (fermée). La CI de cette PR est verte sur le seuil `--audit-level=high`. Il reste 7 vulnérabilités modérées, dont Next.js 16.4.x. Elles ne sont pas masquées.

### 1.1 bis — Constat d'origine, conservé
- **Constat vérifié** : les jobs `Recette base isolee`, `Migrations sur base neuve` et `Devin Review` sont **verts** sur PR #5 et PR #6. En revanche, le job `check` (`Typecheck, lint, build`) échoue **dès l'étape `npm audit --audit-level=high --omit=dev`** (exit code 1) avant même d'atteindre `prisma generate` / `next typegen` / `typecheck` / `lint` / `build`.
- **Cause racine exacte** (reproduite localement sur `package-lock.json` de `main`) : **13 vulnérabilités** (7 moderate, **5 high, 1 critical**) en dépendances de production :
  - `critical` — `cross-spawn` (`GHSA-w3gc-668g-rf8f`, corrigeable via `npm audit fix` sans breaking change).
  - `high` — `effect <=3.22.0` via `@prisma/config` → `prisma` (`GHSA-7589-6fvf-x4pw`). `npm audit fix --force` rétrograderait `prisma` en `6.12.0` (**breaking change** incompatible avec Prisma 7).
  - `high` — `unzipper <=0.12.4` via `exceljs` (`GHSA-2756-j7rr-9464`). `npm audit fix --force` rétrograderait `exceljs` en `3.4.0` (**breaking change**).
- **Contrôles statiques vérifiés localement** : `prisma generate`, `next typegen`, `tsc --noEmit` (0 erreur), `eslint` (0 erreur, 33 warnings) et `bash deploy/tests/run.sh` (39/39 PASS) sont tous verts.
- **Action requise** : ne pas contourner `npm audit`. Traiter les CVE proprement dans une PR dédiée (mise à jour `cross-spawn`, montée `prisma`/override `effect >=3.22.1` si compatible Prisma 7, et remplacement/remédiation `exceljs`/`unzipper`), puis fusionner PR #6 et PR #5 une fois la CI 100 % verte.

### 1.2 Écart non résolu entre Production et Préproduction (SHA VPS)
- `https://ecomschool.fr` (`buildId: bgeRoVV_Cn1NjXF7Ts0X8`) et `https://preprod.ecomschool.fr` (`buildId: gNBnt3bWnxqyf3cx9nCC2`) exécutent deux builds différents.
- Aucun accès SSH au VPS n'était présent dans l'environnement Devin ; les SHA exacts (`readlink -f /var/www/ecomschool-*/current`) doivent être relevés en lecture seule (voir commandes dans `docs/handover/INFRASTRUCTURE.md`).

### 1.3 DNS `ecomschool.fr` incompatible avec Hostinger SMTP en l'état
- MX LWS (`10 mail.ecomschool.fr.`), SPF strict `-all` n'autorisant que LWS, DMARC `p=quarantine`.
- Toute activation d'Hostinger SMTP sur `@ecomschool.fr` sans alignement préalable (Option A : SPF/DKIM sur `ecomschool.fr` ; Option B : sous-domaine transactionnel dédié) entraînera une mise en quarantaine.

## 2. Dette technique identifiée

| Sujet | Gravité | Détail |
| --- | --- | --- |
| **Dépendances : high et critical corrigées, 7 modérées restantes** | Moyenne | PR #8 dans `main`. Next.js 16.4.x et la chaîne `glob`/`uuid` d'ExcelJS restent visibles dans `npm audit`. Ne pas utiliser `--force`. |
| **33 warnings ESLint** | Basse | Variables/imports inutilisés dans `scripts/`, `tools/docs/build.mjs`, `src/app/parent/page.tsx`, `src/lib/services/accounting/engagement.ts` (0 erreur). |
| **Livrables dérivés `docs/livrables-commerciaux/`** | Basse | Les 5 fichiers sources mis à jour dans `docs/manuels/src/` (report de PR #1) ne sont pas encore ré-empaquetés dans les PDF/DOCX/ZIP binaires (16 Mo) ; `tools/docs/build.mjs` génère des chemins `file:///` absolus. |
| **Couverture CI manquante** | Moyenne | Aucun job CI pour tests unitaires dédiés, tests d'isolation multi-tenant/RBAC API ou tests E2E Playwright (pourtant `@playwright/test` est installé). |
| **Node.js 20 sur actions GitHub** | Basse | Avertissement GitHub Actions : `actions/checkout@v4` et `actions/setup-node@v4` passent en dépréciation Node 20. |
| **Modèle `User.schoolId` legacy** | Moyenne | À ne jamais utiliser pour la résolution de tenant (toujours passer par `SchoolMembership`). |

## 3. Risques majeurs pour la suite (Phases 12–18)

1. **Rupture de production** si un déploiement est lancé avant d'avoir relevé le SHA exact de prod et vérifié les migrations Prisma intermédiaires.
2. **Duplication web/mobile** si `/api/v1/*` réimplémente de la logique métier au lieu de déléguer à `src/lib/services/`.
3. **Incohérence financière offline** si une application mobile tente d'émettre un reçu ou valider un paiement sans confirmation serveur.
4. **Exposition de secrets** si des identifiants SMTP, MailerLite ou paiement fuient dans GitHub, les logs ou les builds mobiles.
5. **Impact sur les apps voisines du VPS** (`wendyam-finance.com`, `tme-machinery.com`) si une commande PM2/Nginx est exécutée sans `--only` ou sur le port `3000`.
