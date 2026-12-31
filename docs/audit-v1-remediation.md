# V1 • Search, stock receipts and sale units

Base 00da7e1a. Changes apply to shared API queries, fixtures and CI. No product or category seed change.

## Upgrade

For existing databases, follow the [database workflow](database-workflow.md#kiem-tra). Sync checks ProductUnit prices and multipliers and adds missing bounds in its transaction. Invalid data stops the upgrade. No manual SQL is required.

## Acceptance

Run the commerce-integration job on disposable UTF8 PostgreSQL clusters initialized with C and C.utf8. The runner resets dopmart_qa_seller between cases. Never use a persistent database for the job. It requires the built API and a generated Prisma client. The test account report is local only. The job exercises accented search, stock receipts with a single can and a pack as default, issuance and payment, combo checkout, seller checkout and promotions. Existing integration scripts outside this subset remain separate.

The milk inventory fixture models a DOP-owned pack and carton, independent of the partner product currently seeded. The marketplace notification assertion uses salesRank for actual deliveries because a new product can remain on the new shelf. The admin revenue fixture contains no line items and therefore reports zero base units.

### V1 real browser commerce regression

The existing `scripts/commerce-integration.sh` runs five additional Playwright cases when `DOP_V1_JOURNEY_QA=1` (CI locale C only, just like the Passkey browser suite). The runner creates a fresh random `dopmart_qa_guest_*` database from the existing guest fixture, starts built API, Storefront V1 and Admin on loopback ports 3000/5173/5174, and drops only the database it created on exit. Build both frontend workspaces and install Playwright Chromium before enabling this flag; use the guarded disposable `dopmart_qa_seller` URL for the existing runner. No extra npm command is needed.

Cases: pickup (1440px), office delivery (390px), cancelled pickup (320px), registered customer checkout (390px), and registered multi-tab checkout with a deliberately lost committed response (390px). All V1 cases enter through actual search/catalog/PDP/cart controls, not a seeded browser basket. The tests verify API responses, order identity, stock hold/release, Admin transitions and cart retention; guest cases also verify revenue and net profit. V3/V43 guest tests retain their existing seeded-basket approach and are available through the existing guest Playwright config outside the V1-only CI run.
