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

RUN_ID="$(date +%s)-$$"

call POST /api/auth/login "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}")" 200 "login admin"
call GET /api/me "${tmp}/admin.jar" "" 200 "GET /me admin"
ADMIN_ID="$(json_id)"
[ -n "${ADMIN_ID}" ] || fail "no se pudo obtener ADMIN_ID"

create_user() { # email password -> id (deja BODY del POST)
  local email="$1" password="$2"
  call POST /api/admin/users "${tmp}/admin.jar" \
    "$(printf '{"email":"%s","password":"%s"}' "${email}" "${password}")" 201 "crear usuario ${email}"
}
create_team() { # name -> id
  call POST /api/admin/teams "${tmp}/admin.jar" \
    "$(printf '{"name":"%s","timezone":"America/Mexico_City"}' "$1")" 201 "crear equipo $1"
}

# Usuarios y equipos
P_EMAIL="succ-p-${RUN_ID}@example.com"; P_PASSWORD="SuccPassP123!"
S_EMAIL="succ-s-${RUN_ID}@example.com"; S_PASSWORD="SuccPassS123!"
M_EMAIL="succ-m-${RUN_ID}@example.com"; M_PASSWORD="SuccPassM123!"
X_EMAIL="succ-x-${RUN_ID}@example.com"; X_PASSWORD="SuccPassX123!"
P2_EMAIL="succ-p2-${RUN_ID}@example.com"; P2_PASSWORD="SuccPassP2123!"
S2_EMAIL="succ-s2-${RUN_ID}@example.com"; S2_PASSWORD="SuccPassS2123!"
P3_EMAIL="succ-p3-${RUN_ID}@example.com"; P3_PASSWORD="SuccPassP3123!"
S3_EMAIL="succ-s3-${RUN_ID}@example.com"; S3_PASSWORD="SuccPassS3123!"
P4_EMAIL="succ-p4-${RUN_ID}@example.com"; P4_PASSWORD="SuccPassP4123!"
S4_EMAIL="succ-s4-${RUN_ID}@example.com"; S4_PASSWORD="SuccPassS4123!"
S4B_EMAIL="succ-s4b-${RUN_ID}@example.com"; S4B_PASSWORD="SuccPassS4B123!"

create_user "${P_EMAIL}" "${P_PASSWORD}"; P_ID="$(json_id)"
create_user "${S_EMAIL}" "${S_PASSWORD}"; S_ID="$(json_id)"
create_user "${M_EMAIL}" "${M_PASSWORD}"; M_ID="$(json_id)"
create_user "${X_EMAIL}" "${X_PASSWORD}"; X_ID="$(json_id)"
create_user "${P2_EMAIL}" "${P2_PASSWORD}"; P2_ID="$(json_id)"
create_user "${S2_EMAIL}" "${S2_PASSWORD}"; S2_ID="$(json_id)"
create_user "${P3_EMAIL}" "${P3_PASSWORD}"; P3_ID="$(json_id)"
create_user "${S3_EMAIL}" "${S3_PASSWORD}"; S3_ID="$(json_id)"
create_user "${P4_EMAIL}" "${P4_PASSWORD}"; P4_ID="$(json_id)"
create_user "${S4_EMAIL}" "${S4_PASSWORD}"; S4_ID="$(json_id)"
create_user "${S4B_EMAIL}" "${S4B_PASSWORD}"; S4B_ID="$(json_id)"

TEAM1_NAME="Equipo Sucesion ${RUN_ID}"
create_team "${TEAM1_NAME}"; TEAM1="$(json_id)"
create_team "Equipo SinPrincipal ${RUN_ID}"; TEAM_NP="$(json_id)"
create_team "Equipo Relevo ${RUN_ID}"; TEAM2="$(json_id)"
create_team "Equipo SinSucesor ${RUN_ID}"; TEAM3="$(json_id)"
create_team "Equipo SucesorDesact ${RUN_ID}"; TEAM4="$(json_id)"

# (a) Principal: asignar, repetir/otro -> 409, kind inválido -> 422, sucesor del principal -> 422
call POST "/api/admin/teams/${TEAM1}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${P_ID}")" 200 "P principal"
expect_body "\"userId\":\"${P_ID}\"" "P principal userId"
expect_body '"role":"lead"' "P principal role"
expect_body '"leadKind":"principal"' "P principal leadKind"

call POST "/api/admin/teams/${TEAM1}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${P_ID}")" 409 "repetir principal mismo usuario"
expect_problem_type "repetir principal"
expect_body '"code":"PRIMARY_LEAD_ALREADY_ASSIGNED"' "repetir principal code"

