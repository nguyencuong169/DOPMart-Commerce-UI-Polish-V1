# DOP Mart · SRS 1.0 alignment for MVP

This addendum distinguishes production rules from the HTML prototype. It does not claim all FRs or operational targets are accepted.

| Requirement | MVP interpretation | Remaining acceptance |
| --- | --- | --- |
| FR-02.1 | Authenticated host creates a named room with expiry and shares the browser invite link. Invited people return to that room after DOP Mart login and explicitly join. | QR entry is not part of the current acceptance run. |
| FR-02.2 & FR-02.4 | The host places and pays for one order (COD). No split bill, per-member QR, wallet or partial funding in MVP. All current members must ready; the last ready locks the room. No force-close or automatic checkout. | A bank/payment integration is a separate decision. COD creation is not proof of payment. |
| FR-02.3 & FR-02.5 | Authenticated server-backed snapshots with SSE invalidation within one API instance. The shared progress includes order status/totals, not owner delivery/contact fields. The optional polling fallback does not have the same latency as SSE. | Measure on the real network, independent physical devices and deployment layout. A multi-instance event transport needs a separate design. |
| FR-03.2 | The current Community MVP spec uses named, signed-in authors. Do not add anonymous posting by implication of the old SRS. | Product to confirm whether an anonymous mode is needed after MVP; its privacy, encryption and moderation would be separate requirements. |
| FR-01.2 | Populate five fields from evidence for each actual SKU and serving basis; never infer missing allergens or show an undocumented amount as zero. | Pilot a drink, snack and noodle cup with exact packaging labels, validate Admin → API → Storefront ⓘ, then extend coverage. |

Remaining release gates: company SSO and role verification, confirmation-to-desk SLA for available stock, FCP and event-to-visible latency under representative traffic/devices, office-hour availability, and physical browser/device coverage. Do not infer these from the prototype or one local run.
