# V43 product-stage motion

The user selected the standalone **`public/DOP-Mart.html`** in the DOP Mart
Site (source `5dae9bf`), not the 6722 preview or the Vue V36/V44 showroom.
It matches the download ZIP's `index.html` byte for byte (SHA-256
`0b5754f7a1e5b17dd598d9caefb6a62b0ac2487bf3b695cc07dbd324bfb50965`).
The Next / Previous ProductDetail handoff remains unchanged. The subsequent
approved shelf-to-detail polish adds an independent vertical background reveal
while preserving List entry, Combo, the existing data and layout.

| Interaction | Sites V36 behavior carried into V43 |
| --- | --- |
| List → Detail | Retain the 290 ms staggered drop, await the full 487 ms including the final card’s delay; then keep the shelf paint under the incoming detail surface. Title starts immediately; background reveals bottom-to-top over 300 ms (35 ms delay), whole artwork rises over 330 ms (105 ms delay), purchase follows over 275 ms (235 ms delay). Total nominal duration 997 ms. No screen-level clip path or second art settle. |
| Next / Previous | Replay the standalone HTML's **one** 345 ms reveal with easing `.48,.05,.46,.98`, 25 keyframes and 49 points on the wave edge. The HTML original moves left-to-right on both controls; V43 retains it for Previous and mirrors the geometry for Next, which enters from the right. No brightness wash or staggered entry plays on top; old scene stays below until the reveal finishes. |
| Detail → List | 135 ms detail fade, restore shelf filters, scroll and focus, then animate the visible packs using the Sites 245 ms return beat. |
| Reduced motion | No sweep or entrance animation. |

The standalone shared-image ghost, translating backdrop curtain and independent
depth-text tweens remain excluded from Next/Previous; the shelf-to-detail
entry has its own surface-only wave and single foreground art motion. Preserve V43's API-backed
artwork, adaptive palette, layout, shadows, stable Header, keyboard focus and
adjacent-photo loading guard. Warm photos stay off the critical path; an old
scene can stay on screen briefly while a cold image is fetched. Once the sweep
starts, its palette is fixed until the handoff. Rapid opposite inputs cancel
their pending steps; Back cancels the active reveal without replaying navigation.

Home ↔ Catalog, category/scroll column fill, hover, drawer and commerce behavior
are outside the Sites stage replacement.

The HTML keyframes are computed once, not on a navigation tap. If an
already-warmed photo still needs decoding on the new DOM node, the same
decoded pixels are painted briefly in its final pack slot. This bridge
does not travel, change the crop, or alter any HTML timing.

During mixed light/dark scenes the shared header never paints a backdrop.
The shelf entry also uses readable outgoing ink until the backdrop reveal ends.
Small outlines on icons and labels retain legibility instead. Depth lettering
is enlarged without horizontal stretching and retains the original color ramp.
A static edge-only relief is masked out of the glyph face, so it does not darken
the interior. Neither adds a timeline or changes the 345 ms reveal.