call POST "/api/admin/teams/${TEAM1}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${X_ID}")" 409 "segundo principal otro usuario"
expect_body '"code":"PRIMARY_LEAD_ALREADY_ASSIGNED"' "segundo principal code"

call POST "/api/admin/teams/${TEAM1}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"otro"}' "${X_ID}")" 422 "kind inválido"
expect_problem_type "kind inválido"
expect_body '"code":"VALIDATION_ERROR"' "kind inválido code"

call POST "/api/admin/teams/${TEAM1}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"sucesor"}' "${P_ID}")" 422 "principal como sucesor"
expect_body '"code":"VALIDATION_ERROR"' "principal como sucesor code"

call POST "/api/admin/teams/${TEAM1}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${ADMIN_ID}")" 409 "admin como lead"
expect_body '"code":"ADMIN_NOT_MEMBER"' "admin como lead code"
echo "OK: (a) P principal 200; repetir/otro principal 409; kind inválido 422; principal como sucesor 422; admin 409"

# (b) Sucesor: exige principal, máximo 1, idempotente
call POST "/api/admin/teams/${TEAM_NP}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"sucesor"}' "${X_ID}")" 409 "sucesor sin principal"
expect_body '"code":"PRIMARY_LEAD_REQUIRED"' "sucesor sin principal code"

call POST "/api/admin/teams/${TEAM1}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"sucesor"}' "${S_ID}")" 200 "S sucesor"
expect_body "\"userId\":\"${S_ID}\"" "S sucesor userId"
expect_body '"leadKind":"sucesor"' "S sucesor leadKind"

call POST "/api/admin/teams/${TEAM1}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"sucesor"}' "${M_ID}")" 409 "segundo sucesor"
expect_problem_type "segundo sucesor"
expect_body '"code":"SUCCESSOR_ALREADY_ASSIGNED"' "segundo sucesor code"

call POST "/api/admin/teams/${TEAM1}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"sucesor"}' "${S_ID}")" 200 "S sucesor idempotente"
expect_body '"leadKind":"sucesor"' "S sucesor idempotente leadKind"
echo "OK: (b) sucesor sin principal 409 PRIMARY_LEAD_REQUIRED; S sucesor 200; segundo sucesor 409; idempotente 200"

# (c) El sucesor S actúa como lead
call POST /api/auth/login "${tmp}/s.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${S_EMAIL}" "${S_PASSWORD}")" 200 "login S"
call POST "/api/teams/${TEAM1}/invitations" "${tmp}/s.jar" \
  "$(printf '{"email":"invite-s-%s@example.com"}' "${RUN_ID}")" 201 "S invita como lead"
expect_body '"inviteUrl"' "S invitación inviteUrl"
call GET "/api/teams/${TEAM1}/board" "${tmp}/s.jar" "" 200 "S board como lead"
expect_body '"role":"lead"' "S board role lead"
echo "OK: (c) sucesor S actúa como lead (invitación 201, board role lead)"

# Preparar sesión de P (principal) antes del promote
call POST /api/auth/login "${tmp}/p.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${P_EMAIL}" "${P_PASSWORD}")" 200 "login P"

# (d) Promote S: S principal, P fuera; promote de no-sucesor -> 404
call POST "/api/admin/teams/${TEAM1}/leads/${S_ID}/promote" "${tmp}/admin.jar" "" 200 "promote S"
expect_body "\"userId\":\"${S_ID}\"" "promote S userId"
expect_body '"role":"lead"' "promote S role"
expect_body '"leadKind":"principal"' "promote S leadKind"
expect_body "\"teamId\":\"${TEAM1}\"" "promote S teamId"

call GET /api/me "${tmp}/p.jar" "" 200 "GET /me P tras promote"
expect_body '"memberships":[]' "P sin equipos tras promote"
call GET "/api/teams/${TEAM1}/sprints" "${tmp}/p.jar" "" 404 "P intenta acción de lead tras promote"
expect_body '"code":"NOT_FOUND"' "P acción lead 404"

call POST "/api/admin/teams/${TEAM1}/leads/${X_ID}/promote" "${tmp}/admin.jar" "" 404 "promote de no-sucesor"
expect_body '"code":"NOT_FOUND"' "promote no-sucesor code"
call POST "/api/admin/teams/${TEAM1}/leads/${P_ID}/promote" "${tmp}/admin.jar" "" 404 "promote de ex-principal"
expect_body '"code":"NOT_FOUND"' "promote ex-principal code"
echo "OK: (d) promote S 200 principal; P sin membresía (/me []) y acción lead 404; promote de no-sucesor 404"

