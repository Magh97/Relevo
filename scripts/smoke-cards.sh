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

board_card_ids() { # file -> comma ids
  node -e 'const fs=require("fs");const b=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));console.log(b.cards.map(c=>c.id).join(","));' "$1"
}

board_card_count() { # file
  node -e 'const fs=require("fs");const b=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));console.log(b.cards.length);' "$1"
}

RUN_ID="$(date +%s)-$$"
TODAY="$(node -e "const p=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()); const g=t=>p.find(x=>x.type===t).value; console.log(g('year')+'-'+g('month')+'-'+g('day'));")"
END10="$(shift_date "${TODAY}" 10)"
TEAM_NAME="Equipo Cards ${RUN_ID}"
EMPTY_TEAM_NAME="Equipo Cards Vacio ${RUN_ID}"
OTHER_TEAM_NAME="Equipo Cards Otro ${RUN_ID}"
LEAD_EMAIL="cards-lead-${RUN_ID}@example.com"
LEAD_PASSWORD="CardsLeadPass123!"
MA_EMAIL="cards-ma-${RUN_ID}@example.com"
MA_PASSWORD="CardsMemberAPass123!"
MB_EMAIL="cards-mb-${RUN_ID}@example.com"
MB_PASSWORD="CardsMemberBPass123!"
OTHERLEAD_EMAIL="cards-otherlead-${RUN_ID}@example.com"
OTHERLEAD_PASSWORD="CardsOtherLeadPass123!"
TEAMCAT_NAME="CatEquipo-${RUN_ID}"
GLOBALCAT_NAME="CatGlobal-${RUN_ID}"
GLOBALCAT_OFF_NAME="CatNoActiva-${RUN_ID}"

# 0) Setup: admin crea equipo, usuarios, categorías, global activada, sprint y memberships
call POST /api/auth/login "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}")" 200 "login admin"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "${TEAM_NAME}")" 201 "crear equipo"
TEAM_ID="$(json_id)"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "${EMPTY_TEAM_NAME}")" 201 "crear equipo vacío"
EMPTY_TEAM_ID="$(json_id)"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "${OTHER_TEAM_NAME}")" 201 "crear equipo otro"
OTHER_TEAM_ID="$(json_id)"

call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 201 "crear lead"
LEAD_ID="$(json_id)"
call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${MA_EMAIL}" "${MA_PASSWORD}")" 201 "crear memberA"
MA_ID="$(json_id)"
call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${MB_EMAIL}" "${MB_PASSWORD}")" 201 "crear memberB"
MB_ID="$(json_id)"
call POST /api/admin/users "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${OTHERLEAD_EMAIL}" "${OTHERLEAD_PASSWORD}")" 201 "crear otherlead"
OTHERLEAD_ID="$(json_id)"

call POST "/api/admin/teams/${TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${LEAD_ID}")" 200 "asignar lead"
call POST "/api/admin/teams/${EMPTY_TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${LEAD_ID}")" 200 "asignar lead a equipo vacío"
call POST "/api/admin/teams/${OTHER_TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${OTHERLEAD_ID}")" 200 "asignar otherlead"

call POST /api/auth/login "${tmp}/lead.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 200 "login lead"
call POST /api/auth/login "${tmp}/ma.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${MA_EMAIL}" "${MA_PASSWORD}")" 200 "login memberA"
call POST /api/auth/login "${tmp}/mb.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${MB_EMAIL}" "${MB_PASSWORD}")" 200 "login memberB"
call POST /api/auth/login "${tmp}/otherlead.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${OTHERLEAD_EMAIL}" "${OTHERLEAD_PASSWORD}")" 200 "login otherlead"

for pair in "${MA_EMAIL}|${tmp}/ma.jar" "${MB_EMAIL}|${tmp}/mb.jar"; do
  email="${pair%%|*}"
  jar="${pair##*|}"
  call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
    "$(printf '{"email":"%s"}' "${email}")" 201 "invitar ${email}"
  token="$(invite_token_from_body)"
  call POST "/api/invitations/${token}/accept" "${jar}" '{}' 200 "accept ${email}"
done
# memberA también se une al equipo vacío
call POST "/api/teams/${EMPTY_TEAM_ID}/invitations" "${tmp}/lead.jar" \
  "$(printf '{"email":"%s"}' "${MA_EMAIL}")" 201 "invitar memberA a equipo vacío"
