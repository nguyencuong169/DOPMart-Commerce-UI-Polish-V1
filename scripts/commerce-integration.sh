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
stop_api() {
  if [[ -n "${pid:-}" ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" || true
    unset pid
  fi
  if [[ -n "${image_root:-}" ]]; then
    [[ "$image_root" == /tmp/dopmart-image-qa.* ]] && rm -rf -- "$image_root"
    unset image_root DOP_DISPOSABLE_IMAGE_QA DOP_IMAGE_QA_EMAIL DOP_IMAGE_QA_PASSWORD DOP_IMAGE_QA_ORIGIN PRODUCT_IMAGES_ROOT
  fi
}
trap stop_api EXIT
for suite in admin-order-worklist stock-receipt-pricing pack stock-receipt-cost-adjustment:{0,50} \
  prepaid-issuance prepaid-checkout combo-prepaid seller-checkout voucher-lifecycle group-member-tracking group-cart-create group-cancel rate-limit product-image-lifecycle; do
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
  node dist/src/main.js > /dev/null &
  pid=$!
  curl --retry 12 --retry-delay 1 --retry-connrefused -fsS "$DOP_PREPAID_API/categories" >/dev/null
  kill -0 "$pid"
  log=$(mktemp)
  timeout 90 node "tests/$suite.integration.mjs" | tee "$log"
  if grep -Eq 'skipped [1-9]|# SKIP' "$log"; then exit 1; fi
  rm -f "$log"
  stop_api
done
