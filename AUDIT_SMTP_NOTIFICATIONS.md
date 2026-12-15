# Audit SMTP et notifications — ECOM-SCHOOL

Date : 15 décembre 2026 (Europe/Paris).
Code lu : `main` `147a859`. Documents de stratégie : PR #5, non fusionnée. Aucun DNS modifié, aucun envoi réel.

## 1. Socle déjà en place

Le produit a déjà une file et un historique. Il ne faut pas en créer une seconde.

| Brique | Rôle | État sur `main` |
| --- | --- | --- |
| `Job` | File PostgreSQL, retry | Opérationnelle dans le code |
| `MessageDelivery` | Historique d’envoi, déduplication `dedupKey` | Opérationnelle dans le code |
| `MessageTemplate` | Modèles | Présente |
| `UserCommPreference` | Préférences, écran `/app/preferences` | Présente |
| `GuardianCommConsent` | Consentement parent | Présente |
| `Notification` | Notifications internes | Présente |
| `/api/cron` | Balayage, secret comparé en temps constant, Nginx limité à localhost | Versionné |
| Supervision | Jobs en échec, alerte Discord | Versionnée, présence du webhook sur le VPS non lue |

Canaux dans `src/lib/services/comm/providers.ts` :

- E-mail : HTTP générique `EMAIL_PROVIDER_URL`. Sans variable, statut `PROVIDER_NOT_CONFIGURED`. Aucun envoi simulé vers de vrais destinataires. Ce n’est pas du SMTP.
- SMS : HTTP générique, même logique.
- WhatsApp : API Graph Meta, avec `WHATSAPP_DRY_RUN` possible. Aucun envoi réel sans configuration et sans GO.
- Interne : écrit en base, indépendant d’un fournisseur.

Les opérations métier (paiement, note, absence) passent par la file. Une indisponibilité du fournisseur ne doit pas annuler l’opération : c’est déjà le modèle de la file, à conserver.

## 2. DNS actuel

Relevé public, identique à la passation :

- MX `10 mail.ecomschool.fr` (messagerie LWS).
- SPF `v=spf1 mx:ecomschool.fr a:mail.ecomschool.fr a:mailphp.lws-hosting.com -all`.
- DMARC `v=DMARC1; p=quarantine`.

Un second enregistrement SPF sur `ecomschool.fr` serait invalide. Hostinger n’est pas dans le SPF. Un envoi SMTP Hostinger avec l’expéditeur `@ecomschool.fr` échouerait à l’alignement et partirait en quarantaine.

## 3. Comparaison des options

| | Option A — autoriser Hostinger sur `ecomschool.fr` | Option B — sous-domaine transactionnel | Option C — SMTP du fournisseur actuel (LWS) |
| --- | --- | --- | --- |
| MX existants | conservés | conservés | conservés |
| SPF | un seul enregistrement, à réécrire pour ajouter l’include Hostinger tout en gardant LWS, toujours un seul `-all` | un SPF propre au sous-domaine, l’apex reste inchangé | l’apex autorise déjà LWS |
| DKIM | sélecteur Hostinger à publier sur l’apex | sélecteur sur le sous-domaine | sélecteur LWS, à confirmer dans le panneau |
| Risque sur la messagerie humaine | réel pendant la propagation | faible, l’apex n’est pas touché | faible |
| Réputation | partagée avec le courrier LWS | isolée, à construire | déjà celle du domaine |
| Quotas et coût | boîte Hostinger à dimensionner | identique | dépend du contrat LWS, souvent plus bas pour du transactionnel |
| Maintenance | deux émetteurs sur le même domaine | DNS du sous-domaine + boîte | un seul fournisseur |

Recommandation : **option B**, sous-domaine dédié du type `notifications.ecomschool.fr` ou `em.ecomschool.fr`.

`mail.ecomschool.fr` est déjà l’hôte MX. Il ne doit pas servir d’identité d’envoi Hostinger.

Mise en œuvre DNS, seulement après GO explicite :

1. Créer le sous-domaine et son enregistrement SPF unique, incluant uniquement Hostinger, terminé par `-all`.
2. Publier le DKIM fourni par Hostinger sur ce sous-domaine.
3. Laisser le MX, le SPF et le DMARC de l’apex en l’état.
4. DMARC du sous-domaine en `p=quarantine` au départ, avec une adresse `rua`. Passer à `reject` seulement après des envois de préproduction alignés (SPF et DKIM pass).
5. `SMTP_FROM_EMAIL` sur le sous-domaine. `SMTP_REPLY_TO` peut rester une boîte LWS humaine (`contact@ecomschool.fr`) : le reply-to n’a pas besoin d’être aligné avec le SPF d’envoi.

L’option C reste préférable si le contrat LWS fournit un SMTP authentifié avec un quota suffisant pour les reçus, relances et invitations, et un DKIM déjà signé. Elle évite un second fournisseur. Elle n’a pas été chiffrée : les quotas LWS ne sont pas dans le dépôt. À trancher avant d’acheter une boîte Hostinger.

L’option A n’est retenue que si l’expéditeur doit absolument être `@ecomschool.fr` et qu’une fenêtre de modification du SPF unique est acceptée.

## 4. Configuration applicative cible

Variables, valeurs vides jusqu’au choix du fournisseur :

```
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM_EMAIL=
SMTP_FROM_NAME=ECOM-SCHOOL
SMTP_REPLY_TO=
EMAIL_SANDBOX_MODE=true
EMAIL_SANDBOX_ALLOWLIST=
```

Le mot de passe reste dans `shared/.env` sur le serveur. L’interface Super Admin affiche l’hôte, le port, l’expéditeur, le reply-to et un statut « configuré / absent ». Elle ne renvoie jamais le mot de passe ni une clé API au navigateur.

Architecture à brancher sur l’existant, après GO (plan B) :

- Un transport `EmailTransport` derrière le provider actuel : SMTP (Nodemailer), webhook HTTP déjà là, Mailpit en local.
- Les jobs, la déduplication, le retry et le passage en `DEAD` restent ceux de `queue.ts` et `deliver.ts`.
- Sandbox de préproduction : `EMAIL_SANDBOX_MODE` refuse toute adresse hors `EMAIL_SANDBOX_ALLOWLIST`.
- Écran `/platform/messaging` : fournisseur actif, test de connexion, envoi de test vers l’allowlist, file, acceptés, échecs, rejeu, quotas, journal d’audit. Réutiliser la supervision et les automatisations déjà en place.
- Modèles HTML et texte pour les événements dont le code existe déjà : activation, invitation, mot de passe, création d’établissement, essai et renouvellement, inscription, absence, retard, résultat, bulletin, paiement, reçu, impayé, annonce, alerte de contrat.

MailerLite est un canal séparé, plus tard : newsletters, prospects, campagnes. Aucune synchronisation d’élèves, de parents ou d’enseignants. Les consentements marketing sont distincts du transactionnel. Discord reste la supervision technique. Le push mobile n’existe pas encore.

## 5. État opérationnel

| Canal | Code | Configuré en production | Testé de bout en bout | Envoi réel |
| --- | --- | --- | --- | --- |
| Notification interne | oui | probable (base) | recettes historiques, non rejouées ici | oui, in-app |
| E-mail HTTP | oui | inconnu sans SSH | non | non constaté |
| SMTP | non | non | non | non |
| SMS | connecteur HTTP | inconnu | non | non |
| WhatsApp | connecteur Graph | inconnu, dry-run prévu | non | non |
| MailerLite | non | non | non | non |
| Push mobile | non | non | non | non |
