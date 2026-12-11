# Group Order Realtime — engineering contract

Status: implemented single-instance baseline with local acceptance coverage; production acceptance remains separate.
See [MVP requirements alignment](srs-1.0-mvp-alignment.md) for scope and decisions.
Follow AGENTS.md and .ui-craft/brief.md.

## Current baseline
GroupOrder has OPEN, LOCKED, ORDERED, EXPIRED states and a revision. A member has an optional readiness timestamp. The host alone can quote and place the group COD order. The last ready member locks the room. Preserve existing inventory, combo, voucher, audit and order transaction invariants.

## State machine
Member readiness: SELECTING (readyAt null), READY (readyAt timestamp).
Owner A creates group with existing cart; owner starts SELECTING. B/C join via invite after authentication. Every member may edit only own items while OPEN and SELECTING. Ready is explicit and idempotent; zero-item members may ready. Ready members cannot edit. Owner also explicitly readies. Last ready atomically locks group if cart nonempty and all current members ready. Owner may lock only under same condition; no forced lock bypass. Owner may invite until locked; join and readiness serialized. Joining after lock rejected except existing member reentry. Expiry blocks new mutations; preserve existing expiry semantics for legacy groups. No automatic checkout.
OPEN -> LOCKED -> ORDERED; OPEN/LOCKED -> EXPIRED where existing expiry policy applies. CHECKOUT is a shared progress indicator, not an irreversible persisted order state; failed checkout returns to LOCKED, never reports order created. Cancellation of created order follows existing order status, not group expiry. No reopen/unready in initial scope; clearly warn before ready. Owner may extend only while OPEN under existing rules.
All-ready empty cart rejected without locking. A must ensure intended participants joined before ready; UI shows roster and warning that final ready closes invitations.

## Persistence and concurrency
Add nullable readyAt and monotonic revision to group; migration preserves existing records. Existing LOCKED/ORDERED groups remain readable without fabricated readiness. Serialize join, item mutation, readiness, close, extend and checkout against same group; handle serialization conflicts with refresh/retry. Increment revision in same transaction as committed group mutation. Server validates membership, readiness, expiry, quantity, product/combined combo stock. Never reserve stock implicitly; final checkout revalidates aggregate physical SKU demand, quote and voucher. Preserve existing orderId uniqueness and idempotency; stable checkout key per attempt, recover committed order on retry. No silent quantity reduction when creating group.

## Realtime transport
Use an authenticated SSE stream per group with bounded polling fallback; REST snapshots remain authoritative. Verify membership server-side on subscribe and reconnect; never trust client-supplied identity or room. Broadcast only after commit, minimal invalidation event {groupId, revision}; clients fetch authorized snapshot. Prevent stale/out-of-order snapshots and overlapping fetches. Subscribe then fetch to close initial race; reconnect fetch, visibility refresh and bounded polling fallback. Disconnect on logout or route change. Configure API origin/CORS/proxy for deployed host; no localhost invite URLs. Single-instance initial deployment; multi-instance requires shared adapter and cross-instance event delivery before claiming support. No payment or delivery PII in broadcast.

## Checkout and tracking
Only owner may quote/checkout. B/C see locked state, owner checkout progress, final order code, shared totals and fulfillment status. Checkout progress should expire/recover on disconnect; do not expose owner address/phone or voucher secrets to members. Group-authorized tracking endpoint returns minimal order status; do not grant access to owner's general order history. Admin status changes invalidate group tracking after commit. COD order created is not payment completed. Show failed checkout as retryable locked state. Owner may navigate to order history; group link remains usable for members.

## UI
Reuse existing Storefront components and semantic tokens. Show roster, own items, shared total, ready counts, connection state and clear ready confirmation. Disable edits immediately after server confirms readiness. Show pending/error/retry, no fake success. Responsive 375px/tablet/desktop, keyboard focus and accessible status text. No native confirmation dialog for new flow. Preserve unrelated hero/catalog/admin.

## Full production acceptance matrix (not certified by local checks)
- A creates from two products; B/C authenticate via deployed invite; all see same roster and quantities.
- B/C simultaneous additions, same SKU and overlapping combo demand; no lost updates or oversell.
- B ready locks B only; C continues; A and C ready -> atomic LOCKED; join/edit rejected after lock.
- Race last ready vs join/edit; empty cart, expiry, duplicate ready, unauthorized requests.
- Only A checkout; B/C receive progress and final order ID; failed quote/checkout recovers.
- Double submit, network loss after commit, retry: exactly one order and stock deduction.
- Admin confirmed/shipping/completed/cancelled updates visible to all; cancellation restores stock once.
- F5, reconnect, stale response, background tab, logout, invalid link and unauthorized socket.
- Migration on disposable DB; existing groups preserved; typecheck/build/unit/integration/E2E; color lint; desktop/tablet/mobile visual checks.
- Measure event-to-visible latency on the deployed network against the SRS target (<300 ms); do not infer an SLA from local tests or the polling fallback.

## Decisions requiring product review
Owner readiness is required; no forced close or unready/reopen in initial scope. Existing participants, not invited-but-unjoined users, determine readiness. Single-instance SSE first. No payment gateway expansion. These are implementation defaults, not previously explicit user requirements.

## Local regression

Against disposable, seeded Postgres with the actual API on port 3000 and a storefront build/preview on port 5173, run `DOP_GROUP_ACCEPTANCE=disposable-local-db node qa/group-order-browser.mjs`. Optional `CHROMIUM_PATH` selects the browser binary, `DOP_GROUP_VIEWPORT` selects guest width, and a disposable staff account in `DOP_GROUP_ADMIN_EMAIL` / `DOP_GROUP_ADMIN_PASSWORD` enables the real fulfillment transition checks. The test creates test customers and a COD order; never target production.