EMPTY_TOKEN="$(invite_token_from_body)"
call POST "/api/invitations/${EMPTY_TOKEN}/accept" "${tmp}/ma.jar" '{}' 200 "memberA accept equipo vacío"

call POST "/api/admin/categories" "${tmp}/admin.jar" \
  "$(printf '{"name":"%s"}' "${GLOBALCAT_NAME}")" 201 "crear global activada"
GLOBALCAT_ID="$(json_id)"
call POST "/api/admin/categories" "${tmp}/admin.jar" \
  "$(printf '{"name":"%s"}' "${GLOBALCAT_OFF_NAME}")" 201 "crear global no activada"
GLOBALCAT_OFF_ID="$(json_id)"
call PUT "/api/teams/${TEAM_ID}/global-categories/${GLOBALCAT_ID}" "${tmp}/lead.jar" "" 200 "activar global"

call POST "/api/teams/${TEAM_ID}/categories" "${tmp}/lead.jar" \
  "$(printf '{"name":"%s"}' "${TEAMCAT_NAME}")" 201 "crear categoría de equipo"
TEAMCAT_ID="$(json_id)"

call POST "/api/teams/${TEAM_ID}/sprints" "${tmp}/lead.jar" \
  "$(printf '{"startOn":"%s","endOn":"%s"}' "${TODAY}" "${END10}")" 201 "crear sprint activo"
SPRINT_ID="$(json_id)"
echo "OK: setup equipo, sprint activo, categorías, lead, memberA y memberB"

# (a) Board member sin tarjetas
call GET "/api/teams/${TEAM_ID}/board" "${tmp}/ma.jar" "" 200 "board memberA vacío"
expect_body '"role":"member"' "board memberA role"
expect_body "\"sprint\":{\"id\":\"${SPRINT_ID}\"" "board memberA sprint activo"
expect_body '"nextSprint":null' "board memberA nextSprint null"
expect_body '"cards":[]' "board memberA cards vacío"
expect_body '"emulation":null' "board memberA emulation null"
echo "OK: (a) board member sin tarjetas -> sprint activo, nextSprint null, cards []"

# (b) memberA crea tarjeta (sin assigneeId) y con assigneeId=memberB -> 403
call POST "/api/teams/${TEAM_ID}/cards" "${tmp}/ma.jar" \
  "$(printf '{"title":"  Tarea A1 %s  ","description":"desc A1"}' "${RUN_ID}")" 201 "memberA crea tarjeta A1"
expect_body "\"title\":\"Tarea A1 ${RUN_ID}\"" "A1 title trim"
expect_body '"description":"desc A1"' "A1 description"
expect_body '"column":"todo"' "A1 column todo"
expect_body '"position":1000' "A1 position 1000"
expect_body "\"assigneeId\":\"${MA_ID}\"" "A1 assigneeId self"
expect_body "\"assigneeEmail\":\"${MA_EMAIL}\"" "A1 assigneeEmail"
expect_body "\"sprintId\":\"${SPRINT_ID}\"" "A1 sprintId"
expect_body "\"createdBy\":\"${MA_ID}\"" "A1 createdBy"
expect_body '-06:00"' "A1 createdAt offset equipo"
CARD_A1_ID="$(json_id)"
[ -n "${CARD_A1_ID}" ] || fail "no se pudo extraer CARD_A1_ID"

call POST "/api/teams/${TEAM_ID}/cards" "${tmp}/ma.jar" \
  "$(printf '{"title":"Intento B","assigneeId":"%s"}' "${MB_ID}")" 403 "memberA crea con assigneeId=B"
expect_problem_type "memberA assigneeId=B"
expect_body '"code":"FORBIDDEN"' "memberA assigneeId=B code"
echo "OK: (b) memberA crea tarjeta asignada a sí (todo, pos 1000); assigneeId=B -> 403 FORBIDDEN"

# (c) lead crea tarjeta con assignee B y categoría del equipo; validaciones
call POST "/api/teams/${TEAM_ID}/cards" "${tmp}/lead.jar" \
  "$(printf '{"title":"Tarea B %s","assigneeId":"%s","categoryId":"%s"}' "${RUN_ID}" "${MB_ID}" "${TEAMCAT_ID}")" 201 "lead crea tarjeta B"
