# Comptes de recette — préproduction

Les mots de passe ne sont pas dans ce fichier. Ils viennent de l'environnement au moment du provisioning :

- `DEMO_SEED_PASSWORD` (au moins 12 caractères), ou
- `DEMO_<SUFFIXE>_PASSWORD` pour un compte précis (`DEMO_COMPTA_PASSWORD`, `DEMO_FINANCE_MANAGER_PASSWORD`, etc.).

Le script n'affiche pas ces valeurs. Un compte déjà créé n'est pas réécrit, sauf si `DEMO_RESET_PASSWORDS=1`.

Exécution, uniquement après autorisation, sur la base de préproduction :

```bash
ALLOW_DEMO_SEED=1 CONFIRM_DEMO_SEED=PREPROD ALLOW_RECETTE=1 \
  DEMO_SEED_PASSWORD='…' \
  npx tsx scripts/preprod/demo-accounts.ts
ALLOW_DEMO_SEED=1 CONFIRM_DEMO_SEED=PREPROD ALLOW_RECETTE=1 \
  DEMO_SEED_PASSWORD='…' \
  npx tsx scripts/preprod/demo-data.ts
```

Quatre refus indépendants : opt-in, confirmation `PREPROD`, nom de base (`ecomschool_prod` refusé), URL publique si elle n'est ni préproduction ni locale. `NODE_ENV=production` exige en plus `DEMO_ENV=preprod`.

## École A — ÉCOLE DÉMO VALIDATION (`demo-validation`)

| Identifiant | Rôle | Tableau de bord attendu |
| --- | --- | --- |
| demo-admin@demo.ecomschool.test | DEMO_ADMIN (permissions d'établissement, pas plateforme) | `/app` |
| demo-admin-ecole@demo.ecomschool.test | ADMIN_SCHOOL seedé, s'il existe en base | `/app` |
| demo-compta@demo.ecomschool.test | COMPTABLE_DEMO | `/app/comptabilite` |
| demo-bursar@demo.ecomschool.test | BURSAR seedé : accounting.read, manage, export. Ce n'est pas un rôle d'économe distinct. | `/app/comptabilite` |
| demo-finance@demo.ecomschool.test | FINANCE_MANAGER seedé | `/app` finances et caisse selon les permissions déjà attribuées à ce rôle |
| demo-caissier@demo.ecomschool.test | CAISSIER_DEMO | encaissement, reçus |
| demo-cashier@demo.ecomschool.test | CASHIER seedé, s'il existe | encaissement |
| demo-rh@demo.ecomschool.test | RH_DEMO (hr.read, hr.manage, pas la paie) | `/app/rh` |
| demo-rh-manager@demo.ecomschool.test | HR_MANAGER seedé, mêmes limites | `/app/rh` |
| demo-paie@demo.ecomschool.test | PAIE_DEMO | `/app/rh/paie` — campagnes simulées, pas des bulletins CNSS/IUTS |
| demo-secretaire@demo.ecomschool.test | SECRETAIRE_DEMO | élèves, inscriptions, sans finance |
| demo-enseignant@demo.ecomschool.test | TEACHER | `/teacher` |
| demo-parent@demo.ecomschool.test | PARENT | `/parent` |
| demo-eleve@demo.ecomschool.test | STUDENT | `/student` |

Les lignes « seedé » ne sont créées que si le rôle global existe déjà. Le script n'invente pas de rôle.

## École B — ÉCOLE TÉMOIN ISOLATION (`demo-isolation`)

| Identifiant | Rôle | Tableau de bord attendu |
| --- | --- | --- |
| demo-admin-b@demo.ecomschool.test | DEMO_ADMIN de l'école B seulement | `/app` de l'école B. Les élèves `D-E*` de l'école A ne doivent pas y apparaître. |

## Plateforme

| Identifiant | Rôle | Tableau de bord attendu |
| --- | --- | --- |
| recette-superadmin@demo.ecomschool.test | PLATFORM_OWNER | `/platform` |
| recette-commercial@demo.ecomschool.test | PLATFORM_SALES | offres, abonnements, factures. Pas l'administration complète. |

Le compte créé par `create-platform-admin.ts` (`PREPROD_PLATFORM_ADMIN_EMAIL`) reste distinct et n'est pas modifié ici.
