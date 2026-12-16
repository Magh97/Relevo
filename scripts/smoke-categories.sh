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

# call METHOD PATH JAR DATA EXPECTED LABEL -> deja STATUS, BODY y ${tmp}/headers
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

reject_body() { # needle label
  case "${BODY}" in
    *"$1"*) fail "$2: no debería aparecer '$1' en ${BODY}" ;;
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

json_category_id() {
  printf '%s' "${BODY}" | sed -n 's/.*"categoryId":"\([^"]*\)".*/\1/p'
}

invite_token_from_body() {
  local url
  url="$(printf '%s' "${BODY}" | sed -n 's/.*"inviteUrl":"\([^"]*\)".*/\1/p')"
  printf '%s' "${url##*/}"
}

json_item_count() {
  printf '%s' "${BODY}" | grep -o '"id":"' | wc -l | tr -d ' '
}

RUN_ID="$(date +%s)-$$"
MEETING="Meeting-${RUN_ID}"
MEETING_LOWER="$(printf '%s' "${MEETING}" | tr '[:upper:]' '[:lower:]')"
REUNION="Reunion-${RUN_ID}"
REUNION_LOWER="$(printf '%s' "${REUNION}" | tr '[:upper:]' '[:lower:]')"
DESARROLLO="Desarrollo-${RUN_ID}"
VENTAS="Ventas-${RUN_ID}"
VENTAS_LOWER="$(printf '%s' "${VENTAS}" | tr '[:upper:]' '[:lower:]')"
VENTAS_RENAMED="VentasEquipo-${RUN_ID}"
SOPORTE="Soporte-${RUN_ID}"
OTRA="Otra-${RUN_ID}"
EXTRA="Extra-${RUN_ID}"
LEAD_EMAIL="cat-lead-${RUN_ID}@example.com"
LEAD_PASSWORD="CatLeadPass123!"
MEMBER_EMAIL="cat-member-${RUN_ID}@example.com"
MEMBER_PASSWORD="CatMemberPass123!"
MEMBER2_EMAIL="cat-member2-${RUN_ID}@example.com"
MEMBER2_PASSWORD="CatMember2Pass123!"
OTHERLEAD_EMAIL="cat-otherlead-${RUN_ID}@example.com"
OTHERLEAD_PASSWORD="CatOtherLeadPass123!"

# 0) Setup: admin globales y equipo/usuarios
call POST /api/auth/login "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}")" 200 "login admin"

call POST /api/admin/categories "${tmp}/admin.jar" \
  "$(printf '{"name":"%s"}' "${MEETING}")" 201 "crear global Meeting"
expect_body '"scope":"global"' "Meeting scope"
expect_body '"teamId":null' "Meeting teamId null"
expect_body '"isActive":true' "Meeting isActive true"
expect_body "\"name\":\"${MEETING}\"" "Meeting name"
G_MEETING_ID="$(json_id)"

call POST /api/admin/categories "${tmp}/admin.jar" \
  "$(printf '{"name":"%s"}' "${DESARROLLO}")" 201 "crear global Desarrollo"
G_DES_ID="$(json_id)"

call POST /api/admin/categories "${tmp}/admin.jar" \
  "$(printf '{"name":"%s"}' "${MEETING_LOWER}")" 409 "global duplicada case-insensitive"
expect_problem_type "global duplicada"
expect_body '"code":"CATEGORY_NAME_DUPLICATE"' "global duplicada code"

call PATCH "/api/admin/categories/${G_MEETING_ID}" "${tmp}/admin.jar" \
  "$(printf '{"name":"%s"}' "${REUNION}")" 200 "renombrar global Meeting"
expect_body "\"name\":\"${REUNION}\"" "global renombrada name"
expect_body "\"id\":\"${G_MEETING_ID}\"" "global renombrada id"
expect_body '"scope":"global"' "global renombrada scope"

call PATCH "/api/admin/categories/${G_DES_ID}" "${tmp}/admin.jar" '{"isActive":false}' 200 "desactivar global Desarrollo"
expect_body '"isActive":false' "Desarrollo isActive false"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"Equipo Cat %s","timezone":"America/Mexico_City"}' "${RUN_ID}")" 201 "crear equipo"
TEAM_ID="$(json_id)"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 201 "crear lead"
LEAD_ID="$(json_id)"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${MEMBER_EMAIL}" "${MEMBER_PASSWORD}")" 201 "crear member"
MEMBER_ID="$(json_id)"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${MEMBER2_EMAIL}" "${MEMBER2_PASSWORD}")" 201 "crear member2"
MEMBER2_ID="$(json_id)"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${OTHERLEAD_EMAIL}" "${OTHERLEAD_PASSWORD}")" 201 "crear otherlead"
OTHERLEAD_ID="$(json_id)"

