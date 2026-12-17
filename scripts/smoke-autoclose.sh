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

wait_for_sprint_state() { # sprint_id expected max_seconds
  local sprint_id="$1" expected="$2" max="$3" start now state
  start="$(date +%s)"
  while :; do
    call GET "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" "" 200 "poll sprints"
    state="$(node -e 'const fs=require("fs");const l=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));const s=l.find(x=>x.id===process.argv[2]);console.log(s?s.state:"missing");' "${tmp}/body" "${sprint_id}")"
    if [ "${state}" = "${expected}" ]; then
      return 0
    fi
    now="$(date +%s)"
    if [ $((now - start)) -ge "${max}" ]; then
      fail "timeout esperando sprint ${sprint_id} en estado ${expected} (actual: ${state})"
    fi
    sleep 2
  done
}

SCRIPT_START="$(date +%s)"
RUN_ID="$(date +%s)-$$"
TODAY="$(node -e "const p=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()); const g=t=>p.find(x=>x.type===t).value; console.log(g('year')+'-'+g('month')+'-'+g('day'));")"
START1="$(shift_date "${TODAY}" -10)"
FUTURE10="$(shift_date "${TODAY}" 10)"
YESTERDAY="$(shift_date "${TODAY}" -1)"
TEAM_NAME="Equipo Auto ${RUN_ID}"
LEAD_EMAIL="autoclose-lead-${RUN_ID}@example.com"
LEAD_PASSWORD="AutoCloseLead123!"
MEMBER_EMAIL="autoclose-member-${RUN_ID}@example.com"
MEMBER_PASSWORD="AutoCloseMember123!"

# Setup: admin crea equipo + lead + member (member acepta invitación)
call POST /api/auth/login "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}")" 200 "login admin"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "${TEAM_NAME}")" 201 "crear equipo"
TEAM_ID="$(json_id)"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 201 "crear lead"
LEAD_ID="$(json_id)"
call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${MEMBER_EMAIL}" "${MEMBER_PASSWORD}")" 201 "crear member"
MEMBER_ID="$(json_id)"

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

# Sprint #1 activo con endOn futuro; member crea 2 tarjetas: una completed y otra blocked con motivo
call POST "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${START1}" "${FUTURE10}")" 201 "crear sprint 1"
SPRINT1_ID="$(json_id)"

call POST "/api/teams/${TEAM_ID}/cards" "${tmp}/member.jar" \
  "$(printf '{"title":"Completada %s"}' "${RUN_ID}")" 201 "member crea card completed"
CARD_DONE_ID="$(json_id)"
call POST "/api/teams/${TEAM_ID}/cards" "${tmp}/member.jar" \
  "$(printf '{"title":"Bloqueada %s"}' "${RUN_ID}")" 201 "member crea card blocked"
CARD_BLOCKED_ID="$(json_id)"

call POST "/api/cards/${CARD_DONE_ID}/move" "${tmp}/member.jar" '{"column":"completed"}' 200 "mover card a completed"
call POST "/api/cards/${CARD_BLOCKED_ID}/move" "${tmp}/member.jar" \
  '{"column":"blocked","reason":"Bloqueada por dependencia"}' 200 "mover card a blocked"
echo "OK: setup equipo/sprint/tarjetas (completed + blocked) listo; PATCH endOn=ayer (${YESTERDAY})"

# Primer tick: PATCH del activo a ayer -> el job lo autocierra y crea temporal #2
TICK_WAIT_START="$(date +%s)"
call PATCH "/api/teams/${TEAM_ID}/sprints/${SPRINT1_ID}" "${tmp}/lead.jar" \
  "$(printf '{"endOn":"%s"}' "${YESTERDAY}")" 200 "PATCH sprint 1 a ayer"
wait_for_sprint_state "${SPRINT1_ID}" "closed" 75

