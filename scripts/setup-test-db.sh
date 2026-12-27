#!/bin/sh
# Installs what the database suites need on Debian or Ubuntu, as CI does: a PostgreSQL server and
# pgvector for every server version present. The suites start their own throwaway server on it
# (scripts/lib/pg-harness.mjs) and never connect to a real database.
#   npm run setup:test-db && npm run test:rls && npm run test:reliability && npm run test:sonar-portfolio-db
set -e
SUDO=""
[ "$(id -u)" = 0 ] || SUDO=sudo
$SUDO apt-get update -qq
ls /usr/lib/postgresql >/dev/null 2>&1 || $SUDO apt-get install -y -qq postgresql
for v in $(ls /usr/lib/postgresql); do
  $SUDO apt-get install -y -qq "postgresql-$v-pgvector"
  test -f "/usr/share/postgresql/$v/extension/vector.control"
done
echo "Database suites are ready."