expect_body "\"assigneeId\":\"${MB_ID}\"" "B assigneeId"
expect_body "\"assigneeEmail\":\"${MB_EMAIL}\"" "B assigneeEmail"
expect_body "\"categoryId\":\"${TEAMCAT_ID}\"" "B categoryId"
expect_body "\"categoryName\":\"${TEAMCAT_NAME}\"" "B categoryName"
expect_body '"column":"todo"' "B column todo"
expect_body '"position":2000' "B position 2000"
expect_body "\"createdBy\":\"${LEAD_ID}\"" "B createdBy lead"
CARD_B_ID="$(json_id)"

call POST "/api/teams/${TEAM_ID}/cards" "${tmp}/lead.jar" \
  "$(printf '{"title":"Cat no disponible","categoryId":"%s"}' "${GLOBALCAT_OFF_ID}")" 422 "lead categoría no disponible"
expect_problem_type "categoría no disponible"
expect_body '"code":"CATEGORY_NOT_AVAILABLE"' "categoría no disponible code"

call POST "/api/teams/${TEAM_ID}/cards" "${tmp}/lead.jar" \
  "$(printf '{"title":"Assignee ajeno","assigneeId":"%s"}' "${OTHERLEAD_ID}")" 422 "lead assignee ajeno"
expect_body '"code":"VALIDATION_ERROR"' "assignee ajeno code"
expect_body '"field":"assigneeId"' "assignee ajeno field"
echo "OK: (c) lead crea con assignee B + categoría equipo; categoría no disponible 422; assignee ajeno 422"

# (d) Boards: cada member ve sólo las suyas; lead ve todas
call GET "/api/teams/${TEAM_ID}/board" "${tmp}/mb.jar" "" 200 "board memberB"
[ "$(board_card_ids "${tmp}/body")" = "${CARD_B_ID}" ] || fail "memberB board inesperado: ${BODY}"

call GET "/api/teams/${TEAM_ID}/board" "${tmp}/ma.jar" "" 200 "board memberA con A1"
[ "$(board_card_ids "${tmp}/body")" = "${CARD_A1_ID}" ] || fail "memberA board inesperado: ${BODY}"

call GET "/api/teams/${TEAM_ID}/board" "${tmp}/lead.jar" "" 200 "board lead"
[ "$(board_card_ids "${tmp}/body")" = "${CARD_A1_ID},${CARD_B_ID}" ] || fail "lead board inesperado: ${BODY}"
expect_body '"role":"lead"' "board lead role"
expect_body '"nextSprint":null' "board lead nextSprint null"
echo "OK: (d) boards -> memberB sólo B; memberA sólo A1; lead todas en orden columna/posición"

# (e) memberA GET/PATCH tarjeta de B -> 404; PATCH suya -> 200; PATCH con assigneeId -> 403
call GET "/api/cards/${CARD_B_ID}" "${tmp}/ma.jar" "" 404 "memberA GET tarjeta B"
expect_body '"code":"NOT_FOUND"' "memberA GET B code"
call PATCH "/api/cards/${CARD_B_ID}" "${tmp}/ma.jar" '{"title":"Hack"}' 404 "memberA PATCH tarjeta B"
expect_body '"code":"NOT_FOUND"' "memberA PATCH B code"

call PATCH "/api/cards/${CARD_A1_ID}" "${tmp}/ma.jar" \
  "$(printf '{"title":"Tarea A1 editada %s","description":null}' "${RUN_ID}")" 200 "memberA PATCH su tarjeta"
expect_body "\"title\":\"Tarea A1 editada ${RUN_ID}\"" "PATCH A1 title"
expect_body '"description":null' "PATCH A1 description null"

call PATCH "/api/cards/${CARD_A1_ID}" "${tmp}/ma.jar" \
  "$(printf '{"assigneeId":"%s"}' "${MB_ID}")" 403 "memberA PATCH assigneeId"
expect_problem_type "memberA PATCH assigneeId"
expect_body '"code":"FORBIDDEN"' "memberA PATCH assigneeId code"
echo "OK: (e) memberA GET/PATCH tarjeta ajena 404; PATCH propia 200; PATCH con assigneeId 403"

# (f) lead reasigna A1 a B, luego null, luego de vuelta a A
call PATCH "/api/cards/${CARD_A1_ID}" "${tmp}/lead.jar" \
  "$(printf '{"assigneeId":"%s"}' "${MB_ID}")" 200 "lead reasigna A1 a B"