call POST "/api/admin/teams/${TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${LEAD_ID}")" 200 "asignar lead"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"Equipo Cat Otro %s","timezone":"America/Mexico_City"}' "${RUN_ID}")" 201 "crear equipo 2"
OTHER_TEAM_ID="$(json_id)"
call POST "/api/admin/teams/${OTHER_TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${OTHERLEAD_ID}")" 200 "asignar otherlead"

call POST /api/auth/login "${tmp}/lead.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 200 "login lead"
call POST /api/auth/login "${tmp}/member.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${MEMBER_EMAIL}" "${MEMBER_PASSWORD}")" 200 "login member"
call POST /api/auth/login "${tmp}/member2.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${MEMBER2_EMAIL}" "${MEMBER2_PASSWORD}")" 200 "login member2"
call POST /api/auth/login "${tmp}/otherlead.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${OTHERLEAD_EMAIL}" "${OTHERLEAD_PASSWORD}")" 200 "login otherlead"

call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${MEMBER_EMAIL}")" 201 "invitar member"
MEMBER_TOKEN="$(invite_token_from_body)"
call POST "/api/invitations/${MEMBER_TOKEN}/accept" "${tmp}/member.jar" '{}' 200 "member acepta invitación"

call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${MEMBER2_EMAIL}")" 201 "invitar member2"
MEMBER2_TOKEN="$(invite_token_from_body)"
call POST "/api/invitations/${MEMBER2_TOKEN}/accept" "${tmp}/member2.jar" '{}' 200 "member2 acepta invitación"
echo "OK: setup globales (Meeting→Reunion, Desarrollo inactiva), equipo, lead y members"

# 1) GET categorías: lead ve todas; member sólo disponibles (ninguna aún)
call GET "/api/teams/${TEAM_ID}/categories" "${tmp}/lead.jar" "" 200 "lead lista categorías"
expect_body "\"name\":\"${REUNION}\",\"isActive\":true,\"activated\":false,\"available\":false" "lead ve Reunion sin activar"
expect_body "\"name\":\"${DESARROLLO}\",\"isActive\":false,\"activated\":false,\"available\":false" "lead ve Desarrollo inactiva"

call GET "/api/teams/${TEAM_ID}/categories" "${tmp}/member.jar" "" 200 "member lista categorías vacía"
[ "${BODY}" = "[]" ] || fail "member debería ver [] inicialmente, vio ${BODY}"
echo "OK: lead ve globales con activated=false; member ve []"

# 2) Activar Reunion (global activa) y verificar opt-in
call PUT "/api/teams/${TEAM_ID}/global-categories/${G_MEETING_ID}" "${tmp}/lead.jar" "" 200 "activar Reunion"
expect_body "\"name\":\"${REUNION}\"" "activar Reunion name"
expect_body '"scope":"global"' "activar Reunion scope"
expect_body '"teamId":null' "activar Reunion teamId null"
expect_body '"isActive":true,"activated":true,"available":true' "activar Reunion flags"

call GET "/api/teams/${TEAM_ID}/categories" "${tmp}/member.jar" "" 200 "member lista con Reunion"
[ "$(json_item_count)" = "1" ] || fail "member debería ver 1 categoría, vio ${BODY}"
expect_body "\"name\":\"${REUNION}\"" "member ve Reunion"
reject_body "${DESARROLLO}" "member no ve Desarrollo"
echo "OK: PUT activa Reunion -> activated=true available=true; member ahora ve sólo Reunion"

# 3) Categoría de equipo: crear, duplicados contra propia e inactiva, duplicado contra global disponible
call POST "/api/teams/${TEAM_ID}/categories" "${tmp}/lead.jar" \
  "$(printf '{"name":"%s"}' "${VENTAS}")" 201 "crear categoría de equipo Ventas"
expect_body "\"name\":\"${VENTAS}\"" "Ventas name"
expect_body '"scope":"team"' "Ventas scope"
expect_body "\"teamId\":\"${TEAM_ID}\"" "Ventas teamId"
expect_body '"isActive":true' "Ventas isActive"
VENTAS_ID="$(json_id)"

call POST "/api/teams/${TEAM_ID}/categories" "${tmp}/lead.jar" \
  "$(printf '{"name":"%s"}' "${VENTAS_LOWER}")" 409 "duplicado categoría de equipo"
expect_problem_type "duplicado equipo"
expect_body '"code":"CATEGORY_NAME_DUPLICATE"' "duplicado equipo code"

