# Infrastructure & Exploitation — ECOM-SCHOOL

> Mis à jour le 15/12/2026 à partir des vérifications publiques en lecture seule (HTTPS/TLS, DNS, HTTP) et des configurations versionnées sous `deploy/`. **Aucune modification n'a été effectuée sur le VPS ou le DNS.**

## 1. Serveur et contraintes de cohabitation

- **Hébergeur** : VPS Hostinger KVM 2 · Ubuntu 24.04 · IP `147.79.118.212`.
- **Applications tierces sur le même VPS (INTACTES — NE JAMAIS TOUCHER)** :
  - `wendyam-finance.com`
  - `tme-machinery.com`
  - Port `3000`, PM2 sous utilisateur `deploy`.
- **Isolation ECOM-SCHOOL** :
  - Utilise exclusivement les ports locaux `127.0.0.1:3001` (préprod) et `127.0.0.1:3002` (prod).
  - PM2 toujours piloté avec `--only ecomschool-preprod` ou `--only ecomschool-prod`.
  - PostgreSQL `16` sur `127.0.0.1:5432` avec rôles dédiés non-superuser.
  - Runtime attendu : Node.js `24` (parité CI), Nginx `1.24.0` (confirmé par en-tête HTTP).

## 2. Environnements, ports et emplacements (d'après `deploy/`)

| Paramètre | Production (`ecomschool.fr`) | Préproduction (`preprod.ecomschool.fr`) |
| --- | --- | --- |
| **URL publique** | `https://ecomschool.fr` | `https://preprod.ecomschool.fr` |
| **Processus PM2** | `ecomschool-prod` (`deploy/pm2/ecosystem.config.cjs`) | `ecomschool-preprod` (`deploy/pm2/ecosystem.config.cjs`) |
| **Port local** | `127.0.0.1:3002` | `127.0.0.1:3001` |
| **Répertoire racine (`APP_ROOT`)** | `/var/www/ecomschool-prod` | `/var/www/ecomschool-preprod` |
| **Lien atomique** | `/var/www/ecomschool-prod/current` → `releases/<ts>` | `/var/www/ecomschool-preprod/current` → `releases/<ts>` |
| **Secrets (hors dépôt, mode 600)** | `/var/www/ecomschool-prod/shared/.env` | `/var/www/ecomschool-preprod/shared/.env` |
| **Base PostgreSQL** | `ecomschool_prod` (témoin : `ecomschool_prod_verify`) | `ecomschool_preprod` |
| **Logs** | `/var/log/ecomschool-prod/` | `/var/log/ecomschool/` |
| **Sauvegardes** | `/var/backups/ecomschool-prod/` (rotation 14 j) | `/var/backups/ecomschool/` (rotation 14 j) |
| **Vhost Nginx** | `/etc/nginx/sites-available/ecomschool.fr.conf` | `/etc/nginx/sites-available/preprod.ecomschool.fr.conf` |
| **Cron** | `/etc/cron.d/ecomschool-prod` | `/etc/cron.d/ecomschool-preprod` |

## 3. Tâches Cron & Supervision (d'après `deploy/cron/*.cron`)

- **Traitements applicatifs (`/api/cron`)** : toutes les 10 min sous `flock -n`, secret lu dynamiquement depuis `shared/.env` (`CRON_SECRET`), endpoint restreint à `127.0.0.1` dans Nginx.
- **Sauvegardes quotidiennes** :
  - Préprod : `02:30` (`backup.sh`).
  - Prod : `02:40` (`backup.sh`) + `02:45` (`backup-uploads.sh`).
- **Supervision & Monitoring Discord** : toutes les 15 min (`monitor.sh`), vérifie disponibilité locale/HTTPS, cron, jobs `DEAD`, fraîcheur des sauvegardes et disque, avec alertes dédupliquées vers `ALERT_WEBHOOK_URL` (Discord).
- **Vérification de restauration hebdomadaire** :
  - Préprod : dimanche `04:10` (`restore-verify-run.sh`).
  - Prod : dimanche `04:20` (`restore-verify-run.sh` sur `ecomschool_prod_verify`, refuse explicitement toute base applicative active).

