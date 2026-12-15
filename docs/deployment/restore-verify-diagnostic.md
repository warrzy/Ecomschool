# Diagnostic des restaurations automatiques — commandes VPS

Ces commandes sont en lecture seule, sauf la section « Après autorisation ».
Elles ne restaurent pas la base active. Elles n'affichent pas `shared/.env`.

À lancer sur le VPS, après connexion SSH. Remplacer rien : les chemins sont ceux du relevé du 15 décembre 2026.

## 1. Ligne exacte de l'échec du 13 décembre

Le message `restore-verify.sh a échoué (rc=1)` est émis après le contrôle SHA-256. La cause est dans le rapport, sur une ligne `FAIL`.

```bash
sudo -u deploy sed -n '1,200p' /var/log/ecomschool-prod/restore-verify/verify-20261213_042002.log
sudo -u deploy grep -E 'FAIL|WARN|REFUS|CREATEDB|tables restaurées' /var/log/ecomschool-prod/restore-verify/verify-20261213_042002.log
sudo -u deploy tail -30 /var/log/ecomschool-prod/restore-verify.err
```

Les trois échecs précédents sont dans le même répertoire (`verify-20261122*.log`, `verify-20261129*.log`, `verify-20261206*.log`).

## 2. Base témoin et propriétaire

`create-prod-resources.sh` créait `ecomschool_prod` avec le rôle `ecomschool_prod_app` **sans** `CREATEDB`, et ne créait pas `ecomschool_prod_verify`. Le cron de production demande pourtant cette base. `createdb` lancé par l'utilisateur Unix `deploy` ne peut pas la créer.

```bash
sudo -u postgres psql -tAc "SELECT datname, pg_get_userbyid(datdba), datallowconn FROM pg_database WHERE datname LIKE 'ecomschool%' ORDER BY 1"
sudo -u postgres psql -tAc "SELECT rolname, rolcreatedb, rolsuper FROM pg_roles WHERE rolname LIKE 'ecomschool%'"
```

Résultat attendu si la cause confirmée est celle du script : `ecomschool_prod_verify` absente, et `rolcreatedb = f` pour le rôle applicatif.

Ne pas exécuter `DROP DATABASE`, `pg_restore` ni `createdb` vers `ecomschool_prod`.

## 3. Préproduction — les journaux ne sont pas sous ecomschool-preprod

Le cron historique n'exporte pas `ECOMSCHOOL_LOG_DIR`. Les scripts utilisent alors le défaut de `lib.sh` :

- journaux : `/var/log/ecomschool/`
- sauvegardes : `/var/backups/ecomschool/`
- base témoin par défaut : `ecomschool_verify` (le cron ne posait pas `RESTORE_VERIFY_DB`)
- `backup-uploads.sh` n'était pas planifié

```bash
sudo -u deploy ls -la /var/log/ecomschool /var/backups/ecomschool
sudo -u deploy ls -la /var/log/ecomschool/restore-verify 2>/dev/null || echo "aucun rapport de restauration préprod"
sudo -u deploy crontab -l
sudo ls /etc/cron.d/ecomschool*
```

## 4. Empreintes Git et PM2, sous deploy

Le premier relevé était sous root. Les dépôts et PM2 appartiennent à `deploy`.

```bash
sudo -u deploy git -C /var/www/ecomschool-prod/releases/20261108_142517 rev-parse HEAD
sudo -u deploy git -C /var/www/ecomschool-preprod/releases/20261114_221608 rev-parse HEAD
sudo -u deploy pm2 list
```

## 5. Discord

En cas d'échec, `restore-verify-run.sh` appelle `send_alert_webhook` si `ALERT_WEBHOOK_URL` est dans `shared/.env`. Le rapport contient `ALERTE (canal en échec)` seulement si l'appel HTTP a échoué. L'absence de cette ligne ne prouve pas que le message Discord a été lu.

## Après autorisation — pas avant

Le correctif de script ne crée pas la base tout seul. Une fois la PR revue et le déploiement décidé :

```bash
sudo APP_ROOT=/var/www/ecomschool-prod RESTORE_VERIFY_DB=ecomschool_prod_verify \
  bash /var/www/ecomschool-prod/current/deploy/scripts/ensure-verify-db.sh
sudo APP_ROOT=/var/www/ecomschool-preprod RESTORE_VERIFY_DB=ecomschool_preprod_verify \
  bash /var/www/ecomschool-preprod/current/deploy/scripts/ensure-verify-db.sh
```

Puis installer les crons du dépôt et laisser le dimanche suivant s'exécuter, ou lancer à la main sous `deploy` avec les mêmes variables que le cron. Ce lancement restaure uniquement la base témoin.
