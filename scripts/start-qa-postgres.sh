#!/usr/bin/env bash
# GitHub-hosted jobs need the server itself on loopback, not a published Docker
# port: the canonical reset guard verifies inet_server_addr() on PostgreSQL.
# Start only a fresh disposable cluster in the Actions runner's temp directory.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && -d "${RUNNER_TEMP:-}" ]] || { echo 'GitHub Actions disposable runner required'; exit 2; }
database="${1:-}"
locale="${2:-C}"
[[ "$database" == dopmart_qa || "$database" == dopmart_qa_seller ]] || { echo 'Invalid QA database'; exit 2; }
[[ "$locale" == C || "$locale" == C.utf8 ]] || { echo 'Invalid QA locale'; exit 2; }
: "${PG_ADMIN_USER:?QA role required}" "${PG_ADMIN_PASSWORD:?QA password required}"
[[ "$PG_ADMIN_USER" == dopmart || "$PG_ADMIN_USER" == qa ]] || { echo 'Invalid QA role'; exit 2; }
umask 077
cluster=$(mktemp -d "$RUNNER_TEMP/dopmart-qa-pg.XXXXXX")
printf '%s\n' "$PG_ADMIN_PASSWORD" > "$cluster/password"
initdb -D "$cluster/data" -U "$PG_ADMIN_USER" --pwfile="$cluster/password" --auth=scram-sha-256 --encoding=UTF8 --locale="$locale" >/dev/null
rm -f -- "$cluster/password"
pg_ctl -D "$cluster/data" -l "$cluster/postgres.log" -o "-h 127.0.0.1 -p 55432 -c unix_socket_directories=''" -w start
# Export the exact private runner path so the final job step can stop it.
printf 'QA_POSTGRES_DATA=%s\n' "$cluster/data" >> "$GITHUB_ENV"
PGPASSWORD="$PG_ADMIN_PASSWORD" createdb --host=127.0.0.1 --port=55432 --username="$PG_ADMIN_USER" "$database"
# Prove all conditions the canonical db:setup guard needs, without weakening it.
PGPASSWORD="$PG_ADMIN_PASSWORD" psql --host=127.0.0.1 --port=55432 --username="$PG_ADMIN_USER" --dbname="$database" -v ON_ERROR_STOP=1 -Atc "SELECT inet_server_addr() = '127.0.0.1'::inet AND pg_encoding_to_char(encoding)='UTF8' AND pg_get_userbyid(datdba)=current_user FROM pg_database WHERE datname=current_database()" | grep -qx t
