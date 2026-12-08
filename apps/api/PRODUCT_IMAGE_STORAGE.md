# Product image storage

Product images are stored on the API host. The database stores only `Product.imagePath` for migrated/new images. `Product.imageData` remains temporarily as a read-only compatibility fallback for any legacy image that could not be migrated.

## Runtime configuration

- `PRODUCT_IMAGES_ROOT`: absolute path on a persistent volume, e.g. `/var/lib/dopmart/uploads/products`.
- The API serves that directory at `/uploads/products/`.
- Configure the reverse proxy/domain so the API host serves `/uploads/products/*` publicly over HTTPS.
- Keep the volume persistent across deployments and backups. Do not use an ephemeral container filesystem in production.

The stored path is relative to the API host, e.g. `/uploads/products/<32-char-sha256-prefix>/<uuid>.webp`. Admin and storefront resolve this path against `VITE_API_BASE_URL`'s API origin.

## Database and legacy image migration

1. Deploy the schema migration that adds `Product.imagePath`.
2. Deploy the API and admin/storefront code.
3. Set `PRODUCT_IMAGES_ROOT` to the persistent directory and ensure the API process can write to it.
4. Run `npm run db:images:backfill -w @dopmart/api` once against the intended database and persistent volume.
5. Review the printed scanned/migrated/skipped totals. Skipped legacy Base64 values remain in `imageData` and continue to display through the compatibility fallback; investigate them before removing that column.
6. Back up the database and image volume together.

The backfill is safe to retry: it selects only rows with `imageData` and no `imagePath`, and uses a conditional update so it will not overwrite an image changed while the file is being copied.

## API contract

- `POST /api/admin/products/:id/images` (staff manager roles; multipart field `file`): upload or replace the product image.
- `DELETE /api/admin/products/:id/images` (staff manager roles): remove the custom image and return to category artwork.
- JPEG, PNG and WebP signatures are validated; maximum upload size is 5 MB.
- Product metadata endpoints do not accept new Base64 image writes.
- Combo images are composed from the current images of their component products; Combo has no independent image path.