call POST "/api/teams/${TEAM_ID}/categories" "${tmp}/lead.jar" \
  "$(printf '{"name":"%s"}' "${REUNION_LOWER}")" 409 "duplicado contra global disponible"
expect_body '"code":"CATEGORY_NAME_DUPLICATE"' "duplicado global code"
echo "OK: POST categoría de equipo 201; duplicado propio y contra global disponible -> 409"

# 4) Activar global inactiva Desarrollo: 200 available=false y no aparece al member
call PUT "/api/teams/${TEAM_ID}/global-categories/${G_DES_ID}" "${tmp}/lead.jar" "" 200 "activar Desarrollo inactiva"
expect_body '"name":"'"${DESARROLLO}"'"' "activar Desarrollo name"
expect_body '"isActive":false,"activated":true,"available":false' "activar Desarrollo flags"

call GET "/api/teams/${TEAM_ID}/categories" "${tmp}/member.jar" "" 200 "member lista tras activar inactiva"
[ "$(json_item_count)" = "2" ] || fail "member debería ver 2 categorías (Reunion, Ventas), vio ${BODY}"
reject_body "${DESARROLLO}" "member no ve Desarrollo inactiva"
echo "OK: PUT activa global inactiva -> activated=true available=false; no aparece al member"

# 5) PATCH categoría de equipo: renombrar, duplicado, global vía endpoint de equipo -> 404
call PATCH "/api/teams/${TEAM_ID}/categories/${VENTAS_ID}" "${tmp}/lead.jar" \
  "$(printf '{"name":"%s"}' "${VENTAS_RENAMED}")" 200 "renombrar categoría de equipo"
expect_body "\"name\":\"${VENTAS_RENAMED}\"" "renombrada name"
expect_body '"scope":"team"' "renombrada scope"
expect_body "\"teamId\":\"${TEAM_ID}\"" "renombrada teamId"

call PATCH "/api/teams/${TEAM_ID}/categories/${VENTAS_ID}" "${tmp}/lead.jar" \
  "$(printf '{"name":"%s"}' "${REUNION_LOWER}")" 409 "renombrar a global disponible"
expect_body '"code":"CATEGORY_NAME_DUPLICATE"' "renombrar duplicado code"

call PATCH "/api/teams/${TEAM_ID}/categories/${G_MEETING_ID}" "${tmp}/lead.jar" \
  "$(printf '{"name":"GlobalPorEquipo-%s"}' "${RUN_ID}")" 404 "PATCH global vía endpoint equipo"
expect_body '"code":"NOT_FOUND"' "PATCH global vía equipo code"
echo "OK: PATCH categoría de equipo 200; duplicado 409; global por endpoint de equipo 404"

# 6) Solicitudes
call POST "/api/teams/${TEAM_ID}/category-requests" "${tmp}/member.jar" \
  "$(printf '{"name":"%s","reason":"Lo necesitamos"}' "${SOPORTE}")" 201 "member crea solicitud Soporte"
expect_body "\"name\":\"${SOPORTE}\"" "solicitud Soporte name"
expect_body '"status":"pending"' "solicitud Soporte pending"
expect_body "\"requestedBy\":\"${MEMBER_ID}\"" "solicitud Soporte requestedBy"
expect_body '"reason":"Lo necesitamos"' "solicitud Soporte reason"
expect_body '"resolvedBy":null' "solicitud Soporte resolvedBy null"
expect_body '"categoryId":null' "solicitud Soporte categoryId null"
REQ_SOPORTE_ID="$(json_id)"

call POST "/api/teams/${TEAM_ID}/category-requests" "${tmp}/member.jar" \
  "$(printf '{"name":"%s"}' "${VENTAS_RENAMED}")" 409 "solicitud duplicada de disponible"
expect_body '"code":"CATEGORY_NAME_DUPLICATE"' "solicitud duplicada code"

call POST "/api/teams/${TEAM_ID}/category-requests" "${tmp}/lead.jar" \
  "$(printf '{"name":"LeadNoPuede-%s"}' "${RUN_ID}")" 403 "lead crea solicitud"
expect_problem_type "lead crea solicitud"
expect_body '"code":"FORBIDDEN"' "lead crea solicitud code"

call GET "/api/teams/${TEAM_ID}/category-requests" "${tmp}/member.jar" "" 200 "member lista solicitudes"
expect_body "\"name\":\"${SOPORTE}\"" "member ve su solicitud"
[ "$(json_item_count)" = "1" ] || fail "member debería ver 1 solicitud, vio ${BODY}"

