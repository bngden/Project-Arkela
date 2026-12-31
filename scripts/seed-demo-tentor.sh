#!/usr/bin/env bash
# Seed alur tentor lewat API asli: siswa+alamat -> kontrak -> bursa -> tentor ditetapkan -> kunci jadwal -> sesi.
# Hanya untuk dev lokal. Idempoten sebagian: kontrak baru dibuat tiap dijalankan.
# Wajib: DEMO_PASSWORD (password akun demo). Opsional: API (default http://127.0.0.1:8080), TENANT (default demo).
set -euo pipefail
API="${API:-http://127.0.0.1:8080}"; TENANT="${TENANT:-demo}"
: "${DEMO_PASSWORD:?isi DEMO_PASSWORD}"
BRANCH="${BRANCH:-0193a000-0000-7000-8000-000000000010}"
FAMILY="${FAMILY:-01a282a6-7658-7e1f-a465-96721254fe36}"      # Keluarga Fadly (parent = ortu@)
TUTOR="${TUTOR:-0193a000-0000-7000-8000-000000000203}"         # profil tentor demo
START="${START:-$(date -d 'next monday' +%F)}"

jq_() { python3 -c "import sys,json;d=json.load(sys.stdin);print(eval(sys.argv[1]))" "$1"; }
login() { curl -sf -X POST "$API/api/v1/auth/login" -H "X-Tenant-Slug: $TENANT" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$1\",\"password\":\"$DEMO_PASSWORD\",\"device_label\":\"seed\"}" | jq_ "d.get('access_token') or d['data']['access_token']"; }
call() {
  curl -s -X "$1" "$API$2" -H "Authorization: Bearer $TOK" -H "X-Tenant-Slug: $TENANT" -H 'Content-Type: application/json' \
    -H "Idempotency-Key: $(python3 -c 'import uuid;print(uuid.uuid4())')" ${3:+-d "$3"}; }

TOK=$(login staf@demo.arkela.local)
echo "# paket"; PKG=$(call GET "/api/v1/packages?limit=50" | jq_ "[p['id'] for p in d['data'] if p['code']=='REG-8'][0]")
echo "$PKG"
echo "# subjek"; SUBJ=$(call GET "/api/v1/subjects" | jq_ "[s['id'] for s in d['data'] if s['code']=='MAT'][0]")
echo "# siswa+alamat (pakai yang sudah ada bila ada)"
FAM=$(call GET "/api/v1/families/$FAMILY")
STU=$(printf '%s' "$FAM" | jq_ "next((s['id'] for s in d.get('students',[]) if s['full_name']=='Fadly Rizky'),'')")
[ -n "$STU" ] || STU=$(call POST /api/v1/students "{\"family_id\":\"$FAMILY\",\"full_name\":\"Fadly Rizky\",\"gender\":\"male\",\"school\":\"SMPN 5 Yogyakarta\",\"grade\":\"8\"}" | jq_ "d['id']")
ADR=$(printf '%s' "$FAM" | jq_ "next((a['id'] for a in d.get('addresses',[]) if a.get('is_default')),'')")
[ -n "$ADR" ] || ADR=$(call POST "/api/v1/families/$FAMILY/addresses" '{"label":"Rumah","address_text":"Jl. Kaliurang Km 5, Sleman","district":"Depok","city":"Sleman","is_default":true}' | jq_ "d['addresses'][0]['id']")
echo "siswa=$STU alamat=$ADR"
echo "# kontrak (draft->open lewat bursa)"
BODY=$(python3 - <<E
import json
print(json.dumps({"branch_id":"$BRANCH","family_id":"$FAMILY","student_ids":["$STU"],"package_id":"$PKG","subject_ids":["$SUBJ"],
 "mode":"home_visit","family_address_id":"$ADR","schedule_type":"fixed",
 "schedule":[{"weekday":1,"start_time":"15:00","end_time":"16:30"},{"weekday":4,"start_time":"15:00","end_time":"16:30"}],
 "start_date":"$START"}))
E
)
CON=$(call POST /api/v1/contracts "$BODY" | tee /dev/stderr | jq_ "d['id']")
echo "kontrak=$CON"
echo "# bursa (job order)"; JO=$(call POST "/api/v1/contracts/$CON/job-order" '{}' | tee /dev/stderr | jq_ "d['id']")
echo "# tentor melamar (login OTP; di dev WA belum aktif, kode diambil dari outbox identity_db)"
ADMIN_TOK=$TOK
curl -s -X POST "$API/api/v1/auth/otp/request" -H "X-Tenant-Slug: $TENANT" -H 'Content-Type: application/json' -d "{\"phone\":\"${TUTOR_PHONE:-6281200000001}\"}" >/dev/null
sleep 1
CODE=$(sudo -u postgres psql -d identity_db -Atc "select payload->'data'->>'code' from outbox_events where type='auth.otp_requested' order by created_at desc limit 1")
TOK=$(curl -sf -X POST "$API/api/v1/auth/otp/verify" -H "X-Tenant-Slug: $TENANT" -H 'Content-Type: application/json' \
  -d "{\"phone\":\"${TUTOR_PHONE:-6281200000001}\",\"code\":\"$CODE\",\"device_label\":\"seed\"}" | jq_ "d.get('access_token') or d['data']['access_token']")
call POST "/api/v1/job-orders/$JO/applications" '{"note":"Siap mengajar","proposed_time":"Senin dan Kamis 15.00"}'; echo
TOK=$ADMIN_TOK
echo "# tetapkan tentor"; call POST "/api/v1/job-orders/$JO/assign" "{\"tutor_id\":\"$TUTOR\"}"; echo
echo "# kunci jadwal (tunggu event job_order.filled sampai kontrak memegang tentor)"; sleep 5; call POST "/api/v1/contracts/$CON/schedule/confirm" '{}'; echo
echo "# sesi"; sleep 3; call GET "/api/v1/sessions?limit=50" | jq_ "len(d['items'])"
