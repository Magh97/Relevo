#!/usr/bin/env bash
# P-19: corre suites y smokes en serie contra el stack limpio, guarda salidas y exit codes.
set -u
cd "$(dirname "$0")/../.." || exit 1
mkdir -p tests/qa-p19/reports
run() {
  local name="$1"; shift
  echo "=== $name ==="
  "$@" > "tests/qa-p19/reports/${name}.txt" 2>&1
  local rc=$?
  echo "$name exit=$rc"
  echo "$rc" > "tests/qa-p19/reports/${name}.exit"
  tail -n 4 "tests/qa-p19/reports/${name}.txt"
}

if [ "${1:-all}" = "suites" ] || [ "${1:-all}" = "all" ]; then
  run "suite-authz" node tests/authz/run-authz.mjs
  run "suite-sprints" node tests/sprints/run-sprints.mjs
  run "suite-e2e" node tests/e2e/run-e2e.mjs
fi

if [ "${1:-all}" = "smokes" ] || [ "${1:-all}" = "all" ]; then
  for s in smoke smoke-auth smoke-admin smoke-invitations smoke-audit smoke-sprints smoke-categories smoke-cards smoke-autoclose smoke-emulation smoke-lead-succession smoke-members; do
    run "$s" bash "scripts/${s}.sh"
  done
fi
