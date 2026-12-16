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

expect_header_contains() { # needle label
  if ! grep -qF -- "$1" "${tmp}/headers"; then
    fail "$2: falta '$1' en las cabeceras"
  fi
}

expect_no_set_cookie() { # label
  if grep -qi '^set-cookie:' "${tmp}/headers"; then
    fail "$1: no debería emitir Set-Cookie"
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

invite_url_from_body() {
  printf '%s' "${BODY}" | sed -n 's/.*"inviteUrl":"\([^"]*\)".*/\1/p'
}

RUN_ID="$(date +%s)-$$"
TEAM_NAME="Equipo Inv ${RUN_ID}"
OTHER_TEAM_NAME="Equipo Otro ${RUN_ID}"
LEAD_EMAIL="lead-${RUN_ID}@example.com"
LEAD_PASSWORD="LeadPass123!"
EXISTING_EMAIL="existing-${RUN_ID}@example.com"
EXISTING_PASSWORD="ExistingPass123!"
OTHERLEAD_EMAIL="otherlead-${RUN_ID}@example.com"
OTHERLEAD_PASSWORD="OtherLeadPass123!"
NEW_EMAIL="new-${RUN_ID}@example.com"
NEW_PASSWORD="NewInviteePass123!"
PENDING_EMAIL="pending-${RUN_ID}@example.com"

# 0) Login admin y crear equipo + usuarios + leads
call POST /api/auth/login "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}")" 200 "login admin"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "${TEAM_NAME}")" 201 "crear equipo"
TEAM_ID="$(json_id)"
[ -n "${TEAM_ID}" ] || fail "no se pudo obtener TEAM_ID"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "${OTHER_TEAM_NAME}")" 201 "crear equipo 2"
OTHER_TEAM_ID="$(json_id)"
[ -n "${OTHER_TEAM_ID}" ] || fail "no se pudo obtener OTHER_TEAM_ID"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 201 "crear lead"
LEAD_ID="$(json_id)"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${EXISTING_EMAIL}" "${EXISTING_PASSWORD}")" 201 "crear existing"
EXISTING_ID="$(json_id)"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${OTHERLEAD_EMAIL}" "${OTHERLEAD_PASSWORD}")" 201 "crear otherlead"
OTHERLEAD_ID="$(json_id)"

call POST "/api/admin/teams/${TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${LEAD_ID}")" 200 "asignar lead"
call POST "/api/admin/teams/${OTHER_TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${OTHERLEAD_ID}")" 200 "asignar otherlead"

call POST /api/auth/login "${tmp}/lead.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 200 "login lead"
call POST /api/auth/login "${tmp}/existing.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${EXISTING_EMAIL}" "${EXISTING_PASSWORD}")" 200 "login existing"
call POST /api/auth/login "${tmp}/otherlead.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${OTHERLEAD_EMAIL}" "${OTHERLEAD_PASSWORD}")" 200 "login otherlead"
echo "OK: setup admin (equipos, usuarios y leads)"

# 1) Lead invita email nuevo -> 201 inviteUrl; GET público; accept con contraseña
call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${NEW_EMAIL}")" 201 "invitar email nuevo"
expect_body "\"email\":\"${NEW_EMAIL}\"" "invitación email"
expect_body '"status":"pending"' "invitación status pending"
expect_body '"acceptedAt":null' "invitación acceptedAt null"
expect_body '"revokedAt":null' "invitación revokedAt null"
NEW_INV_ID="$(json_id)"
NEW_URL="$(invite_url_from_body)"
NEW_TOKEN="$(invite_token_from_body)"
[ -n "${NEW_INV_ID}" ] && [ -n "${NEW_TOKEN}" ] || fail "no se pudo extraer id/token de la invitación nueva"
case "${NEW_URL}" in
  "${BASE_URL}/invite/"*) ;;
  *) fail "inviteUrl inesperada: ${NEW_URL}" ;;
esac

call GET "/api/invitations/${NEW_TOKEN}" "" "" 200 "GET público invitación nueva"
expect_body "\"email\":\"${NEW_EMAIL}\"" "GET público email"
expect_body "\"teamName\":\"${TEAM_NAME}\"" "GET público teamName"
expect_body '"status":"pending"' "GET público pending"
expect_body '"accountExists":false' "GET público accountExists=false"
expect_body '"alreadyMember":false' "GET público alreadyMember=false"

call POST "/api/invitations/${NEW_TOKEN}/accept" "${tmp}/new.jar" \
  "$(printf '{"password":"%s"}' "${NEW_PASSWORD}")" 200 "accept invitación nueva"
