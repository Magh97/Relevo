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
site_html="$(mktemp)"
trap 'rm -f "${root_html}" "${site_html}"' EXIT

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

site_status="$(curl -fsS -o "${site_html}" -w '%{http_code}' "${BASE_URL}/sitio/")"
if [ "${site_status}" != "200" ]; then
  echo "FAIL: GET ${BASE_URL}/sitio/ devolvió HTTP ${site_status}, se esperaba 200" >&2
  exit 1
fi
if ! grep -Fq 'Relevo — Tablero de equipo' "${site_html}"; then
  echo "FAIL: GET ${BASE_URL}/sitio/ no contiene el título 'Relevo — Tablero de equipo'" >&2
  exit 1
fi
if ! grep -Fq 'El trabajo cambia de manos; el registro queda.' "${site_html}"; then
  echo "FAIL: GET ${BASE_URL}/sitio/ no contiene el tagline" >&2
  exit 1
fi
if ! grep -Fq 'https://github.com/Magh97/Relevo/archive/refs/tags/v1.0.0.zip' "${site_html}"; then
  echo "FAIL: GET ${BASE_URL}/sitio/ no contiene la URL de descarga" >&2
  exit 1
fi
echo "OK: GET ${BASE_URL}/sitio/ -> HTTP 200 (título, tagline y URL de descarga)"
