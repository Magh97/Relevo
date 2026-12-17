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

# call METHOD PATH JAR DATA EXPECTED LABEL [EXTRA_HEADER] -> deja STATUS, BODY y ${tmp}/headers
call() {
  local method="$1" path="$2" jar="$3" data="$4" expected="$5" label="$6" extra="${7:-}"
  local args=(-sS -o "${tmp}/body" -D "${tmp}/headers" -w '%{http_code}' -X "${method}")
  if [ -n "${jar}" ]; then args+=(-b "${jar}" -c "${jar}"); fi
  if [ -n "${data}" ]; then args+=(-H 'Content-Type: application/json' --data "${data}"); fi
  if [ -n "${extra}" ]; then args+=(-H "${extra}"); fi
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

extract_active_json() {
  local active
  active="${BODY#*\"active\":}"
  active="${active%,\"movedCards\":*}"
  printf '%s' "${active}"
}

shift_date() { # base yyyy-mm-dd days
  node -e "const d=new Date(process.argv[1]+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+Number(process.argv[2])); console.log(d.toISOString().slice(0,10));" "$1" "$2"
}

RUN_ID="$(date +%s)-$$"
TODAY="$(node -e "const p=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()); const g=t=>p.find(x=>x.type===t).value; console.log(g('year')+'-'+g('month')+'-'+g('day'));")"
END1="$(shift_date "${TODAY}" 10)"
NEXT_DAY="$(shift_date "${END1}" 1)"
END2="$(shift_date "${TODAY}" 20)"
END2B="$(shift_date "${TODAY}" 25)"
NEXT_DAY2B="$(shift_date "${END2B}" 1)"
PAST_START="$(shift_date "${TODAY}" -5)"
PAST_END="$(shift_date "${TODAY}" -1)"
TEAM_NAME="Equipo Sprints ${RUN_ID}"
LEAD_EMAIL="sprint-lead-${RUN_ID}@example.com"
LEAD_PASSWORD="SprintLeadPass123!"
MEMBER_EMAIL="sprint-member-${RUN_ID}@example.com"
MEMBER_PASSWORD="SprintMemberPass123!"

# 0) Admin crea equipo + usuario lead y lo asigna
call POST /api/auth/login "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}")" 200 "login admin"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "${TEAM_NAME}")" 201 "crear equipo"
TEAM_ID="$(json_id)"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 201 "crear lead"
LEAD_ID="$(json_id)"

call POST "/api/admin/teams/${TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${LEAD_ID}")" 200 "asignar lead"

call POST /api/auth/login "${tmp}/lead.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 200 "login lead"
echo "OK: setup equipo ${TEAM_NAME} con lead ${LEAD_EMAIL} (hoy local ${TODAY})"

# (a) Sprint 1 -> active, number 1, endsAt con offset del equipo
call POST "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${TODAY}" "${END1}")" 201 "crear sprint 1"
expect_body '"state":"active"' "sprint 1 active"
expect_body '"number":1' "sprint 1 number"
expect_body '"origin":"lead"' "sprint 1 origin"
expect_body "\"startOn\":\"${TODAY}\"" "sprint 1 startOn"
expect_body "\"endOn\":\"${END1}\"" "sprint 1 endOn"
expect_body "\"endsAt\":\"${NEXT_DAY}T00:00:00-06:00\"" "sprint 1 endsAt offset -06:00"
expect_body '"startedAt":"20' "sprint 1 startedAt"
expect_body '"closedAt":null' "sprint 1 closedAt null"
expect_body '"closedBy":null' "sprint 1 closedBy null"
SPRINT1_ID="$(json_id)"
[ -n "${SPRINT1_ID}" ] || fail "no se pudo extraer SPRINT1_ID"
echo "OK: POST sprint 1 -> 201 active #1 endsAt=${NEXT_DAY}T00:00:00-06:00"

