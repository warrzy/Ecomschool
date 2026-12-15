#!/usr/bin/env bash
# ECOM-SCHOOL — exercice de restauration NON DESTRUCTIF sur une base témoin.
# Usage : bash deploy/scripts/restore-verify.sh <fichier.dump> [--keep]
#
# Prouve qu'un dump est réellement restaurable : intégrité, schéma, données,
# temps mesuré. N'écrit JAMAIS dans la base applicative (garde explicite).
# Tourne entièrement sous le rôle applicatif — aucun sudo.
#
# Le rôle applicatif de production n'a pas CREATEDB (create-prod-resources.sh).
# La base témoin doit exister avant le cron, propriétaire = rôle de DATABASE_URL :
#   sudo bash deploy/scripts/ensure-verify-db.sh
# Ne jamais viser la base applicative. Le vidage utilise CURRENT_USER
# (pas le défaut ecomschool_app, qui n'est pas le rôle de production).
#
# --keep : conserve la base témoin peuplée (inspection manuelle).
set -uo pipefail
source "$(dirname "$0")/lib.sh"

DUMP="${1:?Usage: restore-verify.sh <fichier.dump> [--keep]}"
KEEP=0
[ "${2:-}" = "--keep" ] && KEEP=1
[ -f "$DUMP" ] || { echo "Fichier introuvable : $DUMP"; exit 1; }

VERIFY_DB=${RESTORE_VERIFY_DB:-ecomschool_verify}

# Garde : jamais sur la base applicative ni sur les bases système.
case "$VERIFY_DB" in
  "$DB_NAME"|postgres|template0|template1)
    echo "REFUS : cible $VERIFY_DB interdite (base applicative ou système)." >&2
    exit 1
    ;;
esac

echo "== Vérification du dump =="
if [ -f "$DUMP.sha256" ]; then
  (cd "$(dirname "$DUMP")" && sha256sum -c "$(basename "$DUMP").sha256") \
    || { echo "FAIL : empreinte SHA256 invalide."; exit 1; }
  echo "OK   empreinte SHA256"
else
  echo "WARN pas de .sha256 — intégrité non vérifiable"
fi

OBJECTS=$(pg_restore -l "$DUMP" 2>/dev/null | grep -cE '^[0-9]+;') \
  || { echo "FAIL : dump illisible (pg_restore -l)"; exit 1; }
[ "$OBJECTS" -gt 0 ] || { echo "FAIL : dump sans objets"; exit 1; }
echo "OK   $OBJECTS objets catalogués"

VURL=$(pg_url_for "$VERIFY_DB") || exit 1

# Retire toute URL de connexion d'un message d'erreur avant de le journaliser.
redact() { sed -E 's#(postgres(ql)?://)[^[:space:]]+#\1***#g'; }

# Vide le schéma public sous l'utilisateur réellement connecté.
# AUTHORIZATION $DB_USER échouait en production : le défaut de lib.sh est
# ecomschool_app alors que le rôle créé est ecomschool_prod_app.
reset_public() {
  local err
  err=$(psql "$VURL" -v ON_ERROR_STOP=1 -qc \
    "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO CURRENT_USER; GRANT USAGE, CREATE ON SCHEMA public TO PUBLIC;" \
    2>&1) || {
    echo "FAIL : impossible de vider $VERIFY_DB" >&2
    printf '%s\n' "$err" | redact | tail -8 >&2
    return 1
  }
}

echo "== Préparation de la base témoin $VERIFY_DB =="
CREATED_BY_US=0
if psql "$VURL" -tc 'SELECT 1' >/dev/null 2>&1; then
  reset_public || exit 1
  echo "OK   base témoin existante vidée"
else
  # createdb sans URL se connectait en peer sous l'utilisateur Unix deploy,
  # qui n'est pas un rôle PostgreSQL. On réutilise l'hôte de DATABASE_URL.
  maint="${VURL%/*}/postgres"
  if createdb --maintenance-db="$maint" "$VERIFY_DB" >/dev/null 2>&1; then
    CREATED_BY_US=1
    echo "OK   base témoin créée"
  else
    echo "FAIL : $VERIFY_DB absente et le rôle applicatif n'a pas CREATEDB." >&2
    echo "       Créer la base témoin une fois (root), sans restaurer la base active :" >&2
    echo "       APP_ROOT=\$APP_ROOT RESTORE_VERIFY_DB=$VERIFY_DB bash deploy/scripts/ensure-verify-db.sh" >&2
    exit 1
  fi
fi

echo "== Restauration =="
t0=$(date +%s)
mkdir -p "$LOG_DIR"
# --no-acl : les GRANT du dump vers des rôles absents de la base témoin
# ne doivent pas empêcher la restauration des tables.
if pg_restore --no-owner --no-acl -d "$VURL" "$DUMP" 2>"$LOG_DIR/restore-verify.err"; then
  echo "OK   pg_restore terminé"
else
  echo "WARN pg_restore avec erreurs — voir $LOG_DIR/restore-verify.err"
fi
RESTORE_S=$(( $(date +%s) - t0 ))
echo "OK   durée : ${RESTORE_S}s"

echo "== Contrôle du schéma et des données =="
TABLES=$(psql "$VURL" -tAc \
  "SELECT count(*) FROM information_schema.tables
   WHERE table_schema='public' AND table_type='BASE TABLE'" 2>/dev/null || echo 0)
echo "OK   tables restaurées : $TABLES"
if [ "$TABLES" -eq 0 ]; then
  echo "FAIL : aucune table restaurée" >&2
  if [ -f "$LOG_DIR/restore-verify.err" ]; then
    echo "--- extrait restore-verify.err ---" >&2
    redact < "$LOG_DIR/restore-verify.err" | tail -20 >&2
  fi
  exit 1
fi

LAST_MIG=$(psql "$VURL" -tAc \
  "SELECT migration_name FROM \"_prisma_migrations\"
   WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1" \
  2>/dev/null || echo "(absente)")
echo "OK   dernière migration : ${LAST_MIG:-aucune}"

for T in '"School"' '"User"' '"Student"' '"Enrollment"' '"Payment"' '"AuditLog"'; do
  N=$(psql "$VURL" -tAc "SELECT count(*) FROM $T" 2>/dev/null || echo '?')
  echo "     $T : $N ligne(s)"
done

echo "== Nettoyage =="
if [ "$KEEP" = 1 ]; then
  echo "OK   base témoin conservée (--keep)"
elif [ "$CREATED_BY_US" = 1 ]; then
  dropdb "$VERIFY_DB" >/dev/null 2>&1 && echo "OK   base témoin supprimée" \
    || echo "WARN dropdb a échoué — supprimer $VERIFY_DB manuellement"
else
  reset_public >/dev/null && echo "OK   base témoin vidée" \
    || echo "WARN vidage incomplet — vérifier $VERIFY_DB"
fi

echo -e "\nRESTAURATION VÉRIFIÉE : $TABLES tables, ${RESTORE_S}s."
