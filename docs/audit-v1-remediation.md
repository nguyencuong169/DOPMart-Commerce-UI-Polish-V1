# V1 • Search, stock receipts and sale units

Base 00da7e1a. Changes apply to shared API queries, fixtures and CI. No product or category seed change.

## Upgrade

For fresh databases use prisma/ddl.sql via the guarded demo setup in apps/api. For existing databases take a backup, rehearse on a copy and run apps/api/prisma/product-unit-bounds.sql once using a PostgreSQL client that stops on errors. Review ProductUnit rows with price below zero or multiplier below one. The script rejects invalid data and makes no price corrections. Lock timeout is five seconds. If validation is interrupted, inspect the constraints and rerun. Verify both constraints are validated, price zero and multiplier one remain valid, and writes outside these limits fail with 23514. No DML is needed. Rolling back the application does not require removing the constraints.

## Acceptance

Run the commerce-integration job on disposable UTF8 PostgreSQL clusters initialized with C and C.utf8. The runner resets dopmart_qa_seller between cases. Never use a persistent database for the job. It requires the built API and a generated Prisma client. The test account report is local only. The job exercises accented search, stock receipts with a single can and a pack as default, issuance and payment, combo checkout, seller checkout and promotions. Existing integration scripts outside this subset remain separate.

The milk inventory fixture models a DOP-owned pack and carton, independent of the partner product currently seeded. The marketplace notification assertion uses salesRank for actual deliveries because a new product can remain on the new shelf. The admin revenue fixture contains no line items and therefore reports zero base units.
