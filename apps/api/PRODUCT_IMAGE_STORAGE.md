# Product image storage

Product images are stored as files on the API host. The database stores only the relative `Product.imagePath` and `ProductUnit.imagePath`; it never stores image bytes or encoded image content. Admin uploads use multipart file transfer, while Admin and Storefront resolve the relative path against the API origin.

## Runtime configuration

- `PRODUCT_IMAGES_ROOT`: absolute path on a persistent volume, e.g. `/var/lib/dopmart/uploads/products`.
- The API serves that directory at `uploads/products/`.
- Configure the reverse proxy/domain so the API host serves `uploads/products/*` publicly over HTTPS.
- Keep the volume persistent across deployments and backups. Do not use an ephemeral container filesystem in production.

The stored path is relative to the API host, e.g. `uploads/products/<32-char-sha256-prefix>/<uuid>.webp`. Admin and Storefront resolve this path against `VITE_API_BASE_URL`'s API origin.

## Database migration

The migration adds `Product.imagePath` and removes the obsolete image payload column. Deploy migrations with:

```bash
npm run db:deploy
npm run db:generate
```

Back up the database and image volume together before deploying. Configure `PRODUCT_IMAGES_ROOT` identically for every API instance sharing the same database.


## Update existing catalog data for V43

The published catalog fetches real product, inventory, category and combo records.
Its product cards read the API's `ProductUnit.imagePath` or `Product.imagePath`, not packaged product imagery.
After pulling the release, run this one command from the repo root on the V43 development machine with the API's existing `apps/api/.env`:

```bash
npm run dev:all:v43
```

This applies the photo release first, then starts Nest API, Admin, Storefront and V43.
If those processes are already active, stop that local dev session normally before starting a new one; the script does not kill anything for you.
On an already-running API host, the same photo sync can be run without starting dev processes via `npm run db:sync-catalog`.
It writes only the 21 release-managed relative WebP paths to `PRODUCT_IMAGES_ROOT`, replacing an older file at an exact approved path and keeping the old bytes in the sibling `products.backups` directory (or `PRODUCT_IMAGE_BACKUPS_ROOT`), outside the public image volume. The backup directory must be writable by the operator.
The DB update touches only exact known legacy image references, is safe to repeat,
does not reset the DB, and does not change product names or touch staff uploads, custom paths or cleared values.
If the SQL step fails, its transaction rolls back but files already written to the volume may remain. Check the database and volume separately before retrying; old replaced bytes are in the separate backup directory.
Fresh setup and product seeding also apply the same canonical image updates.
Do not use `db:setup` to update an existing database.
V43 uses the live API catalog by default; explicit demo mode is separate and V43 does not submit real orders.

Live product photos (including groups, unit views and combos) come from the API. The shared account, deals and order-group illustrations are served by the API at `/uploads/content/`. Homepage hero art, the three partner storefront illustrations and the classifieds illustration remain local. Navigation glyphs and explicit demo imagery are not catalog photos.

## API contract

- `POST /api/admin/products/:id/images` (staff manager roles; multipart field `file`): upload or replace both the product cover and its default sale unit photo in one transaction.
- `DELETE /api/admin/products/:id/images` (staff manager roles): clear the product cover and the default sale unit photo. Independent single/pack/case photos for other sale units stay intact.
- JPEG, PNG and WebP signatures are validated; maximum upload size is 5 MB.
- Product metadata endpoints do not accept image paths; image files are managed only by the upload/delete endpoints.
- API responses expose `imagePath` only, never image bytes.
- A legacy cover is a fallback only for the default or only sale unit, not a different package. Removed/replaced files owned by the upload service are removed only when no Product or ProductUnit still references them. Seed assets are not deleted.
- Combo images are composed from the current images of their component products; Combo has no independent image path.

## Category image storage

Catalog category images follow the same API-hosted static file contract under `CATEGORY_IMAGES_ROOT` (default `./uploads/categories`), served at `/uploads/categories/`:

- Canonical seeded category artwork is stored at `uploads/categories/<category-id>.webp` and referenced by `Category.icon` in `apps/api/prisma/dml.sql`.
- `POST /api/admin/categories/:id/images` (staff manager roles; multipart field `file`): upload or replace a category image (`uploads/categories/<32-char-sha256-prefix>/<uuid>.<ext>`).
- `DELETE /api/admin/categories/:id/images` (staff manager roles): clear `Category.icon` and clean up unreferenced uploaded files without deleting canonical seeded artwork.
- Storefront and Admin resolve valid `uploads/categories/...` paths against `VITE_API_BASE_URL`'s API origin.

## Additional transparent unit packshots

- TH true MILK 180 ml cases: manufacturer references for [unsweetened](https://thtruemart.vn/products/sua-tuoi-tiet-trung-nguyen-chat-180-ml) and [low sugar](https://thtruemart.vn/products/sua-tuoi-tiet-trung-it-duong-180-ml).
- Vinamilk 100 g singles: existing single-cup catalog photographs, now WebP with alpha.
- Red Bull Extra 250 ml: [six-pack reference](https://simyphamonline.com/san-pham/nuoc-tang-luc-red-bull-thai-lan-loc-6-lon-250ml-lon) and [24-can case reference](https://tiki.vn/thung-24-lon-nuo-c-tang-lu-c-redbull-tha-i-ke-m-250ml-p271478180.html). These are not regular Red Bull artwork. Confirm any retailer-photo usage rights before external publication.
