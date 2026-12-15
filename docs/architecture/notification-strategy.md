# Stratégie Messagerie et Notifications Multicanales — ECOM-SCHOOL

> Document d'architecture non destructif (Phase 11 — Consolidation). Aucune activation SMTP, SMS, WhatsApp ou MailerLite ne sera déclenchée sans validation explicite (GO).

## 1. Audit de l'existant (`main`)

ECOM-SCHOOL dispose déjà d'une fondation solide à réutiliser sans duplication :

| Composant existant | Fichier / Modèle | État actuel |
| --- | --- | --- |
| **Notifications internes** | `src/lib/services/notifications.ts`, modèle `Notification` | Opérationnel, filtré par `schoolScope` (M5), émetteurs métier existants : résultats publiés, absence non justifiée, retard, rappels finances, annonces, alertes SaaS |
| **File de jobs persistante** | `src/lib/services/comm/queue.ts`, modèle `Job` | PostgreSQL natif (pas de Redis), verrou optimiste, `dedupKey` unique, backoff exponentiel (`2^n` min, max 60 min), reprise des `RUNNING` bloqués (> 10 min) |
| **Livraisons & historique** | `src/lib/services/comm/deliver.ts`, modèle `MessageDelivery` | Statuts `QUEUED` / `SENT` / `FAILED` / `BLOCKED`, déduplication `P2002`, résolution d'adresse user/guardian, contrôle de consentement à l'envoi |
| **Préférences & consentements** | `src/lib/services/comm/preferences.ts`, `UserCommPreference`, `GuardianCommConsent`, `CommConsentEvent` | `TRANSACTIONAL` non désinscriptible ; opt-out par canal/sujet pour users (`/app/preferences`) ; opt-in explicite SMS/WhatsApp pour parents (`Pédagogie → Parents`) |
| **Templates** | `src/lib/services/comm/templates.ts`, modèle `MessageTemplate` | Rendu `{{variable}}` texte brut uniquement (`subject` + `body`), pas encore de HTML responsive ni de surcharge par établissement |
| **Fournisseurs actuels** | `src/lib/services/comm/providers.ts` | `EMAIL` = webhook HTTP générique (`EMAIL_PROVIDER_URL`), **pas de SMTP natif** ; `SMS` = HTTP générique ; `WHATSAPP` = API Meta v21.0 (+ `WHATSAPP_DRY_RUN=1`) |
| **Automatisations & Cron** | `src/lib/services/comm/automations.ts`, `src/app/api/cron/route.ts`, `TaskRun` | Handlers `delivery.send`, `delivery.password_reset`, `attendance.absence_notify`, `sales.signup_notify`, `automation.platform`, `automation.school` |
| **UI Super Admin** | `/platform/automations`, `/platform/monitoring` | Déjà présents : stats file `Job`, état des canaux, livraisons par canal, exécution manuelle et purge de rétention |

## 2. Séparation stricte des canaux externes

| Usage | Canal / Outil | Règle d'isolation |
| --- | --- | --- |
| **E-mails transactionnels** | **Hostinger SMTP** (principal, via abstraction provider) | Comptes, sécurité, reçus, bulletins, absences, abonnements SaaS |
| **Marketing / Newsletters** | **MailerLite API** (indépendant) | Prospects, newsletters, annonces commerciales SaaS. **Jamais utilisé en SMTP transactionnel. Aucune synchro auto des élèves, parents ou enseignants.** |
| **Supervision technique** | **Discord** (existant) | Alertes infrastructure, sauvegardes, santé cron |

## 3. Architecture cible du service central de messagerie

### 3.1 Abstraction fournisseur e-mail (`src/lib/services/comm/email/`)

Remplacer le couplage direct à `EMAIL_PROVIDER_URL` dans `providers.ts` par une interface `EmailTransport` commune sélectionnée par `EMAIL_PROVIDER` :

