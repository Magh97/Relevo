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

invite_token_from_body() {
  local url
  url="$(printf '%s' "${BODY}" | sed -n 's/.*"inviteUrl":"\([^"]*\)".*/\1/p')"
  printf '%s' "${url##*/}"
}

shift_date() { # base yyyy-mm-dd days
  node -e "const d=new Date(process.argv[1]+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+Number(process.argv[2])); console.log(d.toISOString().slice(0,10));" "$1" "$2"
}

RUN_ID="$(date +%s)-$$"
TODAY="$(node -e "const p=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()); const g=t=>p.find(x=>x.type===t).value; console.log(g('year')+'-'+g('month')+'-'+g('day'));")"
END10="$(shift_date "${TODAY}" 10)"
TEAM_NAME="Equipo Emu ${RUN_ID}"
OTHER_TEAM_NAME="Equipo Emu Otro ${RUN_ID}"
LEAD_EMAIL="emu-lead-${RUN_ID}@example.com"
LEAD_PASSWORD="EmuLeadPass123!"
MEMBER_EMAIL="emu-member-${RUN_ID}@example.com"
MEMBER_PASSWORD="EmuMemberPass123!"
LONELY_EMAIL="emu-lonely-${RUN_ID}@example.com"
LONELY_PASSWORD="EmuLonelyPass123!"

# 0) Setup: admin, equipo(s), lead, member, sprint activo, 3 tarjetas
call POST /api/auth/login "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}")" 200 "login admin"
call GET /api/me "${tmp}/admin.jar" "" 200 "GET /api/me admin"
ADMIN_ID="$(json_id)"
expect_body '"emulation":null' "admin me sin emulación"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "${TEAM_NAME}")" 201 "crear equipo"
TEAM_ID="$(json_id)"
call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "${OTHER_TEAM_NAME}")" 201 "crear equipo otro"
OTHER_TEAM_ID="$(json_id)"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 201 "crear lead"
LEAD_ID="$(json_id)"
call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${MEMBER_EMAIL}" "${MEMBER_PASSWORD}")" 201 "crear member"
MEMBER_ID="$(json_id)"
call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LONELY_EMAIL}" "${LONELY_PASSWORD}")" 201 "crear usuario sin membresía"
LONELY_ID="$(json_id)"

call POST "/api/admin/teams/${TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${LEAD_ID}")" 200 "asignar lead"

call POST /api/auth/login "${tmp}/lead.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 200 "login lead"
call POST /api/auth/login "${tmp}/member.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${MEMBER_EMAIL}" "${MEMBER_PASSWORD}")" 200 "login member"

call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${MEMBER_EMAIL}")" 201 "invitar member"
MEMBER_TOKEN="$(invite_token_from_body)"
call POST "/api/invitations/${MEMBER_TOKEN}/accept" "${tmp}/member.jar" '{}' 200 "member acepta invitación"

call POST "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${TODAY}" "${END10}")" 201 "crear sprint activo"
SPRINT_ID="$(json_id)"

call POST "/api/teams/${TEAM_ID}/cards" "${tmp}/member.jar" \
  "$(printf '{"title":"Tarjeta propia %s"}' "${RUN_ID}")" 201 "member crea tarjeta propia"
CARD_MEMBER_ID="$(json_id)"
call POST "/api/teams/${TEAM_ID}/cards" "${tmp}/lead.jar" \
  "$(printf '{"title":"Tarjeta asignada %s","assigneeId":"%s"}' "${RUN_ID}" "${MEMBER_ID}")" 201 "lead crea tarjeta asignada a member"
CARD_ASSIGNED_ID="$(json_id)"
call POST "/api/teams/${TEAM_ID}/cards" "${tmp}/lead.jar" \
  "$(printf '{"title":"Tarjeta sin asignar %s"}' "${RUN_ID}")" 201 "lead crea tarjeta sin asignar"
CARD_FREE_ID="$(json_id)"

call GET "/api/teams/${TEAM_ID}/board" "${tmp}/admin.jar" "" 403 "admin board sin emulación"
expect_body '"code":"FORBIDDEN"' "admin board sin emulación code"
echo "OK: setup equipo/sprint/3 tarjetas; admin sin emular board -> 403 FORBIDDEN"

