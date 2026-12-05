#!/bin/bash
# Dijalankan SEKALI oleh image Postgres saat volume masih kosong.
# Membuat 9 database + 9 pengguna (database per service) dan ekstensi yang dibutuhkan.
set -euo pipefail

create() {
  local key="$1" exts="$2"
  local user="${key}_svc" db="${key}_db"
  local var="$(echo "${key}" | tr '[:lower:]' '[:upper:]')_DB_PASSWORD"
  local pass="${!var:-${key}_dev_password}"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<-SQL
    CREATE ROLE ${user} LOGIN PASSWORD '${pass}';
    CREATE DATABASE ${db} OWNER ${user};
    REVOKE ALL ON DATABASE ${db} FROM PUBLIC;
SQL
  for ext in ${exts}; do
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "${db}" -c "CREATE EXTENSION IF NOT EXISTS ${ext};"
  done
  echo "  ✓ ${db} (pengguna ${user}; ekstensi: ${exts:-tidak ada})"
}

echo "Membuat database Arkela..."
create identity ""
create tenant ""
create masterdata "postgis"
create contract ""
create scheduling "btree_gist postgis"
create attendance "postgis"
create billing ""
create payroll ""
create notification ""
