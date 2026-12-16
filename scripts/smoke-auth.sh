#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8080}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@example.com}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-admin-dev-password}"

tmp="$(mktemp -d)"
cleanup() {
  rm -f "${tmp}/headers" "${tmp}/body" "${tmp}/jar" "${tmp}/jar-old" 2>/dev/null || true
  rmdir "${tmp}" 2>/dev/null || true
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

expect_status() { # actual expected label
  if [ "$1" != "$2" ]; then
    echo "FAIL: $3: HTTP $1, se esperaba $2" >&2
    [ -f "${tmp}/body" ] && cat "${tmp}/body" >&2
    exit 1
  fi
}

expect_header_contains() { # pattern label
  if ! grep -qF -- "$1" "${tmp}/headers"; then
    echo "FAIL: $2: falta '$1' en las cabeceras" >&2
    cat "${tmp}/headers" >&2
    exit 1
  fi
}

expect_body_contains() { # pattern label
  if ! grep -qF -- "$1" "${tmp}/body"; then
    echo "FAIL: $2: falta '$1' en el cuerpo" >&2
    cat "${tmp}/body" >&2
    exit 1
  fi
}

# 1) Login correcto -> 200 con Me y Set-Cookie HttpOnly; SameSite=Lax
login_payload="$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}")"
status="$(curl -sS -o "${tmp}/body" -D "${tmp}/headers" -c "${tmp}/jar" -w '%{http_code}' \
  -H 'Content-Type: application/json' -X POST --data "${login_payload}" "${BASE_URL}/api/auth/login")"
expect_status "${status}" "200" "POST /api/auth/login"
expect_header_contains "tablero_session=" "login Set-Cookie"
expect_header_contains "HttpOnly" "login Set-Cookie HttpOnly"
expect_header_contains "SameSite=Lax" "login Set-Cookie SameSite=Lax"
expect_body_contains "\"email\":\"${ADMIN_EMAIL}\"" "login Me.email"
expect_body_contains '"isAdmin":true' "login Me.isAdmin"
expect_body_contains '"memberships":[]' "login Me.memberships"
expect_body_contains '"emulation":null' "login Me.emulation"
cp "${tmp}/jar" "${tmp}/jar-old"
echo "OK: POST /api/auth/login -> 200 + Set-Cookie HttpOnly; SameSite=Lax"

# 2) GET /me con cookie -> 200 Me
status="$(curl -sS -o "${tmp}/body" -D "${tmp}/headers" -b "${tmp}/jar" -w '%{http_code}' "${BASE_URL}/api/me")"
expect_status "${status}" "200" "GET /api/me con cookie"
expect_body_contains "\"id\":\"" "GET /me.id"
expect_body_contains "\"email\":\"${ADMIN_EMAIL}\"" "GET /me.email"
expect_body_contains '"isAdmin":true' "GET /me.isAdmin"
expect_body_contains '"memberships":[]' "GET /me.memberships"
expect_body_contains '"emulation":null' "GET /me.emulation"
echo "OK: GET /api/me (con cookie) -> 200 ${ADMIN_EMAIL}, isAdmin=true, memberships=[], emulation=null"

# 3) GET /me sin cookie -> 401 problem+json AUTH_REQUIRED
status="$(curl -sS -o "${tmp}/body" -D "${tmp}/headers" -w '%{http_code}' "${BASE_URL}/api/me")"
expect_status "${status}" "401" "GET /api/me sin cookie"
if ! grep -qi '^content-type: application/problem+json' "${tmp}/headers"; then
  fail "GET /api/me sin cookie no devolvió application/problem+json"
fi
expect_body_contains '"code":"AUTH_REQUIRED"' "GET /me sin cookie code"
expect_body_contains '"status":401' "GET /me sin cookie status"
expect_body_contains '"type":' "GET /me sin cookie type"
expect_body_contains '"title":' "GET /me sin cookie title"
echo "OK: GET /api/me (sin cookie) -> 401 problem+json AUTH_REQUIRED"

# 4) Login con contraseña incorrecta -> 401 INVALID_CREDENTIALS sin Set-Cookie
wrong_payload="$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "contrasena-incorrecta-123")"
status="$(curl -sS -o "${tmp}/body" -D "${tmp}/headers" -w '%{http_code}' \
  -H 'Content-Type: application/json' -X POST --data "${wrong_payload}" "${BASE_URL}/api/auth/login")"
expect_status "${status}" "401" "POST /api/auth/login (contraseña incorrecta)"
if grep -qi '^set-cookie:' "${tmp}/headers"; then
  fail "login fallido no debe emitir Set-Cookie"
fi
if ! grep -qi '^content-type: application/problem+json' "${tmp}/headers"; then
  fail "login fallido no devolvió application/problem+json"
fi
expect_body_contains '"code":"INVALID_CREDENTIALS"' "login fallido code"
echo "OK: POST /api/auth/login (contraseña incorrecta) -> 401 problem+json INVALID_CREDENTIALS sin Set-Cookie"

# 5) Logout -> 204, cookie expirada (Max-Age=0) y la cookie vieja queda inválida
status="$(curl -sS -o "${tmp}/body" -D "${tmp}/headers" -b "${tmp}/jar" -c "${tmp}/jar" -w '%{http_code}' \
  -X POST "${BASE_URL}/api/auth/logout")"
expect_status "${status}" "204" "POST /api/auth/logout"
expect_header_contains "Max-Age=0" "logout Set-Cookie Max-Age=0"
echo "OK: POST /api/auth/logout -> 204 + Set-Cookie Max-Age=0"

status="$(curl -sS -o "${tmp}/body" -D "${tmp}/headers" -b "${tmp}/jar-old" -w '%{http_code}' "${BASE_URL}/api/me")"
expect_status "${status}" "401" "GET /api/me con cookie revocada"
expect_body_contains '"code":"AUTH_REQUIRED"' "GET /me cookie revocada code"
echo "OK: GET /api/me (cookie vieja tras logout) -> 401 AUTH_REQUIRED"