# (a) Emular al member
call POST /api/admin/emulations "${tmp}/admin.jar" \
  "$(printf '{"targetUserId":"%s"}' "${MEMBER_ID}")" 201 "emular member"
expect_body "\"adminUserId\":\"${ADMIN_ID}\"" "emulación adminUserId"
expect_body "\"targetUserId\":\"${MEMBER_ID}\"" "emulación targetUserId"
expect_body "\"targetEmail\":\"${MEMBER_EMAIL}\"" "emulación targetEmail"
expect_body '"endedAt":null' "emulación endedAt null"
expect_body 'Z"' "emulación startedAt UTC Z"
EMU1_ID="$(json_id)"

call GET /api/me "${tmp}/admin.jar" "" 200 "GET /me con emulación"
expect_body "\"emulation\":{\"id\":\"${EMU1_ID}\"" "me emulation.id"
expect_body "\"targetEmail\":\"${MEMBER_EMAIL}\"" "me emulation.targetEmail"

call GET "/api/teams/${TEAM_ID}/board" "${tmp}/admin.jar" "" 200 "board emulado como member"
expect_body '"role":"member"' "board emulado role member"
expect_body "\"emulation\":{\"id\":\"${EMU1_ID}\"" "board emulation session"
expect_body '"nextSprint":null' "board emulado nextSprint null"
node -e '
const fs=require("fs");const b=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const ids=b.cards.map(c=>c.id);
if(JSON.stringify(ids)!==JSON.stringify([process.argv[2],process.argv[3]])){console.error("cards emuladas member inesperadas",ids);process.exit(1);}
if(!b.emulation||b.emulation.id!==process.argv[4]){console.error("emulation inesperada");process.exit(1);}
' "${tmp}/body" "${CARD_MEMBER_ID}" "${CARD_ASSIGNED_ID}" "${EMU1_ID}" || fail "board emulado member inesperado: ${BODY}"

call POST "/api/teams/${TEAM_ID}/cards" "${tmp}/admin.jar" \
  "$(printf '{"title":"Escritura bloqueada %s"}' "${RUN_ID}")" 403 "POST cards bajo emulación"
expect_problem_type "POST cards emulación"
expect_body '"code":"EMULATION_READ_ONLY"' "POST cards emulación code"
call PATCH "/api/cards/${CARD_MEMBER_ID}" "${tmp}/admin.jar" '{"title":"X"}' 403 "PATCH card bajo emulación"
expect_body '"code":"EMULATION_READ_ONLY"' "PATCH card emulación code"
call PATCH "/api/admin/users/${MEMBER_ID}" "${tmp}/admin.jar" '{"isActive":false}' 403 "PATCH admin user bajo emulación"
expect_body '"code":"EMULATION_READ_ONLY"' "PATCH admin user emulación code"
call POST /api/admin/emulations "${tmp}/admin.jar" \
  "$(printf '{"targetUserId":"%s"}' "${LEAD_ID}")" 403 "segunda emulación bajo emulación"
expect_body '"code":"EMULATION_READ_ONLY"' "segunda emulación code"
call GET /api/admin/users "${tmp}/admin.jar" "" 200 "GET admin users bajo emulación (lectura)"
expect_body "\"email\":\"${MEMBER_EMAIL}\"" "admin users lectura sigue funcionando"

call DELETE "/api/admin/emulations/${EMU1_ID}" "${tmp}/admin.jar" "" 204 "cerrar emulación member"
call GET /api/me "${tmp}/admin.jar" "" 200 "GET /me tras cerrar"
expect_body '"emulation":null' "me tras cerrar emulation null"
call GET "/api/teams/${TEAM_ID}/board" "${tmp}/admin.jar" "" 403 "board admin tras cerrar emulación"
expect_body '"code":"FORBIDDEN"' "board admin tras cerrar code"
echo "OK: (a) emulación member -> board member 2 tarjetas + emulation; escrituras 403 EMULATION_READ_ONLY; cerrar 204; /me null; board 403"

# (b) Emular al lead
call POST /api/admin/emulations "${tmp}/admin.jar" \
  "$(printf '{"targetUserId":"%s"}' "${LEAD_ID}")" 201 "emular lead"