call GET "/api/teams/${TEAM_ID}/category-requests" "${tmp}/lead.jar" "" 200 "lead lista solicitudes"
expect_body "\"name\":\"${SOPORTE}\"" "lead ve solicitud"

call POST "/api/teams/${TEAM_ID}/category-requests/${REQ_SOPORTE_ID}/approve" "${tmp}/member.jar" "" 403 "member intenta aprobar"
expect_problem_type "member approve"
expect_body '"code":"FORBIDDEN"' "member approve code"

call POST "/api/teams/${TEAM_ID}/category-requests/${REQ_SOPORTE_ID}/approve" "${tmp}/lead.jar" "" 200 "lead aprueba Soporte"
expect_body '"status":"approved"' "Soporte approved"
expect_body "\"resolvedBy\":\"${LEAD_ID}\"" "Soporte resolvedBy"
expect_body '"resolvedAt":"20' "Soporte resolvedAt"
NEW_CAT_ID="$(json_category_id)"
[ -n "${NEW_CAT_ID}" ] || fail "approved sin categoryId"

call POST "/api/teams/${TEAM_ID}/category-requests/${REQ_SOPORTE_ID}/approve" "${tmp}/lead.jar" "" 409 "re-approve Soporte"
expect_body '"code":"REQUEST_NOT_PENDING"' "re-approve code"

call POST "/api/teams/${TEAM_ID}/category-requests" "${tmp}/member.jar" \
  "$(printf '{"name":"%s"}' "${SOPORTE}")" 409 "solicitud de categoría ya disponible"
expect_body '"code":"CATEGORY_NAME_DUPLICATE"' "Soporte ya disponible code"
echo "OK: solicitud member 201 (lead 403); approve lead 200 con categoryId; re-approve 409; duplicado ya disponible 409"

# 7) Approve con duplicado: lead crea 'Otra' antes de aprobar la solicitud -> 409 y sigue pending
call POST "/api/teams/${TEAM_ID}/category-requests" "${tmp}/member.jar" \
  "$(printf '{"name":"%s"}' "${OTRA}")" 201 "member crea solicitud Otra"
REQ_OTRA_ID="$(json_id)"

call POST "/api/teams/${TEAM_ID}/categories" "${tmp}/lead.jar" \
  "$(printf '{"name":"%s"}' "${OTRA}")" 201 "lead crea Otra directa"

call POST "/api/teams/${TEAM_ID}/category-requests/${REQ_OTRA_ID}/approve" "${tmp}/lead.jar" "" 409 "approve con duplicado"
expect_problem_type "approve duplicado"
expect_body '"code":"CATEGORY_NAME_DUPLICATE"' "approve duplicado code"

call GET "/api/teams/${TEAM_ID}/category-requests" "${tmp}/lead.jar" "" 200 "lead lista tras approve fallido"
expect_body "\"name\":\"${OTRA}\",\"reason\":null,\"status\":\"pending\"" "Otra sigue pending"

call POST "/api/teams/${TEAM_ID}/category-requests/${REQ_OTRA_ID}/reject" "${tmp}/lead.jar" "" 200 "lead rechaza Otra"
expect_body '"status":"rejected"' "Otra rejected"
expect_body '"categoryId":null' "Otra rejected categoryId null"
expect_body "\"resolvedBy\":\"${LEAD_ID}\"" "Otra rejected resolvedBy"

call POST "/api/teams/${TEAM_ID}/category-requests/${REQ_OTRA_ID}/reject" "${tmp}/lead.jar" "" 409 "re-reject Otra"
expect_body '"code":"REQUEST_NOT_PENDING"' "re-reject code"
echo "OK: approve con duplicado -> 409 CATEGORY_NAME_DUPLICATE y sigue pending; reject 200; re-reject 409"

# 8) Member sólo ve las suyas; lead ve todas (member2 crea Extra)
call POST "/api/teams/${TEAM_ID}/category-requests" "${tmp}/member2.jar" \
  "$(printf '{"name":"%s"}' "${EXTRA}")" 201 "member2 crea solicitud Extra"

call GET "/api/teams/${TEAM_ID}/category-requests" "${tmp}/member.jar" "" 200 "member1 lista solicitudes"
reject_body "${EXTRA}" "member1 no ve Extra"
expect_body "\"name\":\"${SOPORTE}\"" "member1 ve Soporte"
[ "$(json_item_count)" = "2" ] || fail "member1 debería ver 2 solicitudes, vio ${BODY}"

