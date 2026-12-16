# V43 showroom motion

Compared `public/DOP-Mart.html` (original: entrance ease `.16,.76,.22,1`; 345 ms per-frame polygon wave; shelf enters from column 4 → 1) with the V43 Unified Motion HTML (shared art `.24,.72,.24,1`; 450/390 ms; directional art 340/300 ms; colour changes independently). The Vue storefront keeps its existing routes and layouts.

| Movement | Desktop | Compact |
| --- | ---: | ---: |
| Shared SKU artwork, List ↔ Detail | 450 ms | 390 ms |
| Artwork for Next/Previous | 340 ms | 300 ms |
| Directional backdrop | 600 ms | 500 ms |
| Entry backdrop, including List → Detail | 660 ms | 540 ms |

`src/storefront/motionTiming.ts` is the tuning sheet. A single temporary artwork layer starts at the painted source, respects partially visible cards when at least 45% of the pack remains visible, and lands using uniform scale. Crops that differ, wrong URLs/SKUs, hidden targets, and viewport changes do not fly. The detail curtain owns its layer; do not add a second whole-page fade, blur, or full-screen polygon tween. The path remains fixed; opposite transforms move the edge without dragging the background texture. Adjacent scenes coalesce queued directions while a curtain is running. Reduce Motion skips the flight and uses the existing 180 ms detail fade.

Leave the carousel/hero styling, card hover states and drawer animations in place. They have owners outside the shared detail transition.