EMU2_ID="$(json_id)"
expect_body "\"targetEmail\":\"${LEAD_EMAIL}\"" "emulación lead targetEmail"

call GET "/api/teams/${TEAM_ID}/board" "${tmp}/admin.jar" "" 200 "board emulado como lead"
expect_body '"role":"lead"' "board emulado role lead"
node -e '
const fs=require("fs");const b=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const ids=b.cards.map(c=>c.id);
if(JSON.stringify(ids)!==JSON.stringify([process.argv[2],process.argv[3],process.argv[4]])){console.error("cards emuladas lead inesperadas",ids);process.exit(1);}
' "${tmp}/body" "${CARD_MEMBER_ID}" "${CARD_ASSIGNED_ID}" "${CARD_FREE_ID}" || fail "board emulado lead inesperado: ${BODY}"

call GET "/api/teams/${TEAM_ID}/sprints" "${tmp}/admin.jar" "" 200 "sprints emulados como lead"
expect_body "\"id\":\"${SPRINT_ID}\"" "sprints emulados contienen sprint"
call GET "/api/cards/${CARD_FREE_ID}" "${tmp}/admin.jar" "" 200 "GET card sin asignar emulado lead"
expect_body "\"title\":\"Tarjeta sin asignar ${RUN_ID}\"" "card sin asignar title"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"nuevo-emu-%s@example.com","password":"NuevoEmuPass123!"}' "${RUN_ID}")" 403 "POST admin users bajo emulación"
expect_body '"code":"EMULATION_READ_ONLY"' "POST admin users emulación code"
call DELETE "/api/admin/emulations/${EMU2_ID}" "${tmp}/admin.jar" "" 204 "cerrar emulación lead"
echo "OK: (b) emulación lead -> board 3 tarjetas; GET sprints 200; GET card sin asignar 200; POST admin/users 403; cerrar 204"

# (c) Emulación lead sobre otro equipo donde no es miembro -> 404
call POST /api/admin/emulations "${tmp}/admin.jar" \
  "$(printf '{"targetUserId":"%s"}' "${LEAD_ID}")" 201 "emular lead para otro equipo"
EMU3_ID="$(json_id)"
call GET "/api/teams/${OTHER_TEAM_ID}/board" "${tmp}/admin.jar" "" 404 "board emulado lead en otro equipo"
expect_problem_type "board otro equipo"
expect_body '"code":"NOT_FOUND"' "board otro equipo code"
call GET "/api/teams/${OTHER_TEAM_ID}/sprints" "${tmp}/admin.jar" "" 404 "sprints emulados lead en otro equipo"
expect_body '"code":"NOT_FOUND"' "sprints otro equipo code"
call DELETE "/api/admin/emulations/${EMU3_ID}" "${tmp}/admin.jar" "" 204 "cerrar emulación 3"
echo "OK: (c) emulación lead en equipo ajeno -> board/sprints 404 NOT_FOUND"

# (d) Validaciones y permisos de emulación
call POST /api/admin/emulations "${tmp}/admin.jar" \
  '{"targetUserId":"00000000-0000-4000-8000-ffffffffffff"}' 404 "emular objetivo inexistente"
expect_problem_type "objetivo inexistente"
expect_body '"code":"NOT_FOUND"' "objetivo inexistente code"

call POST /api/admin/emulations "${tmp}/admin.jar" \
  "$(printf '{"targetUserId":"%s"}' "${ADMIN_ID}")" 422 "emular cuenta admin"
expect_problem_type "objetivo admin"
expect_body '"code":"TARGET_NOT_ELIGIBLE"' "objetivo admin code"

call POST /api/admin/emulations "${tmp}/admin.jar" \
  "$(printf '{"targetUserId":"%s"}' "${LONELY_ID}")" 422 "emular usuario sin membresía"
expect_body '"code":"TARGET_NOT_ELIGIBLE"' "sin membresía code"

call POST /api/admin/emulations "${tmp}/lead.jar" \
  "$(printf '{"targetUserId":"%s"}' "${MEMBER_ID}")" 403 "no-admin crea emulación"
expect_problem_type "no-admin emulación"
expect_body '"code":"FORBIDDEN"' "no-admin emulación code"

