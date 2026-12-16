#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8080}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@example.com}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-admin-dev-password}"

tmp="$(mktemp -d)"
cleanup() {
  rm -f "${tmp}"/* 2>/dev/null || true
  rmdir "${tmp}" 2>/dev/null || true
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# call METHOD PATH JAR DATA EXPECTED LABEL -> deja STATUS y BODY
call() {
  local method="$1" path="$2" jar="$3" data="$4" expected="$5" label="$6"
  local args=(-sS -o "${tmp}/body" -D "${tmp}/headers" -w '%{http_code}' -X "${method}")
  if [ -n "${jar}" ]; then args+=(-b "${jar}" -c "${jar}"); fi
  if [ -n "${data}" ]; then args+=(-H 'Content-Type: application/json' --data "${data}"); fi
  STATUS="$(curl "${args[@]}" "${BASE_URL}${path}")"
  BODY="$(cat "${tmp}/body")"
  if [ "${STATUS}" != "${expected}" ]; then
    echo "FAIL: ${label}: HTTP ${STATUS}, se esperaba ${expected}" >&2
    echo "${BODY}" >&2
    exit 1
  fi
}

expect_body() { # needle label
  case "${BODY}" in
    *"$1"*) ;;
    *) fail "$2: falta '$1' en ${BODY}" ;;
  esac
}

expect_problem_type() { # label
  if ! grep -qi '^content-type: application/problem+json' "${tmp}/headers"; then
    fail "$1: no devolvió application/problem+json"
  fi
}

json_id() {
  printf '%s' "${BODY}" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p'
}

RUN_ID="$(date +%s)-$$"
TEAM_NAME="Equipo Smoke ${RUN_ID}"
TEAM_NAME_UPPER="$(printf '%s' "${TEAM_NAME}" | tr '[:lower:]' '[:upper:]')"
USER_EMAIL="smoke-${RUN_ID}@example.com"
USER_PASSWORD="SmokeUserPass123!"
A_EMAIL="smoke-a-${RUN_ID}@example.com"
A_PASSWORD="SmokePassA123!"
A_NEW_PASSWORD="SmokePassA456!"
B_EMAIL="smoke-b-${RUN_ID}@example.com"
B_PASSWORD="SmokePassB123!"

# 1) Login admin y su id
call POST /api/auth/login "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}")" 200 "login admin"
call GET /api/me "${tmp}/admin.jar" "" 200 "GET /api/me admin"
ADMIN_ID="$(json_id)"
[ -n "${ADMIN_ID}" ] || fail "no se pudo obtener el id del admin"
echo "OK: login admin (${ADMIN_EMAIL})"

# 2) Crear usuario normal y comprobar que /admin/* exige is_admin
call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${USER_EMAIL}" "${USER_PASSWORD}")" 201 "crear usuario normal"
expect_body "\"email\":\"${USER_EMAIL}\"" "usuario normal email"
expect_body '"isAdmin":false' "usuario normal isAdmin=false"
expect_body '"isActive":true' "usuario normal isActive=true"
USER_ID="$(json_id)"
[ -n "${USER_ID}" ] || fail "no se pudo obtener el id del usuario normal"

call POST /api/auth/login "${tmp}/user.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${USER_EMAIL}" "${USER_PASSWORD}")" 200 "login usuario normal"
call GET /api/admin/teams "${tmp}/user.jar" "" 403 "GET /admin/teams como no-admin"
expect_problem_type "GET /admin/teams no-admin"
expect_body '"code":"FORBIDDEN"' "GET /admin/teams no-admin code"
call GET /api/admin/teams "" "" 401 "GET /admin/teams sin sesion"
expect_body '"code":"AUTH_REQUIRED"' "GET /admin/teams sin sesion code"
echo "OK: /admin/* -> 403 FORBIDDEN para no-admin y 401 AUTH_REQUIRED sin sesión"

# 3) Equipos: alta, duplicado, tz inválida
call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "${TEAM_NAME}")" 201 "crear equipo"
expect_body "\"name\":\"${TEAM_NAME}\"" "equipo name"
expect_body '"timezone":"America/Mexico_City"' "equipo timezone"
expect_body 'Z"' "equipo createdAt en UTC Z"
TEAM_ID="$(json_id)"
[ -n "${TEAM_ID}" ] || fail "no se pudo obtener el id del equipo"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "${TEAM_NAME_UPPER}")" 409 "crear equipo duplicado"
expect_problem_type "equipo duplicado"
expect_body '"code":"TEAM_NAME_DUPLICATE"' "equipo duplicado code"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"Equipo TZ %s","timezone":"Mars/Olympus"}' "${RUN_ID}")" 422 "crear equipo tz inválida"
expect_problem_type "tz inválida"
expect_body '"code":"INVALID_TIMEZONE"' "tz inválida code"
echo "OK: POST /admin/teams -> 201; nombre repetido 409 TEAM_NAME_DUPLICATE; tz inválida 422 INVALID_TIMEZONE"

# 4) Crear usuarios A y B
call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${A_EMAIL}" "${A_PASSWORD}")" 201 "crear usuario A"
A_ID="$(json_id)"
[ -n "${A_ID}" ] || fail "no se pudo obtener el id de A"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${B_EMAIL}" "${B_PASSWORD}")" 201 "crear usuario B"
B_ID="$(json_id)"
[ -n "${B_ID}" ] || fail "no se pudo obtener el id de B"

echo "OK: usuarios A y B creados"

# 5) Leads: A principal, sin sucesor no se puede retirar, admin no elegible, B sucesor
call POST "/api/admin/teams/${TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${A_ID}")" 200 "asignar A como lead principal"
expect_body "\"userId\":\"${A_ID}\"" "asignar A userId"
expect_body '"role":"lead"' "asignar A role"
expect_body '"leadKind":"principal"' "asignar A leadKind principal"

call DELETE "/api/admin/teams/${TEAM_ID}/leads/${A_ID}" "${tmp}/admin.jar" "" 409 "retirar principal sin sucesor"
expect_problem_type "retirar principal sin sucesor"
expect_body '"code":"PRIMARY_LEAD_REQUIRED"' "retirar principal sin sucesor code"

call POST "/api/admin/teams/${TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${A_ID}")" 409 "segundo principal"
expect_body '"code":"PRIMARY_LEAD_ALREADY_ASSIGNED"' "segundo principal code"

call POST "/api/admin/teams/${TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${ADMIN_ID}")" 409 "asignar cuenta admin como lead"
expect_body '"code":"ADMIN_NOT_MEMBER"' "asignar admin como lead code"

call POST "/api/admin/teams/${TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"sucesor"}' "${B_ID}")" 200 "asignar B como sucesor"
expect_body '"role":"lead"' "asignar B role"
expect_body '"leadKind":"sucesor"' "asignar B leadKind sucesor"
echo "OK: leads -> A principal 200; sin sucesor 409 PRIMARY_LEAD_REQUIRED; segundo principal 409; admin 409 ADMIN_NOT_MEMBER; B sucesor 200"

# 6) Desactivar A (principal con sucesor B): relevo a B; sesiones revocadas; reset y reactivación de A
call POST /api/auth/login "${tmp}/a.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${A_EMAIL}" "${A_PASSWORD}")" 200 "login A (antes de desactivar)"
cp "${tmp}/a.jar" "${tmp}/a-old.jar"

call PATCH "/api/admin/users/${A_ID}" "${tmp}/admin.jar" '{"isActive":false}' 200 "desactivar A"
expect_body '"isActive":false' "desactivar A isActive=false"

call GET /api/me "${tmp}/a-old.jar" "" 401 "GET /me con sesión de A tras desactivar"
expect_body '"code":"AUTH_REQUIRED"' "sesión de A revocada code"

call POST /api/auth/login "${tmp}/a.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${A_EMAIL}" "${A_PASSWORD}")" 401 "login A desactivado"
expect_body '"code":"INVALID_CREDENTIALS"' "login A desactivado code"

call POST /api/auth/login "${tmp}/b.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${B_EMAIL}" "${B_PASSWORD}")" 200 "login B (ahora principal)"
call GET "/api/teams/${TEAM_ID}/sprints" "${tmp}/b.jar" "" 200 "B principal actúa como lead tras relevo"
call GET /api/me "${tmp}/b.jar" "" 200 "GET /me B tras relevo"
expect_body "\"teamId\":\"${TEAM_ID}\",\"teamName\":\"${TEAM_NAME}\",\"timezone\":\"America/Mexico_City\",\"role\":\"lead\"" "B es lead del equipo tras relevo"

call POST "/api/admin/users/${A_ID}/password-reset" "${tmp}/admin.jar" \
  "$(printf '{"newPassword":"%s"}' "${A_NEW_PASSWORD}")" 204 "reset contraseña A"

call PATCH "/api/admin/users/${A_ID}" "${tmp}/admin.jar" '{"isActive":true}' 200 "reactivar A"
expect_body '"isActive":true' "reactivar A isActive=true"

call POST /api/auth/login "${tmp}/a.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${A_EMAIL}" "${A_PASSWORD}")" 401 "login A con contraseña vieja"
expect_body '"code":"INVALID_CREDENTIALS"' "login A contraseña vieja code"

call POST /api/auth/login "${tmp}/a.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${A_EMAIL}" "${A_NEW_PASSWORD}")" 200 "login A con contraseña nueva"
expect_body "\"email\":\"${A_EMAIL}\"" "login A nueva email"
expect_body '"memberships":[]' "A ya no pertenece al equipo tras el relevo"
call GET "/api/teams/${TEAM_ID}/sprints" "${tmp}/a.jar" "" 404 "A (sin membresía) ya no actúa como lead"
echo "OK: desactivar A -> relevo a B (principal); sesión de A revocada 401, login 401; reset + reactivar A -> login 200 sin el equipo"

# 7) Listado y detalle de usuarios + auto-desactivación
call GET /api/admin/users "${tmp}/admin.jar" "" 200 "GET /admin/users"
expect_body "\"email\":\"${USER_EMAIL}\"" "GET /admin/users contiene usuario normal"
expect_body "\"email\":\"${A_EMAIL}\"" "GET /admin/users contiene A"
expect_body "\"email\":\"${B_EMAIL}\"" "GET /admin/users contiene B"
expect_body '"isAdmin":false' "GET /admin/users isAdmin=false"

call GET "/api/admin/users/${B_ID}" "${tmp}/admin.jar" "" 200 "GET /admin/users/B"
expect_body "\"email\":\"${B_EMAIL}\"" "GET /admin/users/B email"

call PATCH "/api/admin/users/${ADMIN_ID}" "${tmp}/admin.jar" '{"isActive":false}' 409 "auto-desactivación del admin"
expect_body '"code":"CANNOT_DEACTIVATE_SELF"' "auto-desactivación code"

call PATCH "/api/admin/users/00000000-0000-4000-8000-ffffffffffff" "${tmp}/admin.jar" '{"isActive":false}' 404 "PATCH usuario inexistente"
expect_body '"code":"NOT_FOUND"' "PATCH usuario inexistente code"
echo "OK: GET /admin/users y detalle; PATCH propio admin 409 CANNOT_DEACTIVATE_SELF; usuario inexistente 404 NOT_FOUND"

echo "SMOKE ADMIN: todo OK"
