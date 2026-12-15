# Audit infrastructure — production et préproduction

Date : 15 décembre 2026 (Europe/Paris).
Périmètre : lecture seule. Aucun SSH, aucune commande sur le VPS, aucune lecture de secret.

## 1. Ce qui est établi sans accès serveur

| Élément | Production | Préproduction |
| --- | --- | --- |
| URL | `https://ecomschool.fr` | `https://preprod.ecomschool.fr` |
| Processus attendu | `ecomschool-prod` | `ecomschool-preprod` |
| Port attendu | `127.0.0.1:3002` | `127.0.0.1:3001` |
| Base attendue | `ecomschool_prod` | `ecomschool_preprod` |
| Réponse HTTPS | en ligne | en ligne |
| Feuille CSS Next observée | `3ib5d72tkceg3.css` | `2kt8m7zixa5j2.css` |
| `/login` | HTTP 200 | HTTP 200 |
| `/app/comptabilite` | HTTP 200 | HTTP 200 |
| `/app/documents-administratifs` | HTTP 200 | HTTP 200 |
| `/app/rh` | HTTP 404 | HTTP 200 |
| `/app/rh/paie` | HTTP 404 | HTTP 200 |
| `/app/comptabilite/etats` | HTTP 404 | HTTP 200 |
| `/app/comptabilite/tiers` | HTTP 404 | HTTP 200 |
| `/app/comptabilite/immobilisations` | HTTP 404 | HTTP 200 |
| `/app/comptabilite/rapprochement` | HTTP 404 | HTTP 200 |

Un HTTP 200 sur une route authentifiée prouve que la page existe dans le build (l’application renvoie le shell, puis redirige côté client). Un HTTP 404 prouve que la route n’est pas dans le build. La production sert donc une release antérieure aux lots RH et comptabilité générale avancée. La préproduction les contient.

Les `buildId` transmis par la passation (`bgeRoVV_Cn1NjXF7Ts0X8` en production, `gNBnt3bWnxqyf3cx9nCC2` en préproduction) n’ont pas été réextraits du HTML dans cette reprise. Ils ne sont pas contredits. Ils ne sont pas confirmés non plus. Les SHA git déployés restent inconnus. Aucun SHA n’est inventé.

Le port public `3001` était injoignable lors de l’audit de novembre, ce qui est cohérent avec un bind sur `127.0.0.1`. Il n’a pas été retesté comme cible d’administration.

## 2. Attendu versionné, non vérifié sur le VPS

D’après `deploy/` et `docs/handover/INFRASTRUCTURE.md` (PR #5) :

- VPS Hostinger, IP `147.79.118.212`, Ubuntu, Nginx, PM2, PostgreSQL.
- Racines : `/var/www/ecomschool-prod` et `/var/www/ecomschool-preprod`, lien `current` vers `releases/<horodatage>`.
- Secrets hors dépôt : `shared/.env` en mode 600. Ne jamais les afficher.
- Sauvegardes : `/var/backups/ecomschool-prod/` et `/var/backups/ecomschool/`.
- Crons versionnés : `/api/cron` toutes les 10 minutes, sauvegardes quotidiennes, `monitor.sh` toutes les 15 minutes, `restore-verify` le dimanche sur une base témoin, jamais sur la base active.
- Applications voisines à laisser intactes : `wendyam-finance.com`, `tme-machinery.com`, port 3000, utilisateur PM2 `deploy`.

Node, PostgreSQL, l’état PM2, l’espace disque, la mémoire, les journaux, la présence réelle des crons et la fraîcheur des sauvegardes n’ont pas été lus. L’environnement de cette reprise n’a pas de clé SSH.

## 3. DNS observé (lecture seule)

Relevé public `ecomschool.fr`, aligné sur la passation :

- MX : `10 mail.ecomschool.fr`
- SPF : `v=spf1 mx:ecomschool.fr a:mail.ecomschool.fr a:mailphp.lws-hosting.com -all`
- DMARC : `v=DMARC1; p=quarantine`

La messagerie existante est chez LWS. Hostinger n’est pas autorisé par le SPF. Aucun enregistrement n’a été modifié.

## 4. Commandes à exécuter manuellement

À lancer en lecture seule par un compte déjà autorisé (`deploy@147.79.118.212`). Ne pas imprimer `shared/.env`. Ne pas viser PM2 sans `--only` sur un processus ECOM-SCHOOL. Ne pas redémarrer, déployer, migrer ni sauvegarder dans le cadre de ce relevé.

```bash
for env in ecomschool-prod ecomschool-preprod; do
  echo "=== $env ==="
  cur=$(readlink -f "/var/www/$env/current")
  echo "current -> $cur"
  git -C "$cur" rev-parse HEAD 2>/dev/null || cat "$cur/.git-sha" 2>/dev/null || ls -la "$cur"
  node -p "require('$cur/package.json').dependencies.next + ' prisma ' + (require('$cur/package.json').dependencies['@prisma/client']||'')" 2>/dev/null
done

pm2 list
node -v
psql --version
df -h / /var /var/backups
free -h

ls -la /etc/cron.d/ecomschool-*
ls -lht /var/backups/ecomschool-prod/ /var/backups/ecomschool/ | head -n 20
tail -n 30 /var/log/ecomschool-prod/restore-verify.log /var/log/ecomschool/restore-verify.log
tail -n 30 /var/log/ecomschool-prod/monitor.log /var/log/ecomschool/monitor.log

# Présence du webhook, sans en afficher la valeur
grep -q '^ALERT_WEBHOOK_URL=.\+' /var/www/ecomschool-prod/shared/.env && echo "PROD Discord: CONFIGURED" || echo "PROD Discord: MISSING"
grep -q '^SMTP_HOST=.\+' /var/www/ecomschool-prod/shared/.env && echo "PROD SMTP: CONFIGURED" || echo "PROD SMTP: ABSENT"
grep -q '^EMAIL_PROVIDER_URL=.\+' /var/www/ecomschool-prod/shared/.env && echo "PROD email HTTP: CONFIGURED" || echo "PROD email HTTP: ABSENT"

nginx -v
sudo nginx -t
```

Le SHA lu dans `current` est la seule façon de dire quelle révision est réellement en ligne. Tant qu’il n’est pas relevé, la production ne doit pas recevoir de déploiement : les migrations RH et CG présentes sur `main` ne sont pas dans le build qui répond aujourd’hui, et les appliquer sur une base dont le code ne les connaît pas, ou l’inverse, casserait l’application.

## 5. Rollback

Le mécanisme versionné est un lien `current` vers une release précédente, puis `pm2 reload --only ecomschool-prod` ou `--only ecomschool-preprod`. Il n’a pas été testé depuis cette reprise. Une migration Prisma déjà appliquée ne se défait pas par le lien `current` : le rollback de schéma exige une migration inverse écrite à l’avance, jamais un `migrate reset` sur une base active.
