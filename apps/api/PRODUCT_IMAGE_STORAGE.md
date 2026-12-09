# Product image storage

Product images are stored as files on the API host. The database stores only the relative `Product.imagePath`; it never stores image bytes or encoded image content. Admin uploads use multipart file transfer, while Admin and Storefront resolve the relative path against the API origin.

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

## API contract

- `POST /api/admin/products/:id/images` (staff manager roles; multipart field `file`): upload or replace the product image.
- `DELETE /api/admin/products/:id/images` (staff manager roles): clear `imagePath`; the UI shows no image until a Product image is uploaded again.
- JPEG, PNG and WebP signatures are validated; maximum upload size is 5 MB.
- Product metadata endpoints do not accept image paths; image files are managed only by the upload/delete endpoints.
- API responses expose `imagePath` only, never image bytes.
- Combo images are composed from the current images of their component products; Combo has no independent image path.
