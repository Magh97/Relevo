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

json_id() {
  printf '%s' "${BODY}" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p'
}

invite_token_from_body() {
  local url
  url="$(printf '%s' "${BODY}" | sed -n 's/.*"inviteUrl":"\([^"]*\)".*/\1/p')"
  printf '%s' "${url##*/}"
}

RUN_ID="$(date +%s)-$$"
LEAD_EMAIL="mem-lead-${RUN_ID}@example.com"
LEAD_PASSWORD="MemLeadPass123!"
MEMBER_EMAIL="mem-member-${RUN_ID}@example.com"
MEMBER_PASSWORD="MemMemberPass123!"
INACTIVE_EMAIL="mem-inactive-${RUN_ID}@example.com"
INACTIVE_PASSWORD="MemInactivePass123!"
SUCCESSOR_EMAIL="mem-successor-${RUN_ID}@example.com"
SUCCESSOR_PASSWORD="MemSuccessorPass123!"
OTHER_EMAIL="mem-other-${RUN_ID}@example.com"
OTHER_PASSWORD="MemOtherPass123!"

call POST /api/auth/login "${tmp}/admin.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${ADMIN_EMAIL}" "${ADMIN_PASSWORD}")" 200 "login admin"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"Equipo Members %s","timezone":"America/Mexico_City"}' "${RUN_ID}")" 201 "crear equipo"
TEAM_ID="$(json_id)"

call POST /api/admin/teams "${tmp}/admin.jar" \
  "$(printf '{"name":"Equipo Ajeno %s","timezone":"America/Mexico_City"}' "${RUN_ID}")" 201 "crear equipo ajeno"
OTHER_TEAM_ID="$(json_id)"

create_user() {
  call POST /api/admin/users "${tmp}/admin.jar" \
    "$(printf '{"email":"%s","password":"%s"}' "$1" "$2")" 201 "crear $1"
}
create_user "${LEAD_EMAIL}" "${LEAD_PASSWORD}"; LEAD_ID="$(json_id)"
create_user "${MEMBER_EMAIL}" "${MEMBER_PASSWORD}"; MEMBER_ID="$(json_id)"
create_user "${INACTIVE_EMAIL}" "${INACTIVE_PASSWORD}"; INACTIVE_ID="$(json_id)"
create_user "${SUCCESSOR_EMAIL}" "${SUCCESSOR_PASSWORD}"; SUCCESSOR_ID="$(json_id)"
create_user "${OTHER_EMAIL}" "${OTHER_PASSWORD}"; OTHER_ID="$(json_id)"

call POST "/api/admin/teams/${TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${LEAD_ID}")" 200 "asignar lead principal"
call POST "/api/admin/teams/${TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"sucesor"}' "${SUCCESSOR_ID}")" 200 "asignar sucesor"
call POST "/api/admin/teams/${OTHER_TEAM_ID}/leads" "${tmp}/admin.jar" \
  "$(printf '{"userId":"%s","kind":"principal"}' "${OTHER_ID}")" 200 "asignar lead ajeno"

call POST /api/auth/login "${tmp}/lead.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${LEAD_EMAIL}" "${LEAD_PASSWORD}")" 200 "login lead"
call POST /api/auth/login "${tmp}/member.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${MEMBER_EMAIL}" "${MEMBER_PASSWORD}")" 200 "login member"
call POST /api/auth/login "${tmp}/other.jar" \
  "$(printf '{"email":"%s","password":"%s"}' "${OTHER_EMAIL}" "${OTHER_PASSWORD}")" 200 "login lead ajeno"

# member e inactivo se unen por invitación
for pair in "${MEMBER_EMAIL}|${tmp}/member.jar" "${INACTIVE_EMAIL}|${tmp}/inactive.jar"; do
  email="${pair%%|*}"
  jar="${pair##*|}"
  if [ "${email}" = "${INACTIVE_EMAIL}" ]; then
    call POST /api/auth/login "${jar}" "$(printf '{"email":"%s","password":"%s"}' "${email}" "${INACTIVE_PASSWORD}")" 200 "login ${email}"
  fi
  call POST "/api/teams/${TEAM_ID}/invitations" "${tmp}/lead.jar" \
    "$(printf '{"email":"%s"}' "${email}")" 201 "invitar ${email}"
  token="$(invite_token_from_body)"
  call POST "/api/invitations/${token}/accept" "${jar}" '{}' 200 "accept ${email}"
done
# desactivar al member inactivo (sigue en el roster con isActive:false)
call PATCH "/api/admin/users/${INACTIVE_ID}" "${tmp}/admin.jar" '{"isActive":false}' 200 "desactivar miembro inactivo"

# lead: roster 200 ordenado por lower(email), con role/leadKind/isActive
call GET "/api/teams/${TEAM_ID}/members" "${tmp}/lead.jar" "" 200 "lead lista miembros"
node -e '
const fs=require("fs");
const roster=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const expectEmails=[process.argv[2],process.argv[3],process.argv[4],process.argv[5]].sort((a,b)=>a.localeCompare(b));
if(!Array.isArray(roster)||roster.length!==4){console.error("roster inesperado",roster);process.exit(1);}
const emails=roster.map(m=>m.email);
if(JSON.stringify(emails)!==JSON.stringify(expectEmails)){console.error("orden/emails inesperados",emails,expectEmails);process.exit(1);}
for(const m of roster){
  if(!m.userId||!m.email||!m.role||!("leadKind" in m)||typeof m.isActive!=="boolean"){console.error("campos incompletos",m);process.exit(1);}
}
const byEmail=Object.fromEntries(roster.map(m=>[m.email,m]));
const lead=byEmail[process.argv[2]], succ=byEmail[process.argv[3]], mem=byEmail[process.argv[4]], inact=byEmail[process.argv[5]];
if(!lead||lead.role!=="lead"||lead.leadKind!=="principal"||lead.isActive!==true){console.error("lead inesperado",lead);process.exit(1);}
if(!succ||succ.role!=="lead"||succ.leadKind!=="sucesor"||succ.isActive!==true){console.error("sucesor inesperado",succ);process.exit(1);}
if(!mem||mem.role!=="member"||mem.leadKind!==null||mem.isActive!==true){console.error("member inesperado",mem);process.exit(1);}
if(!inact||inact.role!=="member"||inact.leadKind!==null||inact.isActive!==false){console.error("inactivo inesperado",inact);process.exit(1);}
' "${tmp}/body" "${LEAD_EMAIL}" "${SUCCESSOR_EMAIL}" "${MEMBER_EMAIL}" "${INACTIVE_EMAIL}" || fail "roster inesperado: ${BODY}"

