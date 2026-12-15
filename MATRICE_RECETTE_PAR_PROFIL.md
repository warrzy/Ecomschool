# Matrice de recette par profil — ECOM-SCHOOL

Date : 15 décembre 2026 (Europe/Paris).

Les comptes ci-dessous sont définis par `scripts/preprod/demo-accounts.ts`. Le script refuse de tourner sans `ALLOW_DEMO_SEED=1` et refuse une URL de base qui ressemble à la production. Les mots de passe viennent de `DEMO_*_PASSWORD` ou `DEMO_SEED_PASSWORD`. Ils ne figurent pas dans Git et ne figurent pas ici.

Cette reprise n’a pas ouvert de session. La présence réelle des comptes sur `preprod.ecomschool.fr` est donc **impossible à vérifier** tant qu’un opérateur n’a pas lancé le script sur la base de préproduction, ou confirmé qu’il l’a déjà fait. Aucun de ces comptes ne doit exister en production.

Les rôles globaux seedés dans les bootstraps sont : `PLATFORM_OWNER`, `PLATFORM_SALES`, `ADMIN_SCHOOL`, `TEACHER`, `PARENT`, `STUDENT`, `FINANCE_MANAGER`, `CASHIER`, `BURSAR`, `HR_MANAGER`. Il n’existe pas de rôle seedé `DIRECTOR`, `SECRETARY` ni `PAYROLL_MANAGER`. La direction se teste avec l’administrateur d’établissement. Le secrétariat, le comptable et le gestionnaire de paie se testent avec les rôles créés par le script de démo.

| Profil demandé | Compte prévu | Rôle / permissions | Connexion vérifiée | À contrôler | Restriction attendue |
| --- | --- | --- | --- | --- | --- |
| Super administrateur SaaS | compte plateforme hors script démo (seed opérateur) | `PLATFORM_OWNER` | non | `/platform` : écoles, offres, audit, supervision, automatisations | aucun accès aux données d’une école sans session d’assistance horodatée |
| Administrateur d’établissement | `demo-admin@demo.ecomschool.test` | toutes les permissions, portée école | non | menu complet, années, élèves, finance, RH, paie, comptabilité | aucun droit plateforme |
| Directeur | même compte admin, ou un rôle école dupliqué sans `payroll.manage` si la séparation est souhaitée | non distinct | non | tableaux de bord, délibérations, clôture d’année | la paie et les salaires si le rôle est séparé |
| Gestionnaire scolaire | `demo-secretaire@demo.ecomschool.test` | scolarité, admissions, réinscriptions, sans finance | non | élèves, inscriptions, absences, documents | `/app/comptabilite`, caisse, paie, RH |
| Enseignant | `demo-enseignant@demo.ecomschool.test` | `TEACHER` + fiche enseignant | non | `/teacher` : emploi du temps, appel, notes | finance, comptabilité, dossiers RH, autres classes non affectées |
| Responsable financier | à créer sur le rôle seedé `FINANCE_MANAGER` | permissions finance / comptabilité de lecture et de gestion selon le bootstrap | non | frais, impayés, états | paie, paramètres plateforme |
| Comptable | `demo-compta@demo.ecomschool.test` | `accounting.read/manage/export`, dépenses, trésorerie | non | journaux, balance, tiers, immobilisations, rapprochement | paie, paramètres RH |
| Caissier | `demo-caissier@demo.ecomschool.test` et rôle seedé `BURSAR` / `CASHIER` | encaissement, reçus, lecture élèves | non | session de caisse, reçu `REC-` | écritures manuelles, clôture d’exercice, paie |
| Responsable RH | `demo-rh@demo.ecomschool.test` | `hr.read`, `hr.manage` | non | dossiers, contrats, congés, présences | bulletins et montants de paie (`payroll.*` non accordé) |
| Gestionnaire de paie | `demo-paie@demo.ecomschool.test` | `payroll.read/manage`, `hr.read` | non | composants, campagne, validation, bulletin, écriture | paramètres plateforme, modification du plan hors clés de paie |
| Secrétaire | `demo-secretaire@demo.ecomschool.test` | voir gestionnaire scolaire | non | même parcours | même restriction |
| Parent | `demo-parent@demo.ecomschool.test` | `PARENT`, `portal.parent`, fiche responsable | non | `/parent` : enfants, notes publiées, absences, échéances | notes non publiées, autres élèves, administration |
| Élève | `demo-eleve@demo.ecomschool.test` | `STUDENT`, `portal.student`, fiche élève | non | `/student` en lecture | saisie de notes, paiements, dossiers d’autres élèves |
| Étudiant | aucun | aucun rôle universitaire | — | — | le profil n’existe pas |

## Parcours commun, une fois les comptes confirmés en préproduction

Pour chaque compte : connexion, tableau de bord, menus visibles, une action autorisée, une action interdite (HTTP ou message d’erreur, pas une donnée d’une autre école), largeur mobile du navigateur. Les écritures de recette restent sur la base de préproduction ou sur une base jetable. Aucune recette destructive sur `ecomschool_prod`.

Isolation minimale : un parent de l’école démo ne voit pas un élève d’une autre école ; un enseignant ne modifie pas une évaluation dont il n’a pas l’affectation ; un caissier n’ouvre pas le grand livre.

Ergonomie mobile : les portails parent, élève et enseignant sont des pages web responsive. Ce n’est pas l’application native. Le constat d’ergonomie se limite au navigateur.