call GET "/api/teams/${TEAM_ID}/category-requests" "${tmp}/lead.jar" "" 200 "lead lista todas"
expect_body "\"name\":\"${EXTRA}\"" "lead ve Extra"
expect_body "\"requestedBy\":\"${MEMBER2_ID}\"" "Extra requestedBy member2"
[ "$(json_item_count)" = "3" ] || fail "lead debería ver 3 solicitudes, vio ${BODY}"
echo "OK: member ve sólo sus solicitudes; lead ve todas las del equipo"

# 9) DELETE activación Reunion -> 204; repetir 404; member ya no la ve; admin desactiva Reunion
call DELETE "/api/teams/${TEAM_ID}/global-categories/${G_MEETING_ID}" "${tmp}/lead.jar" "" 204 "desactivar activación Reunion"
call DELETE "/api/teams/${TEAM_ID}/global-categories/${G_MEETING_ID}" "${tmp}/lead.jar" "" 404 "repetir DELETE activación"
expect_body '"code":"NOT_FOUND"' "DELETE repetido code"

call GET "/api/teams/${TEAM_ID}/categories" "${tmp}/member.jar" "" 200 "member lista sin Reunion"
reject_body "${REUNION}" "member ya no ve Reunion"
reject_body "${DESARROLLO}" "member sigue sin ver Desarrollo"

call PATCH "/api/admin/categories/${G_MEETING_ID}" "${tmp}/admin.jar" '{"isActive":false}' 200 "admin desactiva Reunion"
expect_body '"isActive":false' "Reunion isActive false"
echo "OK: DELETE activación 204 (repetir 404); member deja de ver Reunion; admin la desactiva"

# 10) Permisos admin y lead ajeno
call GET /api/admin/categories "${tmp}/lead.jar" "" 403 "lead en /admin/categories"
expect_problem_type "lead admin categories"
expect_body '"code":"FORBIDDEN"' "lead admin categories code"
call GET /api/admin/categories "" "" 401 "sin sesión en /admin/categories"
expect_body '"code":"AUTH_REQUIRED"' "sin sesión admin categories code"
call POST /api/admin/categories "${tmp}/member.jar" \
  "$(printf '{"name":"NoAdmin-%s"}' "${RUN_ID}")" 403 "member crea global"
expect_body '"code":"FORBIDDEN"' "member crea global code"

call GET "/api/teams/${TEAM_ID}/categories" "${tmp}/otherlead.jar" "" 404 "lead ajeno lista categorías"
expect_body '"code":"NOT_FOUND"' "lead ajeno categorías code"
call GET "/api/teams/${TEAM_ID}/category-requests" "${tmp}/otherlead.jar" "" 404 "lead ajeno lista solicitudes"
expect_body '"code":"NOT_FOUND"' "lead ajeno solicitudes code"
call GET "/api/teams/${TEAM_ID}/categories" "" "" 401 "sin sesión lista categorías"
expect_body '"code":"AUTH_REQUIRED"' "sin sesión categorías code"
echo "OK: /admin/categories no-admin 403 y sin sesión 401; lead ajeno 404; sin sesión 401"

# 11) Auditoría de category_request y team_category_activation
call GET "/api/audit?entity=category_request&teamId=${TEAM_ID}&pageSize=100" "${tmp}/admin.jar" "" 200 "audit category_request"
expect_body '"total":5' "audit requests total"
expect_body "\"actorEmail\":\"${MEMBER_EMAIL}\"" "audit requests actor member"
expect_body "\"actorEmail\":\"${LEAD_EMAIL}\"" "audit requests actor lead"
expect_body '"action":"create"' "audit requests create"
expect_body '"action":"update"' "audit requests update"
expect_body '"status":"approved"' "audit requests approved"
expect_body '"status":"rejected"' "audit requests rejected"
reject_body '$argon2' "audit requests sin argon"
reject_body 'token_hash' "audit requests sin token_hash"
reject_body 'password_hash' "audit requests sin password_hash"
reject_body 'session_id' "audit requests sin session_id"

call GET "/api/audit?entity=team_category_activation&teamId=${TEAM_ID}&pageSize=100" "${tmp}/admin.jar" "" 200 "audit activations"
expect_body '"total":3' "audit activations total"
expect_body "\"actorEmail\":\"${LEAD_EMAIL}\"" "audit activations actor lead"
expect_body '"action":"create"' "audit activations create"
expect_body '"action":"delete"' "audit activations delete"
reject_body '$argon2' "audit activations sin argon"
reject_body 'password_hash' "audit activations sin password_hash"
echo "OK: auditoría category_request (5 filas) y team_category_activation (3 filas) con actorEmail y sin secretos"

echo "SMOKE CATEGORIES: todo OK"