# (b) Sprint 2 -> scheduled; tercero -> 409 SPRINT_ALREADY_SCHEDULED
call POST "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${TODAY}" "${END2}")" 201 "crear sprint 2"
expect_body '"state":"scheduled"' "sprint 2 scheduled"
expect_body '"number":2' "sprint 2 number"
expect_body '"startedAt":null' "sprint 2 startedAt null"
SPRINT2_ID="$(json_id)"
[ -n "${SPRINT2_ID}" ] || fail "no se pudo extraer SPRINT2_ID"

call POST "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${TODAY}" "${END2}")" 409 "crear tercer sprint"
expect_problem_type "tercer sprint"
expect_body '"code":"SPRINT_ALREADY_SCHEDULED"' "tercer sprint code"
echo "OK: POST sprint 2 -> 201 scheduled #2; tercero -> 409 SPRINT_ALREADY_SCHEDULED"

# (c) Validaciones: fechas invertidas y endOn en el pasado
call POST "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${END1}" "${TODAY}")" 422 "sprint fechas invertidas"
expect_problem_type "fechas invertidas"
expect_body '"code":"VALIDATION_ERROR"' "fechas invertidas code"

call POST "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${PAST_START}" "${PAST_END}")" 422 "sprint endOn pasado"
expect_problem_type "endOn pasado"
expect_body '"code":"SPRINT_END_IN_PAST"' "endOn pasado code"
echo "OK: endOn<startOn y endOn pasado -> 422"

# (d) Lista ordenada por number asc
call GET "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" "" 200 "listar sprints"
FIRST_NUM="$(printf '%s' "${BODY}" | grep -o '"number":[0-9]*' | sed -n '1p' | cut -d: -f2)"
SECOND_NUM="$(printf '%s' "${BODY}" | grep -o '"number":[0-9]*' | sed -n '2p' | cut -d: -f2)"
[ "${FIRST_NUM}" = "1" ] && [ "${SECOND_NUM}" = "2" ] || fail "orden de lista inesperado: ${FIRST_NUM}, ${SECOND_NUM}"
COUNT_IDS="$(printf '%s' "${BODY}" | grep -o '"id":"' | wc -l | tr -d ' ')"
[ "${COUNT_IDS}" = "2" ] || fail "la lista devolvió ${COUNT_IDS} sprints, se esperaban 2"
echo "OK: GET lista -> 2 sprints ordenados number 1,2"

# (e) X-Timezone: America/New_York cambia el offset a -05:00; inválido -> 422 INVALID_TIMEZONE
call GET "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" "" 200 "listar sprints X-Timezone NY" "X-Timezone: America/New_York"
expect_body "\"endsAt\":\"${NEXT_DAY}T01:00:00-05:00\"" "lista con offset -05:00"
reject_body "\"endsAt\":\"${NEXT_DAY}T00:00:00-06:00\"" "lista NY no debe traer -06:00"

call GET "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" "" 422 "listar sprints X-Timezone inválido" "X-Timezone: Mars/Olympus"
expect_problem_type "X-Timezone inválido"
expect_body '"code":"INVALID_TIMEZONE"' "X-Timezone inválido code"
echo "OK: X-Timezone America/New_York -> -05:00; X-Timezone inválido -> 422 INVALID_TIMEZONE"

# (f) PATCH del programado (mueve startOn y endOn) y fechas invertidas
call PATCH "/api/teams/${TEAM_ID}/sprints/${SPRINT2_ID}" "${tmp}/lead.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${END1}" "${END2B}")" 200 "PATCH sprint programado"
expect_body '"state":"scheduled"' "PATCH programado state"
expect_body "\"startOn\":\"${END1}\"" "PATCH programado startOn"
expect_body "\"endOn\":\"${END2B}\"" "PATCH programado endOn"
expect_body "\"endsAt\":\"${NEXT_DAY2B}T00:00:00-06:00\"" "PATCH programado endsAt"

