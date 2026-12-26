# V1 • Search, stock receipts and sale units

Base 00da7e1a. Changes apply to shared API queries, fixtures and CI. No product or category seed change.

## Upgrade

For existing databases, follow the [database workflow](database-workflow.md#kiem-tra). Sync checks ProductUnit prices and multipliers and adds missing bounds in its transaction. Invalid data stops the upgrade. No manual SQL is required.

## Acceptance

Run the commerce-integration job on disposable UTF8 PostgreSQL clusters initialized with C and C.utf8. The runner resets dopmart_qa_seller between cases. Never use a persistent database for the job. It requires the built API and a generated Prisma client. The test account report is local only. The job exercises accented search, stock receipts with a single can and a pack as default, issuance and payment, combo checkout, seller checkout and promotions. Existing integration scripts outside this subset remain separate.

The milk inventory fixture models a DOP-owned pack and carton, independent of the partner product currently seeded. The marketplace notification assertion uses salesRank for actual deliveries because a new product can remain on the new shelf. The admin revenue fixture contains no line items and therefore reports zero base units.