expect_body "\"assigneeId\":\"${MB_ID}\"" "reasignar a B"
expect_body "\"assigneeEmail\":\"${MB_EMAIL}\"" "reasignar email B"

call GET "/api/teams/${TEAM_ID}/board" "${tmp}/ma.jar" "" 200 "board memberA tras reasignar"
[ "$(board_card_ids "${tmp}/body")" = "" ] || fail "memberA no debería ver tarjetas tras reasignar: ${BODY}"
call GET "/api/teams/${TEAM_ID}/board" "${tmp}/mb.jar" "" 200 "board memberB tras reasignar"
[ "$(board_card_ids "${tmp}/body")" = "${CARD_A1_ID},${CARD_B_ID}" ] || fail "memberB debería ver A1 y B: ${BODY}"

call PATCH "/api/cards/${CARD_A1_ID}" "${tmp}/lead.jar" '{"assigneeId":null}' 200 "lead desasigna A1"
expect_body '"assigneeId":null' "desasignar A1"
expect_body '"assigneeEmail":null' "desasignar email null"
call GET "/api/teams/${TEAM_ID}/board" "${tmp}/mb.jar" "" 200 "board memberB tras desasignar"
[ "$(board_card_ids "${tmp}/body")" = "${CARD_B_ID}" ] || fail "memberB no debería ver A1 desasignada: ${BODY}"

call PATCH "/api/cards/${CARD_A1_ID}" "${tmp}/lead.jar" \
  "$(printf '{"assigneeId":"%s"}' "${MA_ID}")" 200 "lead reasigna A1 a A"
expect_body "\"assigneeId\":\"${MA_ID}\"" "reasignar a A"
echo "OK: (f) lead reasigna A1 -> B; null la oculta a members; reasigna a A"

# (g) move de A (suya): transiciones y bloqueo
call POST "/api/cards/${CARD_A1_ID}/move" "${tmp}/ma.jar" '{"column":"in_progress"}' 200 "A1 todo->in_progress"
expect_body '"column":"in_progress"' "A1 in_progress"
expect_body '"position":1000' "A1 pos in_progress 1000"
expect_body '"blockedReason":null' "A1 sin blockedReason"
expect_body '"previousColumn":null' "A1 sin previousColumn"

call POST "/api/cards/${CARD_A1_ID}/move" "${tmp}/ma.jar" '{"column":"blocked"}' 422 "blocked sin reason"
expect_problem_type "blocked sin reason"
expect_body '"code":"BLOCKED_REASON_REQUIRED"' "blocked sin reason code"

call POST "/api/cards/${CARD_A1_ID}/move" "${tmp}/ma.jar" \
  '{"column":"blocked","reason":"Esperando QA"}' 200 "A1 in_progress->blocked"
expect_body '"column":"blocked"' "A1 blocked"
expect_body '"blockedReason":"Esperando QA"' "A1 blockedReason"
expect_body '"previousColumn":"in_progress"' "A1 previousColumn in_progress"

call POST "/api/cards/${CARD_A1_ID}/move" "${tmp}/ma.jar" '{"column":"completed"}' 422 "blocked->completed inválido"
expect_body '"code":"INVALID_COLUMN_TRANSITION"' "blocked->completed code"
call POST "/api/cards/${CARD_A1_ID}/move" "${tmp}/ma.jar" '{"column":"todo"}' 422 "blocked->todo inválido"
expect_body '"code":"INVALID_COLUMN_TRANSITION"' "blocked->todo code"

call POST "/api/cards/${CARD_A1_ID}/move" "${tmp}/ma.jar" '{"column":"in_progress"}' 200 "A1 blocked->previous in_progress"
expect_body '"column":"in_progress"' "A1 desbloqueada in_progress"
expect_body '"blockedReason":null' "A1 desbloqueada blockedReason null"
expect_body '"previousColumn":null' "A1 desbloqueada previousColumn null"