- `hostinger-smtp` (opérationnel en Phase 12 via **Nodemailer**, TLS port 465 `SMTP_SECURE=true`)
- `smtp` (SMTP personnalisé générique via Nodemailer)
- `mailpit` (SMTP local non chiffré `localhost:1025` pour dev/préprod sandbox)
- `brevo`, `mailersend`, `ses` (adaptateurs préparés dans l'interface, implémentés à la demande sans toucher aux services métier)
- `http-webhook` (rétrocompatibilité avec `EMAIL_PROVIDER_URL` existant)

Chaque transport implémente :
- `configured(): boolean`
- `verifyConnection(): Promise<{ ok: boolean; latencyMs?: number; error?: string }>`
- `send(input: EmailSendInput): Promise<SendResult>` avec support `html`, `text`, `replyTo`, `attachments` (ex. reçu PDF / bulletin PDF), `headers` (`X-Idempotency-Key`, `List-Unsubscribe` pour sujets facultatifs).

### 3.2 Fiabilité, quotas et non-blocage métier

- **File PostgreSQL existante (`Job` + `MessageDelivery`)** : conservée telle quelle (pas de Redis).
- **Non-blocage** : toute émission d'e-mail enfile un `Job` (`delivery.send`) dans un bloc isolé — un échec SMTP ne fait jamais échouer une opération métier (paiement, inscription, reset password).
- **Déduplication & idempotence** : `dedupKey` unique sur `MessageDelivery` et `Job`.
- **Limitation de débit & quotas** : compteur de débit par fenêtre (ex. max messages/minute côté worker `runDueJobs`) + quota mensuel par établissement configurable dans `PlatformConfig` / `SubscriptionPlan`.
- **Mode Sandbox (dev & préprod)** : `EMAIL_SANDBOX_MODE=true` + `EMAIL_SANDBOX_ALLOWLIST=dev@...,test@...` empêche tout envoi réel hors destinataires autorisés (redirection vers Mailpit ou marquage `SANDBOX_BLOCKED`).

### 3.3 Administration centrale Super Admin (`/platform/messaging`)

Enrichir l'espace `/platform` (en lien avec `/platform/automations` et `/platform/monitoring`) avec une rubrique **Messagerie** (`platform.monitoring.manage`) :
- Lecture seule de la configuration active (fournisseur, hôte, port, TLS, expéditeur, Reply-To, statut sandbox) — **aucun mot de passe ni clé API jamais renvoyé au navigateur**.
- Boutons **Tester la connexion SMTP** (`verifyConnection()`) et **Envoyer un e-mail de test** (destinataire explicite, journalisé dans `AuditLog`).
- Suivi des livraisons (`QUEUED`, `SENT`, `FAILED`, `BLOCKED`), filtres par établissement/canal/statut, relance unitaire contrôlée d'une livraison `FAILED`.
- Gestion des modèles (`MessageTemplate`), quotas par établissement et statistiques d'envoi.
- Si l'édition des secrets depuis l'UI est activée plus tard : chiffrement applicatif AES-256-GCM avec clé dédiée (`SECRETS_ENCRYPTION_KEY`) hors base, ou maintien de la convention actuelle par référence de variable d'environnement (`src/lib/services/payments/providers/secrets.ts`, recommandée par défaut).

## 4. Événements transactionnels à brancher progressivement (Phase 12)

Uniquement sur des événements métier réellement implémentés dans `main` :
- **Authentification** : invitation (`AccountInvite`), activation compte, réinitialisation mot de passe (`delivery.password_reset` déjà câblé), confirmation changement mot de passe, alerte verrouillage (`ratelimit.ts`).
- **Administration SaaS** : création établissement (`/platform/onboarding`), activation/renouvellement/expiration/suspension d'abonnement (`platform/subscriptions.ts` + `automations.ts`), facture SaaS et confirmation de paiement (`platform/billing.ts`).
- **Gestion scolaire** : inscription/réinscription validée, absence non justifiée (`attendance.absence_notify`), retard, publication résultats/bulletins (`notifyResultsPublished`), annonces importantes.
- **Finances** : confirmation de paiement validé + reçu PDF (`finance/payments.ts`), rappel d'échéance (`automations.ts`).
- **Personnel** : création compte, affectation.

## 5. Modèles d'e-mails

- Étendre `MessageTemplate` (ajout optionnel `htmlBody`, `locale` défaut `"fr"`, `schoolId` nullable pour personnalisation contrôlée par établissement avec repli sur le modèle plateforme).
- Gabarit de base responsive (HTML + version texte générée/maintenue) : logo ECOM-SCHOOL, en-tête établissement, contenu personnalisé, variables validées par liste blanche, liens HTTPS sécurisés, pied de page légal, compatible mobile.
- Isolation stricte : un établissement ne lit/modifie jamais les modèles d'un autre établissement.

## 6. Intégration MailerLite API (Phase 13)

- Module isolé `src/lib/services/marketing/mailerlite.ts` (API REST v2 `https://connect.mailerlite.com/api`, `MAILERLITE_API_KEY` côté serveur uniquement).
- Périmètre strict : prospects (demandes d'inscription publiques ayant donné un opt-in marketing explicite), responsables d'établissements abonnés aux newsletters produit, segmentation par groupe/statut commercial, synchronisation des désinscriptions (webhook MailerLite → `CommConsentEvent`).
- **Interdictions strictes** : jamais de données d'élèves, parents ou enseignants envoyées vers MailerLite.

## 7. Extension multicanale & Push mobiles (Phase 13–15)

- Ajouter les canaux `PUSH_ANDROID` et `PUSH_IOS` à l'enum `MessageChannel` (ou un canal `PUSH` routé via Expo Push / FCM / APNs selon `MobileDevice.platform`).
- Respect systématique de `canContactUser` et distinction `TRANSACTIONAL` vs sujets facultatifs (`ACADEMIC`, `FINANCE`, `ANNOUNCEMENT`, `OPTIONAL`).
- **Confidentialité écran verrouillé** : les payloads push contiennent un titre générique (ex. « Nouvelle notification scolaire » / « Nouveau reçu disponible ») + un `deepLink` (`ecomschool://...`), jamais de note chiffrée, motif d'absence détaillé ni montant sensible en clair.
- Désactivation automatique des tokens push invalides (`DeviceNotRegistered` → `MobileDevice.pushEnabled = false`).
- **SMS & WhatsApp réels** : restent désactivés tant qu'aucun GO explicite n'est donné.
