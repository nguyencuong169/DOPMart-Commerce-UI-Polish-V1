# Product image storage

Product images are stored as files on the API host. The database's `Product.imagePath` is the only image field used by the running application. Admin uploads use multipart file transfer; storefront and admin render the API path. Product image Base64 is never accepted, returned, or used as a display fallback.

## Runtime configuration

- `PRODUCT_IMAGES_ROOT`: absolute path on a persistent volume, e.g. `/var/lib/dopmart/uploads/products`.
- The API serves that directory at `uploads/products/`.
- Configure the reverse proxy/domain so the API host serves `uploads/products/*` publicly over HTTPS.
- Keep the volume persistent across deployments and backups. Do not use an ephemeral container filesystem in production.

The stored path is relative to the API host, e.g. `uploads/products/<32-char-sha256-prefix>/<uuid>.webp`. Admin and storefront resolve this path against `VITE_API_BASE_URL`'s API origin.

## One-time setup / legacy data cutover

Run this from the repository root against the target database and the persistent image volume:

```bash
npm run db:images:setup
```

This runs, in order:

1. `prisma migrate deploy` to add `Product.imagePath`.
2. `prisma generate` to refresh the API Prisma client.
3. `db:images:backfill` to move all existing valid product Base64 images into files and update `imagePath`.

The backfill is safe to retry. It normalizes legacy leading-slash and absolute API URLs to relative `uploads/products/...` paths only after verifying the corresponding server file exists. It uses conditional updates so concurrent image replacements are not overwritten. It clears legacy payloads for products already mapped to files and for Combo records (Combo images are derived from component products). **The command verifies each existing path points to a real file, repairs stale paths from a still-present legacy payload, clears all image fields from Combo records, and checks every remaining Product path. It exits with an error if any row was skipped, a file is missing, a Combo still owns an image path, or any legacy payload remains. Do not consider deployment complete until it exits successfully with `skipped: 0`, `remainingLegacyImages: 0`, `comboImagePaths: 0`, and `missingImageFiles: 0`.**

The Prisma `imageData` column is retained temporarily only as a migration source for this cutover; it is not part of the runtime image contract and API responses recursively omit it. After a successful backfill has been verified in the target database, deploy a separate follow-up release that removes `imageData` from the Prisma schema and drops the column. Do not include that drop migration in the same release as the backfill: `prisma migrate deploy` applies every pending migration before the backfill can run.

Back up the database and image volume together. Configure `PRODUCT_IMAGES_ROOT` identically for every API instance sharing the same database.

## API contract

- `POST /api/admin/products/:id/images` (staff manager roles; multipart field `file`): upload or replace the product image.
- `DELETE /api/admin/products/:id/images` (staff manager roles): clear `imagePath`; the UI shows no image until a Product image is uploaded again. No stock, SVG, or generated image fallback is used.
- JPEG, PNG and WebP signatures are validated; maximum upload size is 5 MB.
- Product metadata endpoints reject legacy `imageData` writes.
- API responses never expose the legacy Base64 field.
- Combo images are composed from the current images of their component products; Combo has no independent image path.