call POST /api/admin/emulations "" '{"targetUserId":"x"}' 401 "sin sesión crea emulación"
expect_body '"code":"AUTH_REQUIRED"' "sin sesión emulación code"

call DELETE "/api/admin/emulations/00000000-0000-4000-8000-ffffffffffff" "${tmp}/admin.jar" "" 404 "DELETE emulación desconocida"
expect_body '"code":"NOT_FOUND"' "DELETE desconocida code"

call POST /api/admin/emulations "${tmp}/admin.jar" \
  "$(printf '{"targetUserId":"%s"}' "${MEMBER_ID}")" 201 "emular member 4"
EMU4_ID="$(json_id)"
call DELETE "/api/admin/emulations/${EMU4_ID}" "${tmp}/admin.jar" "" 204 "cerrar emulación 4"
call DELETE "/api/admin/emulations/${EMU4_ID}" "${tmp}/admin.jar" "" 404 "DELETE emulación ya cerrada"
expect_body '"code":"NOT_FOUND"' "DELETE cerrada code"
echo "OK: (d) objetivo inexistente 404; admin/sin membresía 422 TARGET_NOT_ELIGIBLE; no-admin 403; sin sesión 401; DELETE desconocida/cerrada 404"

# (e) Logout cierra la emulación abierta
call POST /api/admin/emulations "${tmp}/admin.jar" \
  "$(printf '{"targetUserId":"%s"}' "${MEMBER_ID}")" 201 "emular member para logout"
EMU5_ID="$(json_id)"
call POST /api/auth/logout "${tmp}/admin.jar" "" 204 "logout admin con emulación abierta"
call POST /api/auth/login "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}")" 200 "relogin admin"
call GET /api/me "${tmp}/admin.jar" "" 200 "GET /me tras logout/relogin"
expect_body '"emulation":null' "me tras logout emulation null"
call GET "/api/teams/${TEAM_ID}/board" "${tmp}/admin.jar" "" 403 "board admin tras logout"
expect_body '"code":"FORBIDDEN"' "board admin tras logout code"
echo "OK: (e) logout con emulación -> 204; relogin /me emulation:null; board 403 FORBIDDEN"

# (f) Auditoría de emulation_session
call GET "/api/audit?entity=emulation_session&actorId=${ADMIN_ID}&pageSize=200" "${tmp}/admin.jar" "" 200 "audit emulation_session"
node -e '
const fs=require("fs");
const p=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const adminId=process.argv[2], adminEmail=process.argv[3];
const mineIds=new Set(process.argv.slice(4));
const mine=p.items.filter(e=>mineIds.has(e.entityId));
if(mine.length!==10){console.error("filas propias inesperadas",mine.length);process.exit(1);}
for(const e of mine){
  if(e.actorKind!=="user"||e.actorUserId!==adminId||e.actorEmail!==adminEmail||e.teamId!==null){console.error("actor/team inesperado",e);process.exit(1);}
}
const creates=mine.filter(e=>e.action==="create");
const updates=mine.filter(e=>e.action==="update");
if(creates.length!==5||updates.length!==5){console.error("conteo create/update inesperado",creates.length,updates.length);process.exit(1);}
for(const e of creates){ if(!e.after||!e.after.targetUserId||!/Z$/.test(e.after.startedAt||"")){console.error("create inesperado",e);process.exit(1);} }
for(const e of updates){ if(!e.before||e.before.endedAt!==null||!e.after||!/Z$/.test(e.after.endedAt||"")){console.error("update inesperado",e);process.exit(1);} }
' "${tmp}/body" "${ADMIN_ID}" "${ADMIN_EMAIL}" "${EMU1_ID}" "${EMU2_ID}" "${EMU3_ID}" "${EMU4_ID}" "${EMU5_ID}" || fail "auditoría emulation_session inesperada: ${BODY}"
reject_body '$argon2' "audit emulación sin argon"
reject_body 'token_hash' "audit emulación sin token_hash"
reject_body 'password_hash' "audit emulación sin password_hash"
reject_body 'session_id' "audit emulación sin session_id"
echo "OK: (f) auditoría emulation_session -> 5 create + 5 update, actor admin, teamId null, after targetUserId/endedAt UTC, sin secretos"

echo "SMOKE EMULATION: todo OK"