# admin: roster 200 ordenado por lower(email), incluye inactivos y roles
call GET "/api/admin/teams/${TEAM_ID}/members" "${tmp}/admin.jar" "" 200 "admin lista miembros"
node -e '
const fs=require("fs");
const roster=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const expectEmails=[process.argv[2],process.argv[3],process.argv[4],process.argv[5]].sort((a,b)=>a.localeCompare(b));
if(!Array.isArray(roster)||roster.length!==4){console.error("roster admin inesperado",roster);process.exit(1);}
const emails=roster.map(m=>m.email);
if(JSON.stringify(emails)!==JSON.stringify(expectEmails)){console.error("orden/emails admin inesperados",emails,expectEmails);process.exit(1);}
for(const m of roster){
  if(!m.userId||!m.email||!m.role||!("leadKind" in m)||typeof m.isActive!=="boolean"){console.error("campos admin incompletos",m);process.exit(1);}
}
const byEmail=Object.fromEntries(roster.map(m=>[m.email,m]));
const lead=byEmail[process.argv[2]], succ=byEmail[process.argv[3]], mem=byEmail[process.argv[4]], inact=byEmail[process.argv[5]];
if(!lead||lead.role!=="lead"||lead.leadKind!=="principal"||lead.isActive!==true){console.error("lead admin inesperado",lead);process.exit(1);}
if(!succ||succ.role!=="lead"||succ.leadKind!=="sucesor"||succ.isActive!==true){console.error("sucesor admin inesperado",succ);process.exit(1);}
if(!mem||mem.role!=="member"||mem.leadKind!==null||mem.isActive!==true){console.error("member admin inesperado",mem);process.exit(1);}
if(!inact||inact.role!=="member"||inact.leadKind!==null||inact.isActive!==false){console.error("inactivo admin inesperado",inact);process.exit(1);}
' "${tmp}/body" "${LEAD_EMAIL}" "${SUCCESSOR_EMAIL}" "${MEMBER_EMAIL}" "${INACTIVE_EMAIL}" || fail "roster admin inesperado: ${BODY}"

# admin roster: lead/member 403, sin sesión 401, equipo inexistente 404
call GET "/api/admin/teams/${TEAM_ID}/members" "${tmp}/lead.jar" "" 403 "lead admin roster"
if ! grep -q '"code":"FORBIDDEN"' "${tmp}/body"; then fail "lead admin roster code: ${BODY}"; fi
call GET "/api/admin/teams/${TEAM_ID}/members" "${tmp}/member.jar" "" 403 "member admin roster"
if ! grep -q '"code":"FORBIDDEN"' "${tmp}/body"; then fail "member admin roster code: ${BODY}"; fi
call GET "/api/admin/teams/${TEAM_ID}/members" "" "" 401 "sin sesión admin roster"
if ! grep -q '"code":"AUTH_REQUIRED"' "${tmp}/body"; then fail "sin sesión admin roster code: ${BODY}"; fi
call GET "/api/admin/teams/00000000-0000-4000-8000-ffffffffffff/members" "${tmp}/admin.jar" "" 404 "admin roster equipo inexistente"
if ! grep -q '"code":"NOT_FOUND"' "${tmp}/body"; then fail "admin roster equipo inexistente code: ${BODY}"; fi

# member 403; admin/no-miembro/lead ajeno 404; sin sesión 401
call GET "/api/teams/${TEAM_ID}/members" "${tmp}/member.jar" "" 403 "member lista miembros"
if ! grep -q '"code":"FORBIDDEN"' "${tmp}/body"; then fail "member roster code: ${BODY}"; fi
call GET "/api/teams/${TEAM_ID}/members" "${tmp}/admin.jar" "" 404 "admin lista miembros"
if ! grep -q '"code":"NOT_FOUND"' "${tmp}/body"; then fail "admin roster code: ${BODY}"; fi
call GET "/api/teams/${TEAM_ID}/members" "${tmp}/other.jar" "" 404 "lead ajeno lista miembros"
if ! grep -q '"code":"NOT_FOUND"' "${tmp}/body"; then fail "lead ajeno roster code: ${BODY}"; fi
call GET "/api/teams/${TEAM_ID}/members" "" "" 401 "sin sesión lista miembros"
if ! grep -q '"code":"AUTH_REQUIRED"' "${tmp}/body"; then fail "sin sesión roster code: ${BODY}"; fi
# equipo inexistente -> 404
call GET "/api/teams/00000000-0000-4000-8000-ffffffffffff/members" "${tmp}/lead.jar" "" 404 "equipo inexistente"
if ! grep -q '"code":"NOT_FOUND"' "${tmp}/body"; then fail "equipo inexistente code: ${BODY}"; fi
echo "SMOKE MEMBERS: todo OK"
