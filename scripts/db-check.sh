#!/bin/bash
# データベースの「だれが何にさわれるか」を、本物の Postgres で確かめる（本番にはさわらない）。
#   使い方: scripts/db-check.sh            … 手元の Postgres（PGHOST などの環境変数、無ければ postgres ユーザーのソケット）を使う
# 検証用のデータベース lara_test を作り直し、Supabase のふり（supabase/tests/00_stub.sql）→ マイグレーション全部 → テスト、の順に流す。
set -euo pipefail
cd "$(dirname "$0")/.."
run() { if [ -n "${PGHOST:-}" ]; then psql "$@"; else su postgres -c "psql $(printf '%q ' "$@")"; fi; }
run -q -d postgres -c 'drop database if exists lara_test' -c 'create database lara_test' 2>&1 | grep -v NOTICE || true
run -q -v ON_ERROR_STOP=1 -d lara_test -f supabase/tests/00_stub.sql 2>&1 | grep -v NOTICE || true
for f in supabase/migrations/*.sql; do
  # 定期の呼び出し（pg_cron / pg_net / Vault）は Supabase にしか無いので、ここでは当てない（名前が _cron.sql で終わるもの）
  case "$f" in *_cron.sql) continue ;; esac
  out=$(run -q -v ON_ERROR_STOP=1 -d lara_test -f "$f" 2>&1 | grep -E 'ERROR|FATAL' || true)
  if [ -n "$out" ]; then echo "migration failed: $f"; echo "$out"; exit 1; fi
done
for t in supabase/tests/*_access.sql; do
  out=$(run -v ON_ERROR_STOP=1 -d lara_test -f "$t" 2>&1 | grep -v 'NOTICE' || true)
  echo "$out"
  grep -q 'ALL PASSED' <<<"$out" || { echo "access test failed: $t"; exit 1; }
done
# 「データを保存する」のファイルから、元どおりに戻せるか
node supabase/tests/restore_check.mjs