# (e) DELETE principal sin sucesor -> 409; con sucesor M -> 204 y M principal
call DELETE "/api/admin/teams/${TEAM1}/leads/${S_ID}" "${tmp}/admin.jar" "" 409 "retirar principal sin sucesor"
expect_problem_type "retirar principal sin sucesor"
expect_body '"code":"PRIMARY_LEAD_REQUIRED"' "retirar principal sin sucesor code"

call POST "/api/admin/teams/${TEAM1}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"sucesor"}' "${M_ID}")" 200 "M sucesor"
expect_body '"leadKind":"sucesor"' "M sucesor leadKind"

call DELETE "/api/admin/teams/${TEAM1}/leads/${S_ID}" "${tmp}/admin.jar" "" 204 "retirar principal S con relevo M"
call POST /api/auth/login "${tmp}/m.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${M_EMAIL}" "${M_PASSWORD}")" 200 "login M"
call POST "/api/teams/${TEAM1}/invitations" "${tmp}/m.jar" \
  "$(printf '{"email":"invite-m-%s@example.com"}' "${RUN_ID}")" 201 "M (principal) invita como lead"
call GET "/api/teams/${TEAM1}/board" "${tmp}/s.jar" "" 404 "S fuera del equipo tras retiro"
expect_body '"code":"NOT_FOUND"' "S fuera del equipo code"
echo "OK: (e) retirar principal sin sucesor 409; con M sucesor 204; M principal actúa como lead; S fuera"

# (f) Desactivación con relevo
# Equipo 2: P2 principal + S2 sucesor -> desactivar P2 promueve a S2
call POST "/api/admin/teams/${TEAM2}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${P2_ID}")" 200 "P2 principal"
call POST "/api/admin/teams/${TEAM2}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"sucesor"}' "${S2_ID}")" 200 "S2 sucesor"
call PATCH "/api/admin/users/${P2_ID}" "${tmp}/admin.jar" '{"isActive":false}' 200 "desactivar P2 con sucesor"
expect_body '"isActive":false' "desactivar P2 flag"
call POST /api/auth/login "${tmp}/s2.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${S2_EMAIL}" "${S2_PASSWORD}")" 200 "login S2"
call GET "/api/teams/${TEAM2}/sprints" "${tmp}/s2.jar" "" 200 "S2 principal actúa como lead"
call GET /api/me "${tmp}/s2.jar" "" 200 "GET /me S2 tras relevo"
expect_body "\"teamId\":\"${TEAM2}\"" "S2 pertenece al equipo"
expect_body "\"role\":\"lead\"" "S2 role lead"

# Equipo 3: P3 principal sin sucesor -> 409 y sin cambios; luego con S3 -> 200
call POST "/api/admin/teams/${TEAM3}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${P3_ID}")" 200 "P3 principal"
call PATCH "/api/admin/users/${P3_ID}" "${tmp}/admin.jar" '{"isActive":false}' 409 "desactivar P3 sin sucesor"
expect_problem_type "desactivar P3 sin sucesor"
expect_body '"code":"PRIMARY_LEAD_REQUIRED"' "desactivar P3 sin sucesor code"
call GET "/api/admin/users/${P3_ID}" "${tmp}/admin.jar" "" 200 "P3 sigue activo tras 409"
expect_body '"isActive":true' "P3 sigue activo flag"
call POST /api/auth/login "${tmp}/p3.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${P3_EMAIL}" "${P3_PASSWORD}")" 200 "login P3 tras 409"
call POST "/api/admin/teams/${TEAM3}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"sucesor"}' "${S3_ID}")" 200 "S3 sucesor"
call PATCH "/api/admin/users/${P3_ID}" "${tmp}/admin.jar" '{"isActive":false}' 200 "desactivar P3 con S3"
call POST /api/auth/login "${tmp}/s3.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${S3_EMAIL}" "${S3_PASSWORD}")" 200 "login S3"
call GET "/api/teams/${TEAM3}/sprints" "${tmp}/s3.jar" "" 200 "S3 principal actúa como lead"

