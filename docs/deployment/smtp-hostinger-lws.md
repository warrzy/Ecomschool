# Messagerie transactionnelle — Hostinger et LWS

Ce guide prépare la configuration. Il ne modifie aucun DNS et n'active aucun envoi réel. Les enregistrements exacts doivent être recopiés depuis hPanel avant d'être posés chez LWS.

## Découpage

- SMTP : messages transactionnels (invitations, mots de passe, reçus, absences).
- MailerLite : marketing, hors de ce lot. Ne pas y synchroniser élèves, parents ou enseignants.
- Discord : supervision, déjà en place.
- La boîte du domaine `ecomschool.fr` reste chez LWS. Ne pas utiliser « Connect automatically » sur `ecomschool.fr`.

L'application parle SMTP générique. Le même paramétrage accepte Hostinger ou LWS : seuls l'hôte, le port et le compte changent.

## Variables

À placer dans `shared/.env` de la préproduction, mode 600, après autorisation. Ne pas les commiter.

```bash
EMAIL_TRANSPORT=smtp
EMAIL_ENABLED=0
EMAIL_SANDBOX=1
EMAIL_SANDBOX_ALLOWLIST=
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_SECURE=1
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM=no-reply@notifications.ecomschool.fr
EMAIL_FROM_NAME=ECOM-SCHOOL
EMAIL_REPLY_TO=
EMAIL_DAILY_QUOTA=200
EMAIL_RATE_PER_MINUTE=30
```

`EMAIL_ENABLED=0` et l'interrupteur de `/platform/messaging` (éteint par défaut) sont deux blocages indépendants. Le mot de passe n'est jamais renvoyé au navigateur.

`EMAIL_REPLY_TO` reste vide tant que l'adresse de contact LWS n'est pas confirmée.

Pour un essai Mailpit sur la machine de développement :

```bash
docker compose -f docker-compose.mailpit.yml up -d
```

Puis `SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025`, `SMTP_SECURE=0`, `EMAIL_FROM=no-reply@localhost`. L'interface est sur `http://127.0.0.1:8025`.

## Hostinger

1. Dans hPanel, vérifier que l'offre permet d'ajouter un domaine ou un sous-domaine d'envoi. Ne pas rattacher `ecomschool.fr` avec la connexion automatique.
2. Ajouter uniquement `notifications.ecomschool.fr`.
3. Créer la boîte `no-reply@notifications.ecomschool.fr`. Le nom d'utilisateur SMTP est l'adresse complète.
4. Noter l'hôte, le port et le chiffrement affichés. La documentation Hostinger indique `smtp.hostinger.com`, port 465 (SSL) ou 587 (STARTTLS). Recopier les valeurs de l'écran, pas celles de ce guide si elles diffèrent.
5. Ouvrir l'authentification du domaine et copier les enregistrements DKIM proposés (souvent trois CNAME `hostingermail-a`, `hostingermail-b`, `hostingermail-c`). Ne pas les inventer s'ils ne sont pas affichés.

## LWS — DNS, après autorisation seulement

Zone du domaine `ecomschool.fr`. Ne pas modifier les MX, le SPF ni le DMARC du domaine principal.

Sur le sous-domaine seulement :

| Nom | Type | Valeur à confirmer dans hPanel |
| --- | --- | --- |
| `notifications` | MX | Uniquement si Hostinger l'exige pour la boîte du sous-domaine. Priorité indiquée par Hostinger. Jamais sur `@`. |
| `notifications` | TXT | SPF du sous-domaine, un seul enregistrement. Forme habituelle : `v=spf1 include:_spf.mail.hostinger.com -all` une fois un essai concluant. Avant cela, `~all` est plus prudent. |
| `hostingermail-a._domainkey.notifications` | CNAME | Cible exacte affichée par Hostinger |
| `hostingermail-b._domainkey.notifications` | CNAME | Cible exacte affichée par Hostinger |
| `hostingermail-c._domainkey.notifications` | CNAME | Cible exacte affichée par Hostinger |
| `_dmarc.notifications` | TXT | `v=DMARC1; p=none; rua=mailto:CONTACT_LWS` puis resserrer après lecture des rapports |

L'alignement se vérifie quand le domaine de l'expéditeur (`notifications.ecomschool.fr`), le SPF et le DKIM portent le même domaine. Le MX de `ecomschool.fr` ne participe pas à cet envoi.

## Si le fournisseur retenu est LWS

Remplacer `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` et `SMTP_PASSWORD` par ceux de la boîte LWS. Garder `EMAIL_FROM` sur le sous-domaine si la boîte y est créée, ou sur l'adresse LWS réellement autorisée à émettre. Le code ne change pas. Les MX du domaine principal restent ceux de la messagerie existante.

## Essai de délivrabilité, après autorisation

1. Laisser `EMAIL_SANDBOX=1` et mettre une seule adresse de test dans `EMAIL_SANDBOX_ALLOWLIST`.
2. Poser `EMAIL_ENABLED=1`, redémarrer l'application, puis activer l'envoi dans `/platform/messaging`.
3. Lancer le test de connexion, puis l'envoi contrôlé vers l'adresse de la liste.
4. Vérifier dans les en-têtes reçus : SPF, DKIM et DMARC du sous-domaine. Le statut « accepté » de l'écran signifie seulement que le serveur SMTP a répondu 250.
5. Remettre le bac à sable et, hors essai, `EMAIL_ENABLED=0`.

Aucun envoi réel n'est activé par le déploiement du code seul.
