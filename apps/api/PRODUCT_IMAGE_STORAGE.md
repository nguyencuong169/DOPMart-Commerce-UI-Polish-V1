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
With the API's existing `DATABASE_URL` and `PRODUCT_IMAGES_ROOT` configured in `apps/api/.env`,
run from the repository root after pulling the release:

```bash
npm run db:sync-catalog
```

Run this on the API host (and make the same image volume available to every API replica). The command
checks the 21 canonical WebP files and copies missing files to a custom API image volume without
overwriting conflicting files. It then applies guarded image and legacy short-name updates.
It leaves custom/cleared paths and custom names intact, can be repeated, and does not reseed.
Fresh setup and product seeding also apply the same canonical image updates.
Do not use `db:setup` for an existing database: that command resets tables.
Start V43 with `npm run dev:v43`; its default proxy points to the API on port 3000. The explicitly
requested demo mode is separate and V43 does not submit real orders.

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
