#!/usr/bin/env bash
# ECOM-SCHOOL — crée la base TÉMOIN de restauration si elle est absente.
# Usage (root, une fois, après GO) :
#   APP_ROOT=/var/www/ecomschool-prod RESTORE_VERIFY_DB=ecomschool_prod_verify \
#     bash deploy/scripts/ensure-verify-db.sh
#
# Ne restaure aucun dump. Ne modifie pas la base applicative.
# Ne réécrit pas DATABASE_URL et n'affiche aucun secret.
set -euo pipefail

APP_ROOT=${APP_ROOT:?APP_ROOT requis}
VERIFY_DB=${RESTORE_VERIFY_DB:?RESTORE_VERIFY_DB requis}
ENV_FILE="$APP_ROOT/shared/.env"

[ "$(id -u)" = 0 ] || { echo "ERREUR : exécuter en root (sudo)."; exit 1; }
[ -f "$ENV_FILE" ] || { echo "ERREUR : $ENV_FILE absent."; exit 1; }
case "$VERIFY_DB" in
  *[^a-z0-9_]*) echo "ERREUR : nom de base témoin invalide."; exit 1 ;;
esac

raw=$(sed -n 's/^DATABASE_URL=//p' "$ENV_FILE" | tail -1 | tr -d '"'\')
raw=${raw%%\?*}
# postgresql://user:secret@host/dbname  → user et dbname, jamais le secret.
role=$(printf '%s' "$raw" | sed -E 's#^[a-z+]+://([^:@/]+).*#\1#')
appdb=$(printf '%s' "$raw" | sed -E 's#^.*/([^/?]+)(\?.*)?$#\1#')
[ -n "$role" ] && [ -n "$appdb" ] || { echo "ERREUR : DATABASE_URL illisible."; exit 1; }
if [ "$VERIFY_DB" = "$appdb" ] || [ "$VERIFY_DB" = "postgres" ]; then
  echo "REFUS : $VERIFY_DB est la base applicative ou une base système."
  exit 1
fi

owner=$(su - postgres -c "psql -tAc \"SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='$VERIFY_DB'\"")
owner=$(printf '%s' "$owner" | tr -d '[:space:]')
if [ -z "$owner" ]; then
  su - postgres -c "psql -c \"CREATE DATABASE \\\"$VERIFY_DB\\\" OWNER \\\"$role\\\"\""
  echo "OK   base témoin $VERIFY_DB créée (owner $role)."
elif [ "$owner" = "$role" ]; then
  echo "OK   base témoin $VERIFY_DB déjà présente (owner $role) — inchangée."
else
  echo "REFUS : $VERIFY_DB existe avec owner '$owner' ≠ $role — aucune action."
  exit 1
fi
echo "La base applicative $appdb n'a pas été modifiée. Aucun dump n'a été restauré."
