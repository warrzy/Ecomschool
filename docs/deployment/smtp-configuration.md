# Configuration SMTP et Messagerie — ECOM-SCHOOL

> Document préparatoire non destructif (Phase 11/12). **Aucune modification DNS ni activation SMTP réelle ne doit être effectuée sans GO explicite.**

## 1. Audit DNS réel de `ecomschool.fr` (lecture seule — 15/12/2026)

Relevé DNS effectué en lecture seule (`dig`) sur `ecomschool.fr` :

| Enregistrement | Valeur actuelle observée | Impact pour Hostinger SMTP |
| --- | --- | --- |
| **MX** | `10 mail.ecomschool.fr.` | Messagerie historiquement hébergée sur **LWS** |
| **TXT (SPF)** | `"v=spf1 mx:ecomschool.fr a:mail.ecomschool.fr a:mailphp.lws-hosting.com -all"` | **BLOQUANT en l'état** : politique stricte **`-all`** n'autorisant que LWS. **Hostinger (`_spf.mail.hostinger.com`) n'est pas autorisé.** |
| **TXT (`_dmarc`)** | `"v=DMARC1; p=quarantine;"` | Tout e-mail envoyé via `smtp.hostinger.com` en `@ecomschool.fr` avant alignement SPF/DKIM échouera SPF (`-all`) et tombera en quarantaine/spam. |

### Décision requise avant activation (Phase 12)

Deux options propres (à valider avant toute modification DNS) :
1. **Option A — Conserver les boîtes sur Hostinger avec domaine `ecomschool.fr`** : créer/valider la boîte d'envoi sur Hostinger, puis mettre à jour **avec autorisation** le SPF (ajout `include:_spf.mail.hostinger.com`) et publier les enregistrements **DKIM** Hostinger (et MX si migration complète des boîtes vers Hostinger).
2. **Option B — Sous-domaine transactionnel dédié** (ex. `mail.ecomschool.fr` ou `notif.ecomschool.fr`, ex. `notifications@notif.ecomschool.fr`) : isole complètement la réputation et les enregistrements SPF/DKIM/DMARC transactionnels sans toucher au MX principal LWS de `ecomschool.fr`.

> Dans tous les cas, vérifier l'existence réelle des boîtes envisagées (`notifications@ecomschool.fr`, `support@ecomschool.fr`, `contact@ecomschool.fr`) avant activation.

## 2. Variables d'environnement cibles (`shared/.env` sur VPS)

```env
# Sélection du fournisseur email (abstraction src/lib/services/comm/email/)
# Valeurs : hostinger-smtp | smtp | mailpit | brevo | mailersend | ses | http-webhook
EMAIL_PROVIDER=hostinger-smtp

# Configuration Hostinger SMTP (valeurs fournies séparément dans shared/.env, jamais dans Git)
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM_EMAIL=
SMTP_FROM_NAME=ECOM-SCHOOL
SMTP_REPLY_TO=

# Garde-fous environnement (dev & préproduction obligatoirement en sandbox)
EMAIL_SANDBOX_MODE=true
EMAIL_SANDBOX_ALLOWLIST=
# Exemple en dev local avec Mailpit :
# EMAIL_PROVIDER=mailpit
# SMTP_HOST=127.0.0.1
# SMTP_PORT=1025
# SMTP_SECURE=false

# Limites / anti-rafale (worker runDueJobs)
EMAIL_RATE_LIMIT_PER_MIN=30

# Marketing (Phase 13 — strictement séparé du SMTP transactionnel)
MAILERLITE_API_KEY=
MAILERLITE_WEBHOOK_SECRET=
```

## 3. Sécurité des identifiants

- Les identifiants SMTP et MailerLite résident exclusivement dans `shared/.env` sur le VPS (droits `600`, propriétaire `deploy`), jamais dans GitHub, les logs applicatifs, les captures ou les réponses API.
- La base PostgreSQL suit la convention existante (`src/lib/services/payments/providers/secrets.ts`) : seules les métadonnées non sensibles (fournisseur, hôte, port, chiffrement, expéditeur, Reply-To) sont affichées dans `/platform/messaging`, jamais `SMTP_PASSWORD` ni `MAILERLITE_API_KEY`.
- Si une gestion par clé chiffrée en base est retenue ultérieurement pour l'UI Super Admin, prévoir une clé dédiée `SECRETS_ENCRYPTION_KEY` (AES-256-GCM) distincte de `AUTH_SECRET`.

## 4. Informations attendues de votre part avant implémentation/activation Phase 12

1. Choix entre **Option A** (Hostinger sur `ecomschool.fr` avec mise à jour SPF/DKIM) ou **Option B** (sous-domaine transactionnel dédié) ou utilisation du SMTP LWS existant.
2. Confirmation de la boîte d'envoi active (`notifications@ecomschool.fr` ou autre) et de l'adresse `Reply-To` (`support@ecomschool.fr` / `contact@ecomschool.fr`).
3. Liste d'adresses autorisées (`EMAIL_SANDBOX_ALLOWLIST`) pour les tests réels en préproduction.
4. Mise en place des identifiants `SMTP_USER` / `SMTP_PASSWORD` dans `shared/.env` (fournis hors dépôt).
5. **GO explicite** avant toute modification DNS et avant passage de `EMAIL_SANDBOX_MODE=false` en production.

## 5. Checklist de validation préproduction avant GO production

- [ ] `npm run typecheck`, `npm run lint`, `npm run build` et tests unitaires/intégration verts.
- [ ] Envoi local validé dans **Mailpit** (HTML + texte + pièce jointe PDF).
- [ ] Test connexion SMTP (`verifyConnection`) OK en préproduction depuis `/platform/messaging`.
- [ ] Envoi réel d'un e-mail de test vers une adresse de `EMAIL_SANDBOX_ALLOWLIST` : contrôle en-têtes `SPF=PASS`, `DKIM=PASS`, `DMARC=PASS`.
- [ ] Vérification non-blocage : coupure SMTP simulée → l'opération métier réussit, `MessageDelivery` passe en retry (`Job.status=PENDING` puis `DEAD` après `maxAttempts`).
- [ ] Vérification audit : aucune trace de `SMTP_PASSWORD` dans `AuditLog`, logs PM2 ou réponses HTTP.