call PATCH "/api/teams/${TEAM_ID}/sprints/${SPRINT2_ID}" "${tmp}/lead.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${END2B}" "${TODAY}")" 422 "PATCH fechas invertidas"
expect_problem_type "PATCH fechas invertidas"
expect_body '"code":"VALIDATION_ERROR"' "PATCH fechas invertidas code"
echo "OK: PATCH programado -> 200 endsAt=${NEXT_DAY2B}T00:00:00-06:00; fechas invertidas -> 422"

# (g) Cerrar el activo -> el programado pasa a activo con startOn = hoy local
call POST "/api/teams/${TEAM_ID}/sprints/${SPRINT1_ID}/close" "${tmp}/lead.jar" "" 200 "cerrar sprint 1"
expect_body "\"closed\":{\"id\":\"${SPRINT1_ID}\"" "close closed.id"
expect_body '"state":"closed"' "close closed.state"
expect_body "\"closedBy\":\"${LEAD_ID}\"" "close closed.closedBy"
expect_body '"closedAt":"20' "close closed.closedAt"
expect_body '"movedCards":0' "close movedCards 0"
ACTIVE_JSON="$(extract_active_json)"
case "${ACTIVE_JSON}" in
  *"\"id\":\"${SPRINT2_ID}\""*"\"number\":2"*"\"state\":\"active\""*"\"startOn\":\"${TODAY}\""*"\"endOn\":\"${END2B}\""*) ;;
  *) fail "active tras cierre 1 inesperado: ${ACTIVE_JSON}" ;;
esac
echo "OK: close sprint 1 -> 200; programado #2 activo con startOn=${TODAY} (sobrescrito), closedBy=lead, movedCards=0"

# (h) Cerrar el activo sin programado -> crea temporal system #3 sin fecha fin
call POST "/api/teams/${TEAM_ID}/sprints/${SPRINT2_ID}/close" "${tmp}/lead.jar" "" 200 "cerrar sprint 2"
expect_body "\"closed\":{\"id\":\"${SPRINT2_ID}\"" "close2 closed.id"
expect_body "\"closedBy\":\"${LEAD_ID}\"" "close2 closedBy"
expect_body '"movedCards":0' "close2 movedCards 0"
ACTIVE_JSON="$(extract_active_json)"
TEMP_ID="$(printf '%s' "${ACTIVE_JSON}" | sed -n 's/^{"id":"\([^"]*\)".*/\1/p')"
[ -n "${TEMP_ID}" ] || fail "no se pudo extraer el id del temporal"
case "${ACTIVE_JSON}" in
  *"\"number\":3"*"\"state\":\"active\""*"\"origin\":\"system\""*"\"startOn\":\"${TODAY}\""*"\"endOn\":null"*"\"endsAt\":null"*) ;;
  *) fail "temporal inesperado: ${ACTIVE_JSON}" ;;
esac
echo "OK: close sprint 2 -> 200; temporal #3 origin=system active endOn/endsAt null (id ${TEMP_ID})"

# (i) Histórico inmutable y no-activo
call PATCH "/api/teams/${TEAM_ID}/sprints/${SPRINT1_ID}" "${tmp}/lead.jar" \
  "$(printf '{"endOn":"%s"}' "${END2B}")" 409 "PATCH sprint cerrado"
expect_body '"code":"SPRINT_CLOSED"' "PATCH cerrado code"

call POST "/api/teams/${TEAM_ID}/sprints/${SPRINT1_ID}/close" "${tmp}/lead.jar" "" 409 "close sprint cerrado"
expect_body '"code":"SPRINT_CLOSED"' "close cerrado code"

call PATCH "/api/teams/${TEAM_ID}/sprints/${TEMP_ID}" "${tmp}/lead.jar" \
  "$(printf '{"startOn":"%s"}' "${END1}")" 422 "PATCH startOn en temporal sin fecha"
expect_body '"code":"VALIDATION_ERROR"' "PATCH temporal startOn code"

call POST "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${TODAY}" "${END2B}")" 201 "crear sprint 4 programado"
expect_body '"state":"scheduled"' "sprint 4 scheduled"
expect_body '"number":4' "sprint 4 number"
SPRINT4_ID="$(json_id)"

