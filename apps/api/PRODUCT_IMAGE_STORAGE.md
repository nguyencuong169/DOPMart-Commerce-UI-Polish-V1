# Product image storage

Product images are stored as files on the API host. The database stores only the relative `Product.imagePath` and `ProductUnit.imagePath`; it never stores image bytes or encoded image content. Admin uploads use multipart file transfer, while Admin and Storefront resolve the relative path against the API origin.

## Runtime configuration

- `PRODUCT_IMAGES_ROOT`: absolute path on a persistent volume, e.g. `/var/lib/dopmart/uploads/products`.
- The API serves the writable directory first and bundled `apps/api/uploads/products` artwork second, under the same `uploads/products/` URL. Existing database paths remain valid.
- With no setting, or the historical `./uploads/products` setting, the writable directory becomes `./uploads/runtime-products` (ignored by Git). Legacy files remain readable in the bundled directory and are never removed by the upload service. Use an external persistent volume for production; back up both the database and the media directory. Do not use Git clean/reset as media management.
- Configure the reverse proxy/domain so the API host serves `uploads/products/*` publicly over HTTPS.
- Keep the volume persistent across deployments and backups. Do not use an ephemeral container filesystem in production.

The stored path is relative to the API host, e.g. `uploads/products/sku-75708/cover.webp` (the stable default cover; other sale-unit artwork remains separate). Admin and Storefront resolve this path against `VITE_API_BASE_URL`'s API origin.

## Starting the catalog

`npm run dev:all:v43` starts the API and three frontends without copying images or editing DB paths. The API serves the files already present at the configured roots. The DB stores the relative paths and the authoritative product/unit mapping. Combo creation/editing never uploads or rewrites product files; the transparent matte used by Storefront is display-only. Demo setup checks that referenced local files exist and rolls back on missing files; it does not download replacements or modify the image volume. For a separate demo host, provision the matching existing API upload volume or a backup of it out of band.

Live product photos (including groups, unit views and combos) come from the API. The shared account, deals and order-group illustrations are served by the API at `/uploads/content/`. Homepage hero art, the three partner storefront illustrations and the classifieds illustration remain local. Navigation glyphs and explicit demo imagery are not catalog photos.

## API contract

- `POST /api/admin/products/:id/images` (staff manager roles; multipart field `file`): upload or replace both the product cover and its default sale unit photo in one transaction.
- `DELETE /api/admin/products/:id/images` (staff manager roles): clear the product cover and the default sale unit photo. Independent single/pack/case photos for other sale units stay intact.
- JPEG, PNG and WebP signatures are validated; maximum upload size is 5 MB. Uploads use the server-assigned SKU folder and a fixed `cover.<ext>` filename. Replacing the same format atomically overwrites that cover; switching formats changes the extension and cleans up the unreferenced previous cover. Arbitrary legacy SKU IDs use a deterministic safe folder. Product covers are not cached immutably. The old UUID paths remain readable; the first replacement switches just the cover and default unit to the stable path. If another SKU or independent sale unit shares the mutable cover, replacement is rejected rather than altering that photo.
- Product metadata endpoints do not accept image paths; image files are managed only by the upload/delete endpoints.
- API responses expose `imagePath` only, never image bytes.
- A legacy cover is a fallback only for the default or only sale unit, not a different package. Removed/replaced files owned by the upload service are removed only when no Product or ProductUnit still references them. Seed assets are not deleted.
- Combo images are composed from the current images of their component products; Combo has no independent image path.

## Responsive product cards

API product URLs remain unchanged in the database. Browse cards can request the same source with `?w=320` or `?w=640`; the API only looks for a precomputed, generation-matched WebP. The original file remains authoritative, with transparent canvas, orientation and aspect ratio preserved. If the derivative is unavailable (including unsupported/small source images or a read-only media mount), the response uses the exact same original. Other image sizes and detail/zoom photos are not transformed.

The existing API build automatically precomputes bundled artwork under the ignored `.thumbnails` directory. Include that generated directory together with its unchanged originals when packaging the API artwork volume. A copied/restored generation with different filesystem identity or dev server started without a build safely serves originals until the next build on that host; never trust an unrelated derivative. Legacy UUID uploads may precompute after a successful authenticated upload. Public reads never run an image codec. Cache validation uses the source generation, and writable-root artwork shadows bundled artwork even if it has no derivative. Mutable `cover.webp/png/jpg` files deliberately bypass derivatives and keep `Cache-Control: no-store`; changing a cover at the same path must reach a separate shopper with the new bytes. No precompute is necessary for these uploads. A mutable cover can still be as large as the existing 5 MB limit; this conservative freshness guarantee takes priority over a stale thumbnail. V43 foreground and rear product art share the selected card URL; detail reflections use the original.

Preserve the persistent product media volume and corresponding database in production backups; derivatives are disposable and can be rebuilt from bundled originals, not vice versa. Do not delete original files to reduce transfer size.

## Recovering a missing photo

A missing UUID-named file cannot be recovered from its database path alone. Do not reset the database or create another product/Combo. Restore the exact file from the media backup at the same relative path, or upload the correct original photo in Admin → Sản phẩm → Sửa → Ảnh sản phẩm. The existing upload endpoint updates the product and its default unit together; the existing Combo automatically derives the new image. Independent sale-unit photos are not substituted. If the old file was removed from Git, restoring the old tracked artwork alone does not change a newer missing UUID reference. Re-upload once to switch to the fixed SKU cover; future replacements of the same format keep that path.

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
