# V43 storefront: header, catalog and product motion

Reference: the standalone `public/DOP-Mart.html` and the checked-in design kit `public/DOP-Mart.zip`, original generated
`index.html` and its `source/work/app.js`, `tour.js`, and `style.css`.

- The original catalog entrance slides products in from the left in a cascade, with
  the names and then prices following 25 ms apart. The desktop Vue catalog uses
  the original 555 ms pack entrance, column/row offsets and caption timing.
  The visible stage sweeps in from the left on every category change, starting
  at `-(40 + col × 18)vw` with the right-hand columns scheduled first.
  Compact layouts use a 470 ms sweep with tighter delays. Further rows use a
  modest entry; opacity and transform avoid repainting transparent photos.
  The first visible row set is initialized before paint; further rows animate
  at first entry. Change categories to replay without stale effects.
- Showroom entrances use the original 475 ms desktop / 370 ms mobile rhythm.
  Newly visible desktop cards enter once per advance rather than restarting on
  every wheel tick. Mouse and keyboard focus give the single real product image
  a foreground lift. As in the original HTML, a smaller copy of the same API
  image appears behind it to the right; it is decorative and does not change
  the cart or unit-of-sale data. It remains hidden on touch or reduced motion.
- The catalog and showroom headings use Dancing Script with its Vietnamese subset. Toolbar text, prices and product names remain Be.
  The catalog category selector is to the right; short landscape layouts keep
  it in the bottom dock to avoid covering the products. The selector exposes
  icon labels to assistive technology and as desktop tooltips, not inline text.
  The border and underline under the catalog controls are removed.
- Keep the real name in API, search and accessible labels. Compact visible names
  retain distinguishing flavors, and otherwise identical milk cartons show
  their volume on the price line, not in the product title.
- The shadow on API artwork has a soft spread and a darker contact zone at
  the base, using the original showroom pigment; packshots are ~6% larger without changing card bounds. No asset or DB edits.

With the API and V43 preview running against an isolated seeded catalog, run
`python tests/ui/header-motion.py` (use `CHROME` for a custom Chromium binary
and `CATALOG_SHOTS` for optional screenshots).
The desktop test checks that both layers use the same API image, that the
rear pack sits behind and to the right, and that it disappears on mouse out.
