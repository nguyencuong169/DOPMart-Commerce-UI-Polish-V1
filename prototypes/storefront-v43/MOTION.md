# V43 product-stage motion

The user selected the standalone **`public/DOP-Mart.html`** in the DOP Mart
Site (source `5dae9bf`), not the 6722 preview or the Vue V36/V44 showroom.
It matches the download ZIP's `index.html` byte for byte (SHA-256
`0b5754f7a1e5b17dd598d9caefb6a62b0ac2487bf3b695cc07dbd324bfb50965`).
The confirmed scope is the Next / Previous ProductDetail handoff. Existing
List ↔ Detail, Combo, and all V43 data and layout are kept.

| Interaction | Sites V36 behavior carried into V43 |
| --- | --- |
| List → Detail | Shelf dims to 68% in 140 ms; new scene uses the original intro, pack and purchase rises (260/335/280 ms with 0/35/65 ms delay). |
| Next / Previous | Replay the standalone HTML's **one** 345 ms reveal with easing `.48,.05,.46,.98`, 25 keyframes and 49 points on the wave edge. The HTML original moves left-to-right on both controls; V43 retains it for Previous and mirrors the geometry for Next, which enters from the right. No brightness wash or staggered entry plays on top; old scene stays below until the reveal finishes. |
| Detail → List | 135 ms detail fade, restore shelf filters, scroll and focus, then animate the visible packs using the Sites 245 ms return beat. |
| Reduced motion | No sweep or entrance animation. |

The standalone shared-image ghost, translating backdrop curtain and independent
depth-text tweens from the previous V43 pass were removed; running them with the
Sites sequence would animate the same handoff twice. Preserve V43's API-backed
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
Small outlines on icons and labels retain legibility instead. Depth lettering
is enlarged without horizontal stretching and retains the original color ramp.
A static edge-only relief is masked out of the glyph face, so it does not darken
the interior. Neither adds a timeline or changes the 345 ms reveal.

## Catalog ⇄ Detail
When the selected shelf and detail stages share a decoded packshot, a fixed
image copy travels between the measured crop windows. Back restores the exact
category, scroll, and focused card before measuring its landing pose. The
background wave moves separately using a fixed curved mask; the incoming
product does not run a second lift. The original shelf timing still owns the
other cards. Missing or mismatched artwork, changed return destinations, and
reduced motion keep ordinary navigation. Detail-to-detail and unit motion
remain separate. Browser regression: `qa/v43-shelf-flight.py`.