call POST "/api/teams/${TEAM_ID}/sprints/${SPRINT4_ID}/close" "${tmp}/lead.jar" "" 409 "close sprint programado"
expect_body '"code":"SPRINT_NOT_ACTIVE"' "close programado code"
echo "OK: PATCH/close de cerrado -> 409 SPRINT_CLOSED; close de programado -> 409 SPRINT_NOT_ACTIVE"

# (j) Roles: member 403, admin/no-miembro 404, sin sesión 401
call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${MEMBER_EMAIL}")" 201 "invitar member"
MEMBER_TOKEN="$(invite_url="${BODY#*\"inviteUrl\":\"}"; invite_url="${invite_url%%\"*}"; printf '%s' "${invite_url##*/}")"
call POST "/api/invitations/${MEMBER_TOKEN}/accept" "${tmp}/member.jar" \
  "$(printf '{"password":"%s"}' "${MEMBER_PASSWORD}")" 200 "accept member"

call GET "/api/teams/${TEAM_ID}/sprints" "${tmp}/member.jar" "" 403 "member lista sprints"
expect_body '"code":"FORBIDDEN"' "member lista code"
call POST "/api/teams/${TEAM_ID}/sprints" "${tmp}/member.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${TODAY}" "${END2}")" 403 "member crea sprint"
expect_body '"code":"FORBIDDEN"' "member crea code"
call GET "/api/teams/${TEAM_ID}/sprints" "" "" 401 "sprints sin sesión"
expect_body '"code":"AUTH_REQUIRED"' "sprints sin sesión code"
call GET "/api/teams/${TEAM_ID}/sprints" "${tmp}/admin.jar" "" 404 "admin lista sprints"
expect_body '"code":"NOT_FOUND"' "admin lista code"
call POST "/api/teams/${TEAM_ID}/sprints" "${tmp}/admin.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${TODAY}" "${END2}")" 404 "admin crea sprint"
expect_body '"code":"NOT_FOUND"' "admin crea code"
echo "OK: member 403 FORBIDDEN; admin/no-miembro 404 NOT_FOUND; sin sesión 401 AUTH_REQUIRED"

# (k) Auditoría de sprints: filas create/update, actor lead, sin secretos
call GET "/api/audit?entity=sprint&teamId=${TEAM_ID}&pageSize=100" "${tmp}/admin.jar" "" 200 "audit sprints"
expect_body '"total":8' "audit sprints total"
expect_body "\"actorEmail\":\"${LEAD_EMAIL}\"" "audit sprints actorEmail lead"
expect_body '"action":"create"' "audit sprints create"
expect_body '"action":"update"' "audit sprints update"
expect_body '"origin":"system"' "audit sprints temporal system"
expect_body "\"closedBy\":\"${LEAD_ID}\"" "audit sprints closedBy"
expect_body "\"endsAt\":\"${NEXT_DAY}T06:00:00Z\"" "audit sprints endsAt UTC Z"
reject_body '$argon2' "audit sin argon"
reject_body 'token_hash' "audit sin token_hash"
reject_body 'password_hash' "audit sin password_hash"
reject_body 'passwordHash' "audit sin passwordHash"
reject_body 'session_id' "audit sin session_id"
reject_body 'tablero_session' "audit sin tablero_session"
reject_body "${MEMBER_TOKEN}" "audit sin token de invitación"

call GET "/api/teams/${TEAM_ID}/sprints/${SPRINT1_ID}" "${tmp}/lead.jar" "" 200 "GET detalle sprint cerrado"
expect_body "\"sprint\":{\"id\":\"${SPRINT1_ID}\"" "detalle sprint id"
expect_body '"cards":[]' "detalle cards vacío"

echo "OK: auditoría entity=sprint -> 8 filas create/update por lead, endsAt UTC Z, sin secretos"
echo "SMOKE SPRINTS: todo OK"