# Equipo 4: desactivar sucesor S4 libera el cupo
call POST "/api/admin/teams/${TEAM4}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${P4_ID}")" 200 "P4 principal"
call POST "/api/admin/teams/${TEAM4}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"sucesor"}' "${S4_ID}")" 200 "S4 sucesor"
call PATCH "/api/admin/users/${S4_ID}" "${tmp}/admin.jar" '{"isActive":false}' 200 "desactivar sucesor S4"
expect_body '"isActive":false' "desactivar S4 flag"
call POST "/api/admin/teams/${TEAM4}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"sucesor"}' "${S4B_ID}")" 200 "S4B nuevo sucesor tras liberar cupo"
expect_body '"leadKind":"sucesor"' "S4B sucesor leadKind"
echo "OK: (f) desactivar principal con sucesor -> relevo; sin sucesor -> 409 sin cambios; desactivar sucesor libera cupo"

# (g) Auditoría membership con leadKind en before/after y actor admin
call GET "/api/audit?entity=membership&teamId=${TEAM1}&pageSize=200" "${tmp}/admin.jar" "" 200 "audit membership TEAM1"
node -e '
const fs=require("fs");
const p=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const adminId=process.argv[2], adminEmail=process.argv[3];
if(!Array.isArray(p.items)||p.items.length===0){console.error("sin filas membership");process.exit(1);}
for(const e of p.items){
  if(e.actorKind!=="user"||e.actorUserId!==adminId||e.actorEmail!==adminEmail){console.error("actor inesperado",e);process.exit(1);}
}
const has=(pred)=>p.items.some(pred);
if(!has(e=>e.action==="create"&&e.after&&e.after.leadKind==="principal")){console.error("falta create principal");process.exit(1);}
if(!has(e=>e.action==="create"&&e.after&&e.after.leadKind==="sucesor")){console.error("falta create sucesor");process.exit(1);}
if(!has(e=>e.action==="update"&&e.before&&e.before.leadKind==="sucesor"&&e.after&&e.after.leadKind==="principal")){console.error("falta update sucesor->principal");process.exit(1);}
if(!has(e=>e.action==="delete"&&e.before&&e.before.leadKind==="principal"&&e.after===null)){console.error("falta delete principal");process.exit(1);}
for(const e of p.items){ if(e.before&&!"leadKind" in e.before){console.error("before sin leadKind",e);process.exit(1);} if(e.after&&!"leadKind" in e.after){console.error("after sin leadKind",e);process.exit(1);} }
' "${tmp}/body" "${ADMIN_ID}" "${ADMIN_EMAIL}" || fail "auditoría membership TEAM1 inesperada: ${BODY}"
reject_body '$argon2' "audit membership sin argon"
reject_body 'token_hash' "audit membership sin token_hash"
reject_body 'password_hash' "audit membership sin password_hash"
reject_body 'session_id' "audit membership sin session_id"

call GET "/api/audit?entity=membership&teamId=${TEAM2}&pageSize=50" "${tmp}/admin.jar" "" 200 "audit membership TEAM2"
expect_body "\"actorEmail\":\"${ADMIN_EMAIL}\"" "audit TEAM2 actor admin"
expect_body '"leadKind":"principal"' "audit TEAM2 leadKind principal"
expect_body '"leadKind":"sucesor"' "audit TEAM2 leadKind sucesor"
expect_body '"action":"delete"' "audit TEAM2 delete principal"
expect_body '"action":"update"' "audit TEAM2 update sucesor"
echo "OK: (g) auditoría membership con leadKind en before/after, actores admin, relevo update/delete, sin secretos"

# (h) Sin sesión 401, no-admin 403
call POST "/api/admin/teams/${TEAM1}/leads" "" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${X_ID}")" 401 "leads sin sesión"
expect_body '"code":"AUTH_REQUIRED"' "leads sin sesión code"
call POST "/api/admin/teams/${TEAM1}/leads" "${tmp}/m.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${X_ID}")" 403 "leads como no-admin (lead)"
expect_problem_type "leads como no-admin"
expect_body '"code":"FORBIDDEN"' "leads como no-admin code"
call POST "/api/admin/teams/${TEAM1}/leads/${M_ID}/promote" "${tmp}/m.jar" "" 403 "promote como no-admin"
expect_body '"code":"FORBIDDEN"' "promote como no-admin code"
call DELETE "/api/admin/teams/${TEAM1}/leads/${M_ID}" "" "" 401 "delete lead sin sesión"
expect_body '"code":"AUTH_REQUIRED"' "delete lead sin sesión code"
echo "OK: (h) sin sesión 401 AUTH_REQUIRED; no-admin 403 FORBIDDEN"

echo "SMOKE LEAD SUCCESSION: todo OK"