call POST "/api/cards/${CARD_A1_ID}/move" "${tmp}/ma.jar" '{"column":"completed"}' 200 "A1 in_progress->completed"
expect_body '"column":"completed"' "A1 completed"
call POST "/api/cards/${CARD_A1_ID}/move" "${tmp}/ma.jar" '{"column":"blocked","reason":"x"}' 422 "completed->blocked inválido"
expect_body '"code":"INVALID_COLUMN_TRANSITION"' "completed->blocked code"
call POST "/api/cards/${CARD_A1_ID}/move" "${tmp}/ma.jar" '{"column":"todo"}' 200 "A1 completed->todo"
expect_body '"column":"todo"' "A1 todo reabierta"
call POST "/api/cards/${CARD_A1_ID}/move" "${tmp}/ma.jar" '{"column":"todo","reason":"no"}' 422 "reason en no bloqueado"
expect_problem_type "reason no bloqueado"
expect_body '"code":"VALIDATION_ERROR"' "reason no bloqueado code"
call POST "/api/cards/${CARD_B_ID}/move" "${tmp}/ma.jar" '{"column":"in_progress"}' 404 "memberA mueve tarjeta B"
expect_body '"code":"NOT_FOUND"' "memberA mueve B code"
echo "OK: (g) transiciones y bloqueo/desbloqueo correctos; reason obligatorio en blocked y prohibido fuera de blocked"

# (h) posiciones: lead crea C asignada a A y mueve C a todo position 0
call POST "/api/teams/${TEAM_ID}/cards" "${tmp}/lead.jar" \
  "$(printf '{"title":"Tarea C %s","assigneeId":"%s"}' "${RUN_ID}" "${MA_ID}")" 201 "lead crea tarjeta C"
expect_body '"position":3000' "C position 3000"
CARD_C_ID="$(json_id)"

call POST "/api/cards/${CARD_C_ID}/move" "${tmp}/lead.jar" '{"column":"todo","position":0}' 200 "mover C a todo pos 0"
expect_body '"position":1000' "C position 1000"

call GET "/api/teams/${TEAM_ID}/board" "${tmp}/lead.jar" "" 200 "board lead orden todo"
node -e 'const fs=require("fs");const b=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));const ids=b.cards.map(c=>c.id);const pos=b.cards.map(c=>c.position);const exp=process.argv.slice(2);if(JSON.stringify(ids)!==JSON.stringify(exp)){console.error("orden inesperado",ids,exp);process.exit(1);}if(!pos.every((p,i)=>p===(i+1)*1000)){console.error("posiciones inesperadas",pos);process.exit(1);}' \
  "${tmp}/body" "${CARD_C_ID}" "${CARD_B_ID}" "${CARD_A1_ID}" || fail "orden/posiciones de todo inesperados: ${BODY}"
echo "OK: (h) 3 tarjetas en todo; mover C con position 0 -> orden C,B,A1 y posiciones 1000,2000,3000"

# (i) lead mueve tarjeta de un member (B)
call POST "/api/cards/${CARD_B_ID}/move" "${tmp}/lead.jar" '{"column":"in_progress"}' 200 "lead mueve tarjeta de B"
expect_body '"column":"in_progress"' "lead mueve B in_progress"
echo "OK: (i) lead mueve tarjeta de member -> 200"

# (j) permisos: lead ajeno/board 404, admin board 403, admin GET card 404, sin sesión 401
call GET "/api/cards/${CARD_A1_ID}" "${tmp}/otherlead.jar" "" 404 "lead ajeno GET tarjeta"
expect_body '"code":"NOT_FOUND"' "lead ajeno GET tarjeta code"
call GET "/api/teams/${TEAM_ID}/board" "${tmp}/otherlead.jar" "" 404 "lead ajeno board"
expect_body '"code":"NOT_FOUND"' "lead ajeno board code"
call GET "/api/teams/${TEAM_ID}/board" "${tmp}/admin.jar" "" 403 "admin board"
expect_problem_type "admin board"
expect_body '"code":"FORBIDDEN"' "admin board code"
call GET "/api/cards/${CARD_A1_ID}" "${tmp}/admin.jar" "" 404 "admin GET tarjeta"
expect_body '"code":"NOT_FOUND"' "admin GET tarjeta code"
call GET "/api/teams/${TEAM_ID}/board" "" "" 401 "board sin sesión"
expect_body '"code":"AUTH_REQUIRED"' "board sin sesión code"
call GET "/api/cards/${CARD_A1_ID}" "" "" 401 "card sin sesión"
expect_body '"code":"AUTH_REQUIRED"' "card sin sesión code"
echo "OK: (j) lead ajeno 404; admin board 403 y admin GET card 404; sin sesión 401"