TEMP2_ID="$(node -e '
const fs=require("fs");
const l=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const s1=l.find(x=>x.id===process.argv[2]);
const today=process.argv[3];
if(!s1){console.error("no existe sprint 1");process.exit(1);}
if(s1.state!=="closed"||s1.closedBy!==null||!s1.closedAt){console.error("sprint 1 inesperado",s1);process.exit(1);}
const act=l.find(x=>x.state==="active");
if(!act){console.error("sin activo");process.exit(1);}
if(act.number!==2||act.origin!=="system"||act.state!=="active"){console.error("temporal inesperado",act);process.exit(1);}
if(act.endOn!==null||act.endsAt!==null||!act.startedAt){console.error("fechas temporal inesperadas",act);process.exit(1);}
if(act.startOn!==today){console.error("startOn temporal inesperado",act.startOn,today);process.exit(1);}
console.log(act.id);
' "${tmp}/body" "${SPRINT1_ID}" "${TODAY}")" || fail "validación de sprint 1 cerrado / temporal 2 falló: ${BODY}"
[ -n "${TEMP2_ID}" ] || fail "no se pudo extraer TEMP2_ID"
echo "OK: tick 1 -> sprint 1 closed (closedBy=null, closedAt no nulo); temporal 2 active origin=system sin fechas (${TEMP2_ID})"

# Board del lead: blocked en temporal 2 con motivo; completed queda en el cerrado
call GET "/api/teams/${TEAM_ID}/board" "${tmp}/lead.jar" "" 200 "board lead tras tick 1"
node -e '
const fs=require("fs");
const b=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const temp2=process.argv[2], blocked=process.argv[3], done=process.argv[4];
if(!b.sprint||b.sprint.id!==temp2){console.error("board sprint inesperado");process.exit(1);}
if(b.cards.some(c=>c.id===done)){console.error("completed no debe estar en el board activo");process.exit(1);}
const c=b.cards.find(x=>x.id===blocked);
if(!c||c.column!=="blocked"||c.blockedReason!=="Bloqueada por dependencia"||c.previousColumn!=="todo"){console.error("blocked inesperada",c);process.exit(1);}
' "${tmp}/body" "${TEMP2_ID}" "${CARD_BLOCKED_ID}" "${CARD_DONE_ID}" || fail "board lead tras tick 1 inesperado: ${BODY}"

call GET "/api/teams/${TEAM_ID}/sprints/${SPRINT1_ID}" "${tmp}/lead.jar" "" 200 "detalle sprint 1 cerrado"
node -e '
const fs=require("fs");
const d=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const done=process.argv[2];
if(d.sprint.state!=="closed"){console.error("sprint detalle no closed");process.exit(1);}
if(d.cards.length!==1||d.cards[0].id!==done||d.cards[0].column!=="completed"){console.error("cards cerradas inesperadas",d.cards);process.exit(1);}
' "${tmp}/body" "${CARD_DONE_ID}" || fail "detalle de sprint cerrado inesperado: ${BODY}"
echo "OK: board lead -> blocked arrastrada en temporal 2; completed permanece en sprint 1 cerrado"

# Auditoría system: sprint y card con actorEmail null, closedBy null
call GET "/api/audit?entity=sprint&teamId=${TEAM_ID}&pageSize=100" "${tmp}/admin.jar" "" 200 "audit sprint system"
node -e '
const fs=require("fs");
const page=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const s1=process.argv[2], temp2=process.argv[3];
const sys=page.items.filter(e=>e.actorKind==="system");
if(sys.length<2){console.error("filas system insuficientes",sys);process.exit(1);}
for(const e of sys){ if(e.actorUserId!==null||e.actorEmail!==null){console.error("actor system con datos",e);process.exit(1);} }
const closed=page.items.find(e=>e.entityId===s1&&e.action==="update"&&e.actorKind==="system");
if(!closed||closed.after.closedBy!==null||closed.after.state!=="closed"){console.error("fila cierre sprint 1 inesperada",closed);process.exit(1);}
const temp=page.items.find(e=>e.entityId===temp2&&e.action==="create"&&e.actorKind==="system");
if(!temp||temp.after.origin!=="system"||temp.after.endOn!==null||temp.after.endsAt!==null){console.error("fila temporal inesperada",temp);process.exit(1);}
' "${tmp}/body" "${SPRINT1_ID}" "${TEMP2_ID}" || fail "auditoría sprint system inesperada: ${BODY}"

