#!/usr/bin/env bash
# Resets only the named disposable PostgreSQL CI fixture between suites.
set -euo pipefail
cd "$(dirname "$0")/../apps/api"
[[ "${DATABASE_URL:-}" =~ ^postgresql://[^@]+@127\.0\.0\.1:[0-9]+/dopmart_qa_seller$ ]] || exit 2
export DOPMART_DB_PROFILE=environment
export DOP_GROUP_PARITY_FIXTURE=1 DOP_QA_ORDER_WORKLIST=1 DOP_SELLER_CHECKOUT_FIXTURE=1
export DOP_PREPAID_FIXTURE=1 DOP_PREPAID_API=http://127.0.0.1:3000/api
export DOP_VOUCHER_FIXTURE=1 DOP_VOUCHER_API="$DOP_PREPAID_API"
export DOP_GROUP_CART_FIXTURE=1 DOP_GROUP_CART_API="$DOP_PREPAID_API"
export DOP_RATE_FIXTURE=1 DOP_RATE_API="$DOP_PREPAID_API"
image_root=
guest_db=
# Only manage a unique database created by this invocation on the guarded CI server.
guest_database() {
  DATABASE_URL="$seller_url" node --input-type=module - "$1" "$2" <<'JS'
import { Client } from 'pg';
const [action, name] = process.argv.slice(2);
if (!['CREATE', 'DROP'].includes(action) || !/^dopmart_qa_guest_[a-f0-9]{24}$/.test(name)) process.exit(2);
const db = new Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query(`${action} DATABASE "${name}"`);
} finally {
  await db.end();
}
JS
}
stop_api() {
  if [[ -n "${admin_preview_pid:-}" ]]; then
    kill "$admin_preview_pid" 2>/dev/null || true
    wait "$admin_preview_pid" || true
    unset admin_preview_pid
  fi
  if [[ -n "${preview_pid:-}" ]]; then
    kill "$preview_pid" 2>/dev/null || true
    wait "$preview_pid" || true
    unset preview_pid
  fi
  if [[ -n "${replica_pid:-}" ]]; then
    kill "$replica_pid" 2>/dev/null || true
    wait "$replica_pid" || true
    unset replica_pid DOP_REALTIME_STREAM_API
  fi
  if [[ -n "${pid:-}" ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" || true
    unset pid
  fi
  if [[ -n "${api_log:-}" ]]; then
    rm -f "$api_log"
    unset api_log
  fi
  if [[ -n "${replica_log:-}" ]]; then
    rm -f "$replica_log"
    unset replica_log
  fi
  if [[ -n "${image_root:-}" ]]; then
    [[ "$image_root" == /tmp/dopmart-image-qa.* ]] && rm -rf -- "$image_root"
    unset image_root DOP_DISPOSABLE_IMAGE_QA DOP_IMAGE_QA_EMAIL DOP_IMAGE_QA_PASSWORD DOP_IMAGE_QA_ORIGIN PRODUCT_IMAGES_ROOT CLASSIFIED_IMAGES_ROOT
  fi
}
wait_for_api() {
  local process_id=$1 endpoint=$2 startup_log=$3 deadline=$((SECONDS+45))
  while (( SECONDS < deadline )); do
    if ! kill -0 "$process_id" 2>/dev/null; then break; fi
    if curl --connect-timeout 1 --max-time 2 -fsS "$endpoint/categories" >/dev/null 2>&1 &&
       kill -0 "$process_id" 2>/dev/null; then
      return 0
    fi
    sleep 1
  done
  echo "API QA không sẵn sàng: $endpoint" >&2
  tail -n 80 "$startup_log" >&2
  return 1
}
start_api() {
  api_log=$(mktemp)
  node dist/src/main.js > "$api_log" 2>&1 &
  pid=$!
  wait_for_api "$pid" "$DOP_PREPAID_API" "$api_log"
}
run_integration() {
  local suite=$1 log
  start_api
  if [[ "$suite" == customer-realtime ]]; then
    # Verify LISTEN/NOTIFY with two independently running API processes.
    replica_log=$(mktemp)
    PORT=3001 API_HOST=127.0.0.1 node dist/src/main.js > "$replica_log" 2>&1 &
    replica_pid=$!
    export DOP_REALTIME_STREAM_API=http://127.0.0.1:3001/api
    wait_for_api "$replica_pid" "$DOP_REALTIME_STREAM_API" "$replica_log"
  fi
  log=$(mktemp)
  timeout 90 node "tests/$suite.integration.mjs" | tee "$log"
  if grep -Eq 'skipped [1-9]|# SKIP' "$log"; then exit 1; fi
  rm -f "$log"
  stop_api
}
seller_url=$DATABASE_URL
trap 'stop_api; if [[ -n "$guest_db" ]]; then guest_database DROP "$guest_db"; fi' EXIT
# Run once on the marked demo schema, before the seller loop resets it.
if [[ "${DOP_PASSKEY_QA:-}" == 1 ]]; then
  echo "Running customer-passkey (V1)"
  node dist/prisma/db-setup.js
  site=http://localhost:4173
  CUSTOMER_PASSKEY_ORIGIN="$site" CUSTOMER_PASSKEY_RP_ID=localhost API_HOST=127.0.0.1 start_api
  (cd ../storefront && DOP_DEV_LAN=0 exec ../../node_modules/.bin/vite preview --host localhost --port 4173 --strictPort) &
  preview_pid=$!
  curl --retry 12 --retry-delay 1 --retry-connrefused -fsS "$site/api/customer/auth-methods" >/dev/null
  kill -0 "$preview_pid"
  DOP_PASSKEY_QA_SITE="$site" DOP_PASSKEY_QA_API="$DOP_PREPAID_API" timeout 180 node ../../qa/customer-passkey.mjs
  stop_api
fi

for suite in admin-order-worklist stock-receipt-pricing pack stock-receipt-cost-adjustment:{0,50} \
  staff-access prepaid-issuance prepaid-checkout combo-prepaid seller-checkout voucher-lifecycle partner-voucher-wallet group-member-tracking group-cart-create home-cart-stock group-cancel customer-order-pagination rate-limit product-image-lifecycle classifieds; do
  echo "Running $suite"
  node dist/prisma/db-setup.js
  report=../../TEST_LOGIN_ACCOUNTS.generated.md
  ADMIN_EMAIL=$(awk -F'`' '/^\| SUPER_ADMIN \|/{print $2; exit}' "$report")
  ADMIN_PASSWORD=$(awk -F'`' '/^\| SUPER_ADMIN \|/{print $4; exit}' "$report")
  [[ -n "$ADMIN_EMAIL" && -n "$ADMIN_PASSWORD" ]]
  export ADMIN_EMAIL ADMIN_PASSWORD DOP_QA_STAFF_EMAIL="$ADMIN_EMAIL" DOP_QA_STAFF_PASSWORD="$ADMIN_PASSWORD"
  export DOP_QA_PACK_DEFAULT=0
  unset OPENING DOP_RECEIPT_UI_FIXTURE DOP_QA_WAREHOUSE_PASSWORD
  if [[ "$suite" == pack ]]; then
    suite=stock-receipt-pricing
    export DOP_QA_PACK_DEFAULT=1
  elif [[ "$suite" == stock-receipt-cost-adjustment:* ]]; then
    export OPENING="${suite##*:}"
    suite=stock-receipt-cost-adjustment
  fi
  if [[ "$suite" == stock-receipt-* ]]; then
    DOP_QA_WAREHOUSE_PASSWORD=$(awk -F'`' '/^\| WAREHOUSE_STAFF \|/{print $4; exit}' "$report")
    [[ -n "$DOP_QA_WAREHOUSE_PASSWORD" ]]
    export DOP_QA_WAREHOUSE_PASSWORD
  fi
  if [[ "$suite" == product-image-lifecycle ]]; then
    image_root=$(mktemp -d /tmp/dopmart-image-qa.XXXXXX)
    export DOP_DISPOSABLE_IMAGE_QA=1 DOP_IMAGE_QA_EMAIL="$ADMIN_EMAIL" DOP_IMAGE_QA_PASSWORD="$ADMIN_PASSWORD"
    export DOP_IMAGE_QA_ORIGIN=http://127.0.0.1:3000 PRODUCT_IMAGES_ROOT="$image_root"
  fi
  if [[ "$suite" == classifieds ]]; then
    image_root=$(mktemp -d /tmp/dopmart-image-qa.XXXXXX)
    DOP_CLASSIFIEDS_DENIED_EMAIL=$(awk -F'`' '/^\| WAREHOUSE_STAFF \|/{print $2; exit}' "$report")
    DOP_CLASSIFIEDS_DENIED_PASSWORD=$(awk -F'`' '/^\| WAREHOUSE_STAFF \|/{print $4; exit}' "$report")
    [[ -n "$DOP_CLASSIFIEDS_DENIED_EMAIL" && -n "$DOP_CLASSIFIEDS_DENIED_PASSWORD" ]]
    export DOP_CLASSIFIEDS_FIXTURE=1 DOP_CLASSIFIEDS_API="$DOP_PREPAID_API" CLASSIFIED_IMAGES_ROOT="$image_root"
    export DOP_CLASSIFIEDS_ADMIN_EMAIL="$ADMIN_EMAIL" DOP_CLASSIFIEDS_ADMIN_PASSWORD="$ADMIN_PASSWORD"
    export DOP_CLASSIFIEDS_DENIED_EMAIL DOP_CLASSIFIEDS_DENIED_PASSWORD
  fi
  if [[ "$suite" == staff-access ]]; then
    export DOP_STAFF_ACCESS_FIXTURE=1 DOP_STAFF_ACCESS_API="$DOP_PREPAID_API" QA_PASSWORD="$ADMIN_PASSWORD"
  fi
  if [[ "$suite" == customer-order-pagination ]]; then
    export DOP_SECURITY_FIXTURE=1 DOP_SECURITY_API="$DOP_PREPAID_API"
  fi
  run_integration "$suite"
  unset DOP_STAFF_ACCESS_FIXTURE DOP_STAFF_ACCESS_API QA_PASSWORD
  unset DOP_SECURITY_FIXTURE DOP_SECURITY_API
  unset DOP_CLASSIFIEDS_FIXTURE DOP_CLASSIFIEDS_API DOP_CLASSIFIEDS_ADMIN_EMAIL DOP_CLASSIFIEDS_ADMIN_PASSWORD DOP_CLASSIFIEDS_DENIED_EMAIL DOP_CLASSIFIEDS_DENIED_PASSWORD
done

# The address fixture refuses populated schemas, including the seller demo DB.
suite=customer-address-idempotency
echo "Running $suite"
name=dopmart_qa_guest_$(node -p "require('node:crypto').randomBytes(12).toString('hex')")
guest_database CREATE "$name"
guest_db=$name
export DATABASE_URL="${seller_url%/*}/$guest_db" DOP_GUEST_FIXTURE=1 DOP_GUEST_API="$DOP_PREPAID_API"
DOP_GUEST_STAFF_EMAIL="$ADMIN_EMAIL" DOP_GUEST_STAFF_PASSWORD="$ADMIN_PASSWORD" node tests/guest-checkout.fixture.mjs
run_integration "$suite"

# Reuse the isolated guest fixture; stock recovery releases no holds.
export DOP_GUEST_STAFF_EMAIL="$ADMIN_EMAIL" DOP_GUEST_STAFF_PASSWORD="$ADMIN_PASSWORD"
run_integration group-stale-stock
run_integration storefront-settings

# Read-only recommendation and scoped SSE checks on the same disposable guest DB.
export DOP_SECURITY_FIXTURE=1 DOP_SECURITY_API="$DOP_PREPAID_API"
run_integration customer-rebuy-summary
run_integration cart-rebuy

run_integration cart-claim
run_integration customer-realtime

# Admin group packing requires its own sale-time snapshot and a clean partner fixture.
guest_database DROP "$guest_db"
guest_db=
name=dopmart_qa_guest_$(node -p "require('node:crypto').randomBytes(12).toString('hex')")
guest_database CREATE "$name"
guest_db=$name
export DATABASE_URL="${seller_url%/*}/$guest_db"
node tests/guest-checkout.fixture.mjs
run_integration group-history-v1

# Browser journeys own a fresh fixture: earlier API suites deliberately mutate stock,
# orders and account settings. Both preview servers proxy the same guarded API.
if [[ "${DOP_V1_JOURNEY_QA:-}" == 1 ]]; then
  echo "Running V1 commerce browser journeys"
  guest_database DROP "$guest_db"
  guest_db=
  name=dopmart_qa_guest_$(node -p "require('node:crypto').randomBytes(12).toString('hex')")
  guest_database CREATE "$name"
  guest_db=$name
  export DATABASE_URL="${seller_url%/*}/$guest_db"
  node tests/guest-checkout.fixture.mjs
  API_HOST=127.0.0.1 PORT=3000 start_api
  (cd ../storefront && DOP_DEV_LAN=0 exec ../../node_modules/.bin/vite preview --host 127.0.0.1 --port 5173 --strictPort) &
  preview_pid=$!
  (cd ../admin && DOP_DEV_LAN=0 exec ../../node_modules/.bin/vite preview --host 127.0.0.1 --port 5174 --strictPort) &
  admin_preview_pid=$!
  for port in 5173 5174; do
    curl --retry 12 --retry-delay 1 --retry-connrefused -fsS "http://127.0.0.1:$port/api/categories" >/dev/null
  done
  kill -0 "$preview_pid" "$admin_preview_pid"
  (cd ../storefront && DOP_GUEST_LIVE=1 DOP_GUEST_V1_ONLY=1 DOP_GUEST_V1_ORIGIN=http://127.0.0.1:5173 \
    timeout 300 ../../node_modules/.bin/playwright test -c playwright.guest.config.ts guest-checkout.live.spec.ts)
  echo "Running Gift concept settings browser journey"
  timeout 120 node tests/storefront-settings.browser.mjs
  echo "Running real Gift purchase, claim, checkout and refund browser journey"
  timeout 180 node tests/prepaid-gift.browser.mjs
  stop_api

  # GROUP-02: the two real room writers need their own stock and cart fixture.
  guest_database DROP "$guest_db"
  guest_db=
  name=dopmart_qa_guest_$(node -p "require('node:crypto').randomBytes(12).toString('hex')")
  guest_database CREATE "$name"
  guest_db=$name
  export DATABASE_URL="${seller_url%/*}/$guest_db"
  node tests/guest-checkout.fixture.mjs
  API_HOST=127.0.0.1 PORT=3000 start_api
  (cd ../storefront && DOP_DEV_LAN=0 exec ../../node_modules/.bin/vite preview --host 127.0.0.1 --port 5173 --strictPort) &
  preview_pid=$!
  curl --retry 12 --retry-delay 1 --retry-connrefused -fsS http://127.0.0.1:5173/api/categories >/dev/null
  kill -0 "$preview_pid"
  echo "Running GROUP-02 shared stock and live peer invalidation"
  timeout 120 node tests/group-shared-stock.browser.mjs
  stop_api
fi
