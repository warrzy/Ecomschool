# État fonctionnel du produit — ECOM-SCHOOL

> Inventaire actualisé le 15/12/2026 à partir du code sur `main` (`147a859`), des schémas Prisma (~209 modèles/enums), des ~75 services dans `src/lib/services/` et des scripts de recette CI.

## Légende des statuts

- **Complète** : implémentée dans `main`, couverte par la recette/code, exploitable en production.
- **Partielle** : socle fonctionnel présent, évolutions cibles identifiées pour les phases suivantes.
- **Désactivée par configuration** : implémentée mais volontairement coupée via variable d'environnement tant qu'un GO explicite n'est pas donné.
- **En attente fournisseur externe** : code prêt ou abstrait, bloqué sur contrat, clés, DNS ou validation externe.
- **Non développée** : planifiée dans les Phases 12–18, aucun code applicatif écrit.

---

## Inventaire par domaine fonctionnel

| Domaine | Statut sur `main` | Prod / Préprod | Détails vérifiés dans le code |
| --- | --- | --- | --- |
| **Administration SaaS (`/platform`)** | **Complète** | Prod & Préprod* | Établissements (`/platform/schools`), onboarding (`/platform/onboarding`), modules & offres, demandes publiques, administrateurs, audit, sessions d'assistance horodatées (≤ 72 h, bandeau école), supervision lecture seule, automatisations (jobs, sweep SaaS, purge `PURGER`). |
| **Gestion scolaire** | **Complète** | Prod & Préprod* | Années scolaires, périodes, niveaux, classes, matières, coefficients, emplois du temps, évaluations, saisie/publication des notes, moyennes, délibérations, bulletins PDF, cahier de textes, absences/retards et justifications. |
| **Inscriptions & Admissions** | **Complète** (inscriptions publiques SaaS soumises à validation) | Prod & Préprod* | Dossiers d'admission, inscriptions annuelles, réinscriptions en ligne côté parent (`/parent`), import en masse. Les inscriptions publiques d'établissements prospects passent par file de validation plateforme (ne pas ouvrir en auto-provisioning sans GO). |
| **Élèves** | **Complète** | Prod & Préprod* | Dossiers élèves, matricules, affectations de classe, historique académique, absences, bulletins, documents. |
| **Parents** | **Complète** | Prod & Préprod* | Fiches responsables (`Pédagogie → Parents`), rattachement multi-enfants, consentements SMS/WhatsApp (`GuardianCommConsent`), demandes administratives. |
| **Enseignants** | **Complète** | Prod & Préprod* | Gestion des enseignants, affectations classes/matières, portail dédié `/teacher` (cours, appels/absences, cahier de textes, évaluations/notes). |
| **Finance scolaire** | **Complète** | Prod & Préprod* | Grille tarifaire, génération des créances élèves, échéanciers, remises/bourses, encaissements, reçus PDF `REC-…`, relances d'impayés, exports. |
| **Caisse** | **Complète** | Prod & Préprod* | Sessions de caisse, encaissements espèces/chèque/virement/Mobile Money, clôtures de caisse, rôle dédié `BURSAR` / caissier (`docs/manuels/src/manuel-caissier.md`). |
| **Comptabilité SYSCOHADA** | **Complète** (sur `main`) | Préprod / à vérifier en Prod* | Plan comptable SYSCOHADA révisé, journaux, écritures équilibrées, tiers auxiliaires (`CG-1`), dépenses, trésorerie, grand livre, balance, états financiers, clôtures. Intégrée dans `main` après `phase-10-production-readiness`. |
| **Ressources humaines (RH)** | **Complète** (sur `main`) | Préprod / à vérifier en Prod* | Dossiers personnel, contrats, postes, congés/absences personnel (`src/lib/services/hr/`). Intégrée dans `main` après `phase-10-production-readiness`. |
| **Paie** | **Complète** (sur `main`) | Préprod / à vérifier en Prod* | Campagnes de paie, barèmes, calcul brut/net, validation/posting comptable, bulletins de paie (`docs/manuels/src/manuel-paie.md`). Intégrée dans `main` après `phase-10-production-readiness`. |
| **Abonnements SaaS** | **Complète** | Prod & Préprod* | Rattachement école ↔ offre, cycles mensuel/annuel, factures SaaS, file d'approbation des demandes de changement d'offre (Approuver/Refuser), cycle de vie (`Essai → Actif → Impayé → Grâce → Suspendu [lecture seule] → Expiré/Résilié [accès coupé]`). |
| **Mobile Money** | **Partielle — LIVE désactivé par configuration** | Sandbox dispo / LIVE coupé | Services `src/lib/services/payments/` (PayDunya, intentions, webhooks `/api/webhooks/mobile-money/[providerId]`, réconciliation, remboursements, simulateur sandbox). **`MOBILE_MONEY_LIVE_ENABLED` reste désactivé** en attente de contrats/clés et GO explicite. |
| **Documents** | **Complète** | Prod & Préprod* | Bibliothèque fichiers hors webroot avec contrôle de type, certificats/attestations générés avec code de vérification public (`/api/documents/verify/[code]`). |
| **Notifications & Messagerie** | **Partielle — En attente fournisseur externe (SMTP/SMS/WhatsApp)** | Interne actif / externes inactifs | **Interne complet** (`Notification`, `Job` PostgreSQL, `MessageDelivery`, `MessageTemplate`, `UserCommPreference`, `GuardianCommConsent`, `/app/preferences`, cron `/api/cron`). **Email** : webhook HTTP `EMAIL_PROVIDER_URL` uniquement — **SMTP Hostinger (Nodemailer) non implémenté** (Phase 12, bloqué sur alignement DNS SPF/DKIM). **SMS / WhatsApp** : connecteurs prêts mais désactivés (`WHATSAPP_DRY_RUN`, aucun envoi réel sans GO). **MailerLite & Push** : non développés (Phase 13). |
| **Portails utilisateurs** | **Complète (Web)** / **Non développée (Mobile)** | Web actif / Mobile Phase 15–17 | Web : `/app` (établissement), `/teacher` (enseignant), `/parent` (parent multi-enfants), `/student` (élève lecture seule), `/platform` (Super Admin). i18n P0 livré sur `main` (PR #3 & #4). |
| **Sécurité** | **Complète (Web)** / **API Mobile à bâtir (Phase 14)** | Prod & Préprod* | NextAuth bcrypt + throttle/verrouillage persistant + JWT 12 h, résolution tenant par `SchoolMembership`, RBAC + contrôle abonnement, `CRON_SECRET` en `timingSafeEqual`, `/api/cron` restreint localhost Nginx, secrets hors dépôt (`shared/.env` 600). |
| **Supervision** | **Complète** | Prod & Préprod* | Écran `/platform/monitoring` (santé BDD, latence, uptime, compteurs, audit 24 h, migrations), scripts `deploy/scripts/monitor.sh` (alertes Discord dédupliquées toutes les 15 min), `healthcheck.sh`, `backup.sh`, `restore-verify-run.sh` (tests stubs : 39/39 PASS). |
| **API Mobile `/api/v1/*` & Offline-first** | **Non développée** | — | Planifiée en Phase 14 (architecture documentée dans `docs/architecture/api-strategy.md` et `offline-sync.md`). |
| **Apps mobiles (Parents / Pro / Élèves)** | **Non développées** | — | Planifiées en Phases 15–18 (architecture documentée dans `docs/architecture/mobile-strategy.md`). |

> \* **Note Prod vs Préprod** : les relevés HTTP externes du 15/12/2026 confirment que `ecomschool.fr` (`buildId: bgeRoVV_Cn1NjXF7Ts0X8`) et `preprod.ecomschool.fr` (`buildId: gNBnt3bWnxqyf3cx9nCC2`) exécutent **deux builds distincts**. Sans accès SSH au VPS depuis l'environnement Devin, le SHA exact de chaque environnement reste à relever sur le serveur (voir `docs/handover/INFRASTRUCTURE.md`) pour confirmer si Comptabilité SYSCOHADA, RH/Paie et i18n P0 sont déjà déployés en production ou uniquement en préproduction.
