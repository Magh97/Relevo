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

expect_total() { # expected label
  local total
  total="$(printf '%s' "${BODY}" | sed -n 's/.*"total":\([0-9][0-9]*\).*/\1/p')"
  if [ "${total}" != "$1" ]; then
    fail "$2: total=${total}, se esperaba $1; body=${BODY}"
  fi
}

json_id() {
  printf '%s' "${BODY}" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p'
}

invite_token_from_body() {
  local url
  url="$(printf '%s' "${BODY}" | sed -n 's/.*"inviteUrl":"\([^"]*\)".*/\1/p')"
  printf '%s' "${url##*/}"
}

RUN_ID="$(date +%s)-$$"
TEAM_NAME="Equipo Audit ${RUN_ID}"
LEAD_EMAIL="audit-lead-${RUN_ID}@example.com"
LEAD_PASSWORD="AuditLeadPass123!"
LEAD_NEW_PASSWORD="AuditLeadPass456!"
REVOKED_EMAIL="audit-revoked-${RUN_ID}@example.com"
MEMBER_EMAIL="audit-member-${RUN_ID}@example.com"
MEMBER_PASSWORD="AuditMemberPass123!"
BEFORE_TS="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# 0) Login admin
call POST /api/auth/login "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}")" 200 "login admin"
call GET /api/me "${tmp}/admin.jar" "" 200 "GET /api/me admin"
ADMIN_ID="$(json_id)"

# 1) Secuencia auditada: equipo -> PATCH tz -> usuario -> lead -> invitar -> revocar -> reset -> member -> retirar
call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "${TEAM_NAME}")" 201 "crear equipo"
TEAM_ID="$(json_id)"

call PATCH "/api/admin/teams/${TEAM_ID}" "${tmp}/admin.jar" '{"timezone":"America/New_York"}' 200 "PATCH timezone equipo"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 201 "crear usuario lead"
LEAD_ID="$(json_id)"

call POST "/api/admin/teams/${TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${LEAD_ID}")" 200 "asignar lead"

call POST /api/auth/login "${tmp}/lead.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 200 "login lead"

call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${REVOKED_EMAIL}")" 201 "invitar email a revocar"
REVOKED_INV_ID="$(json_id)"
TOKEN_REVOKED="$(invite_token_from_body)"

call DELETE "/api/teams/${TEAM_ID}/invitations/${REVOKED_INV_ID}" "${tmp}/lead.jar" "" 204 "revocar invitación"

call POST "/api/admin/users/${LEAD_ID}/password-reset" "${tmp}/admin.jar" \
  "$(printf '{"newPassword":"%s"}' "${LEAD_NEW_PASSWORD}")" 204 "password-reset lead"

call POST /api/auth/login "${tmp}/lead.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_NEW_PASSWORD}")" 200 "login lead con nueva contraseña"

call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${MEMBER_EMAIL}")" 201 "invitar member"
MEMBER_INV_ID="$(json_id)"
TOKEN_MEMBER="$(invite_token_from_body)"

call POST "/api/invitations/${TOKEN_MEMBER}/accept" "${tmp}/member.jar" \
  "$(printf '{"password":"%s"}' "${MEMBER_PASSWORD}")" 200 "accept invitación member"
MEMBER_ID="$(json_id)"

call DELETE "/api/teams/${TEAM_ID}/members/${MEMBER_ID}" "${tmp}/lead.jar" "" 204 "retirar member"
echo "OK: secuencia auditada ejecutada (equipo, PATCH tz, usuario, lead, invitar, revocar, reset, accept, retirar)"

# 2) Control de acceso a GET /audit
call GET /api/audit "" "" 401 "GET /audit sin sesión"
expect_problem_type "GET /audit sin sesión"
expect_body '"code":"AUTH_REQUIRED"' "GET /audit sin sesión code"

call GET /api/audit "${tmp}/member.jar" "" 403 "GET /audit usuario normal"
expect_problem_type "GET /audit usuario normal"
expect_body '"code":"FORBIDDEN"' "GET /audit usuario normal code"

call GET /api/audit "${tmp}/lead.jar" "" 403 "GET /audit lead"
expect_problem_type "GET /audit lead"
expect_body '"code":"FORBIDDEN"' "GET /audit lead code"

# 3) Validaciones 422
call GET "/api/audit?entity=NOPE" "${tmp}/admin.jar" "" 422 "GET /audit entity inválida"
expect_problem_type "entity inválida"
expect_body '"code":"VALIDATION_ERROR"' "entity inválida code"

call GET "/api/audit?pageSize=999" "${tmp}/admin.jar" "" 422 "GET /audit pageSize 999"
expect_body '"code":"VALIDATION_ERROR"' "pageSize 999 code"

call GET "/api/audit?from=2026-01-01T00:00:00" "${tmp}/admin.jar" "" 422 "GET /audit from sin offset"
expect_body '"code":"VALIDATION_ERROR"' "from sin offset code"

call GET "/api/audit?page=0" "${tmp}/admin.jar" "" 422 "GET /audit page 0"
expect_body '"code":"VALIDATION_ERROR"' "page 0 code"
echo "OK: GET /audit -> 401 sin sesión, 403 member/lead, 422 entity/pageSize/from/page inválidos"