expect_header_contains "Set-Cookie:" "accept nueva Set-Cookie"
expect_header_contains "tablero_session=" "accept nueva cookie"
expect_header_contains "HttpOnly" "accept nueva HttpOnly"
expect_header_contains "SameSite=Lax" "accept nueva SameSite=Lax"
expect_body "\"email\":\"${NEW_EMAIL}\"" "accept nueva email"
expect_body '"isAdmin":false' "accept nueva isAdmin=false"
expect_body "\"teamId\":\"${TEAM_ID}\"" "accept nueva membresía teamId"
expect_body '"role":"member"' "accept nueva rol member"
NEW_ID="$(json_id)"
[ -n "${NEW_ID}" ] || fail "no se pudo obtener id del usuario nuevo"

call GET /api/me "${tmp}/new.jar" "" 200 "GET /me usuario nuevo"
expect_body "\"teamId\":\"${TEAM_ID}\"" "GET /me usuario nuevo membresía"

call POST "/api/invitations/${NEW_TOKEN}/accept" "" '{}' 409 "re-accept invitación usada"
expect_problem_type "re-accept usada"
expect_body '"code":"INVITATION_USED"' "re-accept usada code"
echo "OK: Invitación nueva -> 201 con inviteUrl; GET público accountExists=false; accept 200 + Set-Cookie + member; re-accept 409 INVITATION_USED"

# 2) Duplicado pendiente, revocación y accept de revocada
call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${PENDING_EMAIL}")" 201 "invitar pendiente"
PENDING_INV_ID="$(json_id)"
PENDING_TOKEN="$(invite_token_from_body)"

call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${PENDING_EMAIL}")" 409 "invitar duplicado pendiente"
expect_problem_type "duplicado pendiente"
expect_body '"code":"INVITATION_PENDING"' "duplicado pendiente code"

call DELETE "/api/teams/${TEAM_ID}/invitations/${PENDING_INV_ID}" "${tmp}/lead.jar" "" 204 "revocar invitación pendiente"

call GET "/api/invitations/${PENDING_TOKEN}" "" "" 200 "GET público invitación revocada"
expect_body '"status":"revoked"' "GET público revoked"

call POST "/api/invitations/${PENDING_TOKEN}/accept" "" \
  '{"password":"CualquieraPass123!"}' 409 "accept invitación revocada"
expect_body '"code":"INVITATION_REVOKED"' "accept revocada code"

call DELETE "/api/teams/${TEAM_ID}/invitations/${PENDING_INV_ID}" "${tmp}/lead.jar" "" 409 "revocar invitación ya revocada"
expect_body '"code":"INVITATION_NOT_PENDING"' "revocar ya revocada code"
echo "OK: duplicado pendiente 409 INVITATION_PENDING; revocar 204; accept revocada 409 INVITATION_REVOKED; re-revocar 409 INVITATION_NOT_PENDING"

# 3) Invitar email existente: público accountExists=true; accept sin sesión 401; otro email 401; con login 200
call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${EXISTING_EMAIL}")" 201 "invitar email existente"
EXISTING_INV_ID="$(json_id)"
EXISTING_TOKEN="$(invite_token_from_body)"

call GET "/api/invitations/${EXISTING_TOKEN}" "" "" 200 "GET público invitación existente"
expect_body '"accountExists":true' "GET público existente accountExists=true"
expect_body '"alreadyMember":false' "GET público existente alreadyMember=false"

call POST "/api/invitations/${EXISTING_TOKEN}/accept" "" '{}' 401 "accept existente sin sesión"
expect_body '"code":"AUTH_REQUIRED"' "accept existente sin sesión code"

call POST "/api/invitations/${EXISTING_TOKEN}/accept" "${tmp}/lead.jar" '{}' 401 "accept existente con sesión de otro email"
expect_body '"code":"EMAIL_MISMATCH"' "accept existente otro email code"

call POST "/api/invitations/${EXISTING_TOKEN}/accept" "${tmp}/existing.jar" '{}' 200 "accept existente con su sesión"
expect_no_set_cookie "accept existente"
expect_body "\"email\":\"${EXISTING_EMAIL}\"" "accept existente email"
expect_body "\"teamId\":\"${TEAM_ID}\"" "accept existente membresía"
expect_body '"role":"member"' "accept existente rol member"

call POST "/api/invitations/${EXISTING_TOKEN}/accept" "${tmp}/existing.jar" '{}' 409 "re-accept existente"
expect_body '"code":"INVITATION_USED"' "re-accept existente code"
echo "OK: email existente -> accountExists=true; accept sin sesión 401 AUTH_REQUIRED; otro email 401 EMAIL_MISMATCH; con login 200 sin Set-Cookie; reuso 409 INVITATION_USED"