# (k) cerrar sprint: C completada queda en cerrado; A1 y B pasan al temporal
call POST "/api/cards/${CARD_C_ID}/move" "${tmp}/lead.jar" '{"column":"completed"}' 200 "mover C a completed"
call POST "/api/teams/${TEAM_ID}/sprints/${SPRINT_ID}/close" "${tmp}/lead.jar" "" 200 "cerrar sprint activo"
expect_body '"movedCards":2' "close movedCards 2"
NEW_ACTIVE_ID="$(printf '%s' "${BODY}" | sed -n 's/.*"active":{"id":"\([^"]*\)".*/\1/p')"
[ -n "${NEW_ACTIVE_ID}" ] || fail "no se pudo extraer el nuevo sprint activo"

call PATCH "/api/cards/${CARD_C_ID}" "${tmp}/lead.jar" '{"title":"Cerrada"}' 409 "PATCH tarjeta en sprint cerrado"
expect_problem_type "PATCH cerrada"
expect_body '"code":"SPRINT_CLOSED"' "PATCH cerrada code"
call POST "/api/cards/${CARD_C_ID}/move" "${tmp}/lead.jar" '{"column":"todo"}' 409 "move tarjeta en sprint cerrado"
expect_problem_type "move cerrada"
expect_body '"code":"SPRINT_CLOSED"' "move cerrada code"
call GET "/api/cards/${CARD_C_ID}" "${tmp}/lead.jar" "" 200 "lead GET tarjeta cerrada"
expect_body '"column":"completed"' "lead GET cerrada column"
call GET "/api/cards/${CARD_C_ID}" "${tmp}/ma.jar" "" 404 "memberA GET su tarjeta cerrada"
expect_body '"code":"NOT_FOUND"' "memberA GET cerrada code"
call GET "/api/cards/${CARD_A1_ID}" "${tmp}/ma.jar" "" 200 "memberA GET su tarjeta movida al nuevo activo"
expect_body "\"sprintId\":\"${NEW_ACTIVE_ID}\"" "A1 en nuevo sprint activo"
echo "OK: (k) cierre mueve 2 tarjetas; PATCH/move en cerrado 409 SPRINT_CLOSED; lead GET cerrada 200; member GET cerrada 404"

# (l) equipo nuevo sin sprint
call GET "/api/teams/${EMPTY_TEAM_ID}/board" "${tmp}/ma.jar" "" 200 "board equipo vacío member"
expect_body '"sprint":null' "board vacío sprint null"
expect_body '"cards":[]' "board vacío cards []"
expect_body '"nextSprint":null' "board vacío nextSprint null"
call POST "/api/teams/${EMPTY_TEAM_ID}/cards" "${tmp}/lead.jar" \
  "$(printf '{"title":"Sin sprint %s"}' "${RUN_ID}")" 409 "crear tarjeta sin sprint"
expect_problem_type "crear sin sprint"
expect_body '"code":"NO_ACTIVE_SPRINT"' "crear sin sprint code"
echo "OK: (l) equipo sin sprint -> board member sprint null cards []; lead POST cards 409 NO_ACTIVE_SPRINT"

# (m) auditoría de tarjetas
call GET "/api/audit?entity=card&teamId=${TEAM_ID}&pageSize=200" "${tmp}/admin.jar" "" 200 "audit cards"
expect_body '"action":"create"' "audit cards create"
expect_body '"action":"update"' "audit cards update"
expect_body "\"actorEmail\":\"${MA_EMAIL}\"" "audit cards actor memberA"
expect_body "\"actorEmail\":\"${LEAD_EMAIL}\"" "audit cards actor lead"
expect_body '"column":"blocked"' "audit cards columna blocked"
expect_body '"blockedReason":"Esperando QA"' "audit cards blockedReason"
expect_body '"previousColumn":"in_progress"' "audit cards previousColumn"
expect_body '"position":1000' "audit cards position 1000"
expect_body "\"sprintId\":\"${SPRINT_ID}\"" "audit cards sprintId"
reject_body '$argon2' "audit cards sin argon"
reject_body 'token_hash' "audit cards sin token_hash"
reject_body 'password_hash' "audit cards sin password_hash"
reject_body 'session_id' "audit cards sin session_id"
echo "OK: (m) auditoría entity=card con actores, column/position/blocked y sin secretos"

echo "SMOKE CARDS: todo OK"