# 4) Filtro entity + entityId (team): create + update con before→after
call GET "/api/audit?entity=team&entityId=${TEAM_ID}" "${tmp}/admin.jar" "" 200 "audit team"
expect_total 2 "audit team total"
expect_body "\"actorEmail\":\"${ADMIN_EMAIL}\"" "audit team actorEmail admin"
expect_body '"actorKind":"user"' "audit team actorKind"
expect_body '"occurredAt":"' "audit team occurredAt"
expect_body 'Z"' "audit team occurredAt UTC Z"
expect_body "\"before\":null,\"after\":{\"name\":\"${TEAM_NAME}\",\"timezone\":\"America/Mexico_City\"}" "audit team create"
expect_body "\"before\":{\"name\":\"${TEAM_NAME}\",\"timezone\":\"America/Mexico_City\"},\"after\":{\"name\":\"${TEAM_NAME}\",\"timezone\":\"America/New_York\"}" "audit team update"
echo "OK: entity=team&entityId -> 2 filas (create/update) con actorEmail admin y before→after correctos"

# 5) Filtro entity=membership&teamId -> create lead (admin), create member (invitado), delete member (lead)
call GET "/api/audit?entity=membership&teamId=${TEAM_ID}" "${tmp}/admin.jar" "" 200 "audit membership"
expect_total 3 "audit membership total"
expect_body "\"teamId\":\"${TEAM_ID}\"" "audit membership teamId"
expect_body "\"userId\":\"${LEAD_ID}\"" "audit membership lead userId"
expect_body '"role":"lead"' "audit membership lead role"
expect_body "\"userId\":\"${MEMBER_ID}\"" "audit membership member userId"
expect_body '"role":"member"' "audit membership member role"
expect_body '"action":"delete"' "audit membership delete"
expect_body '"before":{"role":"member","teamId":"'"${TEAM_ID}"'","userId":"'"${MEMBER_ID}"'","leadKind":null},"after":null' "audit membership delete payload"
expect_body '"leadKind":"principal"' "audit membership leadKind principal"
expect_body "\"actorEmail\":\"${ADMIN_EMAIL}\"" "audit membership actor admin"
expect_body "\"actorEmail\":\"${LEAD_EMAIL}\"" "audit membership actor lead"
expect_body "\"actorEmail\":\"${MEMBER_EMAIL}\"" "audit membership actor member"
echo "OK: entity=membership&teamId -> 3 filas con actores admin/lead/invitado y delete member correcto"

# 6) Filtro entity=user&entityId: password-reset sin hashes y user create
call GET "/api/audit?entity=user&entityId=${LEAD_ID}" "${tmp}/admin.jar" "" 200 "audit user lead"
expect_total 2 "audit user lead total"
expect_body "\"before\":{},\"after\":{\"passwordChanged\":true}" "audit passwordChanged"
expect_body '"actorEmail":"'"${ADMIN_EMAIL}"'"' "audit user lead actor"
reject_body '$argon2' "audit user lead sin argon"
reject_body 'password_hash' "audit user lead sin password_hash"
reject_body 'passwordHash' "audit user lead sin passwordHash"

call GET "/api/audit?entity=user&entityId=${MEMBER_ID}" "${tmp}/admin.jar" "" 200 "audit user member"
expect_total 1 "audit user member total"
expect_body "\"email\":\"${MEMBER_EMAIL}\",\"isAdmin\":false,\"isActive\":true" "audit user member after"
expect_body "\"actorEmail\":\"${MEMBER_EMAIL}\"" "audit user member actor es invitado"
echo "OK: entity=user -> passwordChanged sin hashes; user create del invitado con actorEmail del invitado"

# 7) Filtro entity=invitation&teamId: create/revoke (lead) y create/accept (invitado), sin tokens
call GET "/api/audit?entity=invitation&teamId=${TEAM_ID}" "${tmp}/admin.jar" "" 200 "audit invitation"
expect_total 4 "audit invitation total"
expect_body '"status":"pending"' "audit invitation pending"
expect_body '"status":"revoked"' "audit invitation revoked"
expect_body '"status":"accepted"' "audit invitation accepted"
expect_body '"revokedAt":"' "audit invitation revokedAt"
expect_body '"acceptedAt":"' "audit invitation acceptedAt"
expect_body "\"acceptedBy\":\"${MEMBER_ID}\"" "audit invitation acceptedBy"
expect_body "\"actorEmail\":\"${LEAD_EMAIL}\"" "audit invitation actor lead"
expect_body "\"actorEmail\":\"${MEMBER_EMAIL}\"" "audit invitation actor member"
reject_body "${TOKEN_REVOKED}" "audit invitation sin token revocado"
reject_body "${TOKEN_MEMBER}" "audit invitation sin token member"
reject_body 'token_hash' "audit invitation sin token_hash"
echo "OK: entity=invitation&teamId -> 4 filas pending/revoked/accepted con sellos y sin tokens"