# 4) Permisos: member 403; lead de otro equipo 404; admin no miembro 404
call GET "/api/teams/${TEAM_ID}/invitations" "${tmp}/new.jar" "" 403 "member lista invitaciones"
expect_body '"code":"FORBIDDEN"' "member lista code"
call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/new.jar" \
  "$(printf '{"email":"otro-%s@example.com"}' "${RUN_ID}")" 403 "member invita"
expect_body '"code":"FORBIDDEN"' "member invita code"
call DELETE "/api/teams/${TEAM_ID}/members/${EXISTING_ID}" "${tmp}/new.jar" "" 403 "member intenta retirar"
expect_body '"code":"FORBIDDEN"' "member retira code"

call GET "/api/teams/${TEAM_ID}/invitations" "${tmp}/otherlead.jar" "" 404 "lead de otro equipo lista"
expect_body '"code":"NOT_FOUND"' "lead otro equipo lista code"
call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/otherlead.jar" \
  "$(printf '{"email":"otro2-%s@example.com"}' "${RUN_ID}")" 404 "lead de otro equipo invita"
expect_body '"code":"NOT_FOUND"' "lead otro equipo invita code"

call GET "/api/teams/${TEAM_ID}/invitations" "${tmp}/admin.jar" "" 404 "admin no miembro lista"
expect_body '"code":"NOT_FOUND"' "admin no miembro code"
echo "OK: member 403 FORBIDDEN; lead de otro equipo 404; admin no miembro 404"

# 5) Listado de invitaciones del equipo (sin tokens) y estados
call GET "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" "" 200 "lead lista invitaciones"
expect_body "\"email\":\"${NEW_EMAIL}\"" "lista contiene nueva"
expect_body '"status":"accepted"' "lista estado accepted"
expect_body "\"email\":\"${PENDING_EMAIL}\"" "lista contiene pendiente"
expect_body '"status":"revoked"' "lista estado revoked"
reject_body "${NEW_TOKEN}" "lista no expone token"
reject_body "${PENDING_TOKEN}" "lista no expone token2"
reject_body "inviteUrl" "lista no expone inviteUrl"
reject_body "token" "lista no expone campo token"

# 6) Lead no puede retirarse a sí mismo (es lead) -> 403; member ya miembro -> ALREADY_MEMBER; admin -> ADMIN_CANNOT_JOIN
call DELETE "/api/teams/${TEAM_ID}/members/${LEAD_ID}" "${tmp}/lead.jar" "" 403 "lead intenta retirarse a sí mismo"
expect_body '"code":"FORBIDDEN"' "lead retira self code"

call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${NEW_EMAIL}")" 409 "invitar member ya miembro"
expect_body '"code":"ALREADY_MEMBER"' "invitar ya miembro code"

call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${ADMIN_EMAIL}")" 409 "invitar email admin"
expect_problem_type "invitar admin"
expect_body '"code":"ADMIN_CANNOT_JOIN"' "invitar admin code"
echo "OK: lead no se retira a sí mismo 403; ya miembro 409 ALREADY_MEMBER; email admin 409 ADMIN_CANNOT_JOIN"

# 7) Lead da de baja al member existente -> 204; /me ya no lista el equipo; login sigue funcionando
call DELETE "/api/teams/${TEAM_ID}/members/${EXISTING_ID}" "${tmp}/lead.jar" "" 204 "lead retira member"
call GET /api/me "${tmp}/existing.jar" "" 200 "GET /me tras baja"
reject_body "\"teamId\":\"${TEAM_ID}\"" "GET /me tras baja sin equipo"
expect_body '"memberships":[]' "GET /me tras baja memberships vacío"
call POST /api/auth/login "${tmp}/existing.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${EXISTING_EMAIL}" "${EXISTING_PASSWORD}")" 200 "login existing tras baja"
expect_body "\"email\":\"${EXISTING_EMAIL}\"" "login existing tras baja email"

call DELETE "/api/teams/${TEAM_ID}/members/${EXISTING_ID}" "${tmp}/lead.jar" "" 404 "retirar member ya retirado"
expect_body '"code":"NOT_FOUND"' "retirar member ya retirado code"

call GET "/api/invitations/token-inexistente-${RUN_ID}" "" "" 404 "GET público token desconocido"
expect_body '"code":"NOT_FOUND"' "token desconocido code"

echo "OK: baja de member 204; /me sin el equipo; login sigue 200; baja repetida 404; token desconocido 404"
echo "SMOKE INVITATIONS: todo OK"
