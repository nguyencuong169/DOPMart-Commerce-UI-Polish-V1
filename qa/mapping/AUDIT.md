# V19 RC2 — Static mapping audit

Inputs: DOPMart-Step4-Catalog-Polish.html and V19 RC1 source. No runtime verification.

37 functional groups: {'GAP': 15, 'PARTIAL': 21, 'EXTENSION': 1}. A PARTIAL label means source connections exist but are incomplete or unverified; GAP means missing dedicated contract or behavior. EXTENSION is not confirmed in original HTML scope.

## Evidence and critical discrepancies
- `apps/storefront/src/main.ts`: replaces PRODUCTS only; does not fetch categories. `services/catalog.ts` defines detail but bootstrap only calls list.
- `pages/HomePage.vue` uses PRODUCTS.slice(4,8); `stores/home.ts` uses first four rather than isNew.
- `apps/api/src/inventory.controller.ts`: product write DTO accepts name/category/price/active only, create fills metadata with empty strings. `apps/admin/src/domain.ts` exposes six fields.
- `components/ProductCard.vue`: Image rendering uses only the API-backed product image path; missing images remain empty.
- `pages/DealsPage.vue`: imports static vouchers, comboDeals and catDealCards.
- `pages/AccountPage.vue`: profile form shows toast only; local addresses and preferences.
- `runtime/storefront.ts`: remote mode disallows selection/bulk handling and redirects rebuy to login; `CheckoutPage.vue` supports COD only in remote.
- `pages/OrdersPage.vue`: confirmed status not included in status tabs; historical product rendering uses current PRODUCTS.
- `apps/admin/src/pages/Customers.vue`, Users.vue and Settings.vue use RecordsPage; the obsolete banner Content.vue page has been removed; dashboard explicitly mock.
- Original HTML has nine top-level storefront views; no dedicated news or feedback route identified. These are scope extensions, not evidence of completed conversion.

## Execution sequence
RC3: P0 catalog DTO/read contracts, category loading, homepage eligibility, cart/checkout consistency, customer identity and order contract; P1 wishlist/address/deals/CMS/staff APIs with migrations.
RC4: Admin forms, operational tables, CMS and permissions matching contracts.
RC5: Wire storefront and remove remote-mode mock fallbacks; define any unsupported group-order, reviews and payment features explicitly.
RC6: Build, migration, integration and visual testing (21 views x 3 sizes); test each matrix criterion.

No code behavior changed in RC2. No runtime, database or screenshot test executed. Static inventory includes raw bindings/decorators for follow-up, not proof of complete functional coverage.