# 8) teamId no aplica a entity=team (team_id null para team/user)
call GET "/api/audit?entity=team&teamId=${TEAM_ID}" "${tmp}/admin.jar" "" 200 "audit team por teamId"
expect_total 0 "audit team por teamId total"

# 9) Filtros actorId
call GET "/api/audit?actorId=${ADMIN_ID}&entity=team&entityId=${TEAM_ID}" "${tmp}/admin.jar" "" 200 "audit actor admin"
expect_total 2 "audit actor admin total"

call GET "/api/audit?actorId=${LEAD_ID}&entity=membership&teamId=${TEAM_ID}" "${tmp}/admin.jar" "" 200 "audit actor lead"
expect_total 1 "audit actor lead total"
expect_body '"action":"delete"' "audit actor lead delete"

call GET "/api/audit?actorId=${MEMBER_ID}&entity=user&entityId=${MEMBER_ID}" "${tmp}/admin.jar" "" 200 "audit actor member"
expect_total 1 "audit actor member total"
echo "OK: filtros actorId -> admin 2 filas, lead 1 (delete), invitado 1 (user create)"

# 10) Rango from/to (inclusivo/exclusivo, offset normalizado a UTC)
call GET "/api/audit?from=2000-01-01T00:00:00-06:00&to=2000-01-02T00:00:00Z&entity=team&entityId=${TEAM_ID}" \
  "${tmp}/admin.jar" "" 200 "audit rango vacío"
expect_total 0 "audit rango vacío total"

call GET "/api/audit?from=${BEFORE_TS}&entity=team&entityId=${TEAM_ID}" "${tmp}/admin.jar" "" 200 "audit rango desde antes"
expect_total 2 "audit rango desde antes total"

call GET "/api/audit?to=${BEFORE_TS}&entity=team&entityId=${TEAM_ID}" "${tmp}/admin.jar" "" 200 "audit rango to exclusivo"
expect_total 0 "audit rango to exclusivo total"

call GET "/api/audit?from=2099-01-01T00:00:00Z&entity=team&entityId=${TEAM_ID}" "${tmp}/admin.jar" "" 200 "audit rango futuro"
expect_total 0 "audit rango futuro total"
echo "OK: from/to con offset -> rango vacío 0, desde BEFORE_TS 2, to exclusivo 0, futuro 0"

# 11) Paginación: pageSize=1&page=2, total coherente y orden occurred_at DESC, id DESC
call GET "/api/audit?entity=team&entityId=${TEAM_ID}&pageSize=1&page=1" "${tmp}/admin.jar" "" 200 "audit page 1"
expect_total 2 "audit page 1 total"
expect_body '"page":1,"pageSize":1,"total":2' "audit page 1 meta"
PAGE1_ID="$(printf '%s' "${BODY}" | sed -n 's/.*"items":\[{"id":\([0-9][0-9]*\).*/\1/p')"
PAGE1_COUNT="$(printf '%s' "${BODY}" | grep -o '"action":"' | wc -l | tr -d ' ')"

call GET "/api/audit?entity=team&entityId=${TEAM_ID}&pageSize=1&page=2" "${tmp}/admin.jar" "" 200 "audit page 2"
expect_total 2 "audit page 2 total"
expect_body '"page":2,"pageSize":1,"total":2' "audit page 2 meta"
PAGE2_ID="$(printf '%s' "${BODY}" | sed -n 's/.*"items":\[{"id":\([0-9][0-9]*\).*/\1/p')"
[ "${PAGE1_COUNT}" = "1" ] || fail "pageSize=1 devolvió ${PAGE1_COUNT} items"
[ -n "${PAGE1_ID}" ] && [ -n "${PAGE2_ID}" ] || fail "no se pudieron extraer ids de paginación"
[ "${PAGE1_ID}" != "${PAGE2_ID}" ] || fail "page 1 y page 2 devolvieron el mismo id"
[ "${PAGE1_ID}" -gt "${PAGE2_ID}" ] || fail "orden esperado id DESC (${PAGE1_ID} <= ${PAGE2_ID})"
echo "OK: paginación pageSize=1 -> page1 id=${PAGE1_ID}, page2 id=${PAGE2_ID}, total=2 coherente, orden DESC"

# 12) Escaneo de secretos en el JSON completo del log
call GET "/api/audit?pageSize=200" "${tmp}/admin.jar" "" 200 "audit log completo"
reject_body '$argon2' "log completo sin \$argon2"
reject_body 'PLACEHOLDER_ARGON2ID' "log completo sin placeholder"
reject_body "${TOKEN_REVOKED}" "log completo sin token revocado"
reject_body "${TOKEN_MEMBER}" "log completo sin token member"
reject_body 'token_hash' "log completo sin token_hash"
reject_body 'password_hash' "log completo sin password_hash"
reject_body 'passwordHash' "log completo sin passwordHash"
reject_body 'session_id' "log completo sin session_id"
reject_body 'tablero_session' "log completo sin tablero_session"
echo "OK: JSON completo de /audit sin hashes, tokens ni campos sensibles"

echo "SMOKE AUDIT: todo OK"
