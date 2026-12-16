#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8080}"

health_body="$(curl -fsS "${BASE_URL}/api/health")"
if [ "${health_body}" != '{"status":"ok"}' ]; then
  echo "FAIL: GET ${BASE_URL}/api/health devolvió '${health_body}', se esperaba '{\"status\":\"ok\"}'" >&2
  exit 1
fi
echo "OK: GET ${BASE_URL}/api/health -> {\"status\":\"ok\"}"

root_html="$(mktemp)"
trap 'rm -f "${root_html}"' EXIT

root_status="$(curl -fsS -o "${root_html}" -w '%{http_code}' "${BASE_URL}/")"
if [ "${root_status}" != "200" ]; then
  echo "FAIL: GET ${BASE_URL}/ devolvió HTTP ${root_status}, se esperaba 200" >&2
  exit 1
fi
if ! grep -qi '<!doctype html>' "${root_html}"; then
  echo "FAIL: GET ${BASE_URL}/ no devolvió un documento HTML" >&2
  exit 1
fi
echo "OK: GET ${BASE_URL}/ -> HTTP 200 HTML"
