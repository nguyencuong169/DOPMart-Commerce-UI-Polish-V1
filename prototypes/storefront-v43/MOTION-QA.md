# V43 storefront: header, catalog and product motion

Reference: the checked-in design kit `public/DOP-Mart.zip`, original generated
`index.html` and its `source/work/app.js`, `tour.js`, and `style.css`.

- The original catalog entrance slides products in from the left in a cascade, with
  the names following. The Vue catalog restores its 555 ms entrance and column
  timing, using a shorter travel distance and animating only rows that enter view.
- Showroom entrances use the original 475 ms desktop / 370 ms mobile rhythm.
  Newly visible desktop cards enter once per advance rather than restarting on
  every wheel tick. Mouse and keyboard focus give the single real product image
  a foreground lift. As in the original HTML, a smaller copy of the same API
  image appears behind it to the right; it is decorative and does not change
  the cart or unit-of-sale data. It remains hidden on touch or reduced motion.
- Per the latest design direction, live headings use Be instead of handwriting.
  The catalog category selector is to the right; short landscape layouts keep
  it in the bottom dock to avoid covering the products.
- Keep the real name in API, search and accessible labels. Compact visible names
  preserve the distinctions between milk recipes and the 110/180 ml sizes.

With the API and V43 preview running against an isolated seeded catalog, run
`python tests/ui/header-motion.py` (use `CHROME` for a custom Chromium binary
and `CATALOG_SHOTS` for optional screenshots).
The desktop test checks that both layers use the same API image, that the
rear pack sits behind and to the right, and that it disappears on mouse out.