## 4. Vérifications publiques effectuées le 15/12/2026 (lecture seule)

### 4.1 Disponibilité HTTP & builds déployés

- `https://ecomschool.fr` : en ligne, Nginx `1.24.0`, Next.js `buildId: bgeRoVV_Cn1NjXF7Ts0X8`.
- `https://preprod.ecomschool.fr` : en ligne, Nginx `1.24.0`, Next.js `buildId: gNBnt3bWnxqyf3cx9nCC2`.
- `/api/health` retourne HTTP 404 (normal : `healthcheck.sh` sonde `/api/auth/csrf`, pas `/api/health`).
- **Écart confirmé** : prod et préprod ne tournent pas sur le même build.

### 4.2 Certificats HTTPS / TLS (vérifiés via `openssl s_client`)

| Domaine | Émetteur | Valide depuis | Expire le | Statut |
| --- | --- | --- | --- | --- |
| `ecomschool.fr` | Let's Encrypt (`YE2`) | `2026-11-08 14:50 UTC` | `2027-02-06 14:50 UTC` | Valide (renouvellement Certbot à vérifier) |
| `preprod.ecomschool.fr` | Let's Encrypt (`YE2`) | `2026-12-10 20:56 UTC` | `2027-03-10 20:56 UTC` | Valide |

### 4.3 DNS observé (`ecomschool.fr`)

- **MX** : `10 mail.ecomschool.fr.` (LWS).
- **SPF** : `v=spf1 mx:ecomschool.fr a:mail.ecomschool.fr a:mailphp.lws-hosting.com -all` (strict `-all`, **Hostinger non autorisé**).
- **DMARC** : `v=DMARC1; p=quarantine;`.
- Voir `docs/deployment/smtp-configuration.md` pour les Options A/B avant toute activation SMTP Hostinger.

## 5. Éléments VPS nécessitant un accès SSH (non vérifiables sans identifiants)

L'environnement Devin ne dispose d'aucune clé SSH ni secret d'accès au VPS (`list_secrets` vide, `~/.ssh` sans clé client). **Aucun SHA n'a été deviné.** À exécuter en **lecture seule** depuis un poste disposant de l'accès SSH `deploy@147.79.118.212` :

```bash
# 1. Liens symboliques current et SHA exacts (prod vs préprod)
for env in ecomschool-prod ecomschool-preprod; do
  echo "=== $env ==="
  cur=$(readlink -f "/var/www/$env/current")
  echo "current -> $cur"
  git -C "$cur" rev-parse HEAD 2>/dev/null || cat "$cur/.git-sha" 2>/dev/null || ls -la "$cur"
done

# 2. PM2, Node.js, PostgreSQL
pm2 list
node -v
psql --version

# 3. Crons, sauvegardes, restore-verify et alertes Discord (sans afficher de secret)
ls -la /etc/cron.d/ecomschool-*
ls -lht /var/backups/ecomschool-prod/ /var/backups/ecomschool/ | head -n 20
tail -n 30 /var/log/ecomschool-prod/restore-verify.log /var/log/ecomschool/restore-verify.log
tail -n 30 /var/log/ecomschool-prod/monitor.log /var/log/ecomschool/monitor.log
grep -q '^ALERT_WEBHOOK_URL=.\+' /var/www/ecomschool-prod/shared/.env && echo "PROD Discord webhook: CONFIGURED" || echo "PROD Discord webhook: MISSING"

# 4. Santé applicative et Nginx
bash /var/www/ecomschool-prod/current/deploy/scripts/healthcheck.sh
bash /var/www/ecomschool-preprod/current/deploy/scripts/healthcheck.sh
```