call GET "/api/audit?entity=card&teamId=${TEAM_ID}&pageSize=100" "${tmp}/admin.jar" "" 200 "audit card system"
node -e '
const fs=require("fs");
const page=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const card=process.argv[2], from=process.argv[3], to=process.argv[4];
const moved=page.items.find(e=>e.entityId===card&&e.action==="update"&&e.actorKind==="system");
if(!moved){console.error("sin fila card system",page.items);process.exit(1);}
if(moved.actorUserId!==null||moved.actorEmail!==null){console.error("actor system con datos",moved);process.exit(1);}
if(moved.before.sprintId!==from||moved.after.sprintId!==to){console.error("before/after card inesperados",moved);process.exit(1);}
' "${tmp}/body" "${CARD_BLOCKED_ID}" "${SPRINT1_ID}" "${TEMP2_ID}" || fail "auditoría card system inesperada: ${BODY}"
for needle in '$argon2' 'token_hash' 'password_hash' 'session_id'; do
  case "${BODY}" in
    *"${needle}"*) fail "auditoría card contiene ${needle}" ;;
  esac
done
echo "OK: auditoría system -> sprint y card movida con actorKind=system, actorUserId=null, actorEmail=null, closedBy=null"

# Segundo tick: PATCH del temporal 2 con endOn=ayer -> cierra y crea temporal 3
call PATCH "/api/teams/${TEAM_ID}/sprints/${TEMP2_ID}" "${tmp}/lead.jar" \
  "$(printf '{"endOn":"%s"}' "${YESTERDAY}")" 200 "PATCH temporal 2 a ayer"
wait_for_sprint_state "${TEMP2_ID}" "closed" 75

TEMP3_ID="$(node -e '
const fs=require("fs");
const l=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const s2=l.find(x=>x.id===process.argv[2]);
const today=process.argv[3];
if(!s2||s2.state!=="closed"||s2.closedBy!==null||!s2.closedAt){console.error("temporal 2 no cerrado",s2);process.exit(1);}
const act=l.find(x=>x.state==="active");
if(!act){console.error("sin activo tras tick 2");process.exit(1);}
if(act.number!==3||act.origin!=="system"||act.state!=="active"){console.error("temporal 3 inesperado",act);process.exit(1);}
if(act.endOn!==null||act.endsAt!==null||!act.startedAt){console.error("fechas temporal 3 inesperadas",act);process.exit(1);}
if(act.startOn!==today){console.error("startOn temporal 3 inesperado",act.startOn,today);process.exit(1);}
console.log(act.id);
' "${tmp}/body" "${TEMP2_ID}" "${TODAY}")" || fail "validación de temporal 2 cerrado / temporal 3 falló: ${BODY}"
[ -n "${TEMP3_ID}" ] || fail "no se pudo extraer TEMP3_ID"

call GET "/api/teams/${TEAM_ID}/board" "${tmp}/lead.jar" "" 200 "board lead tras tick 2"
node -e '
const fs=require("fs");
const b=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const temp3=process.argv[2], blocked=process.argv[3];
if(!b.sprint||b.sprint.id!==temp3){console.error("board no apunta al temporal 3");process.exit(1);}
const c=b.cards.find(x=>x.id===blocked);
if(!c||c.column!=="blocked"||c.blockedReason!=="Bloqueada por dependencia"){console.error("blocked no arrastrada al temporal 3",c);process.exit(1);}
' "${tmp}/body" "${TEMP3_ID}" "${CARD_BLOCKED_ID}" || fail "board lead tras tick 2 inesperado: ${BODY}"

TICK_WAIT_END="$(date +%s)"
ELAPSED=$((TICK_WAIT_END - TICK_WAIT_START))
TOTAL=$((TICK_WAIT_END - SCRIPT_START))
echo "OK: tick 2 -> temporal 2 closed y temporal 3 active origin=system sin fechas (${TEMP3_ID}); blocked arrastrada"
echo "SMOKE AUTOCLOSE: todo OK (espera de 2 ticks: ${ELAPSED}s, duración total: ${TOTAL}s)"
