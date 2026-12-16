# V43 spatial morph, reimplemented from the prior acceptance criteria

The original unpublished `a5479ef` could not be recovered. This is a new implementation on top of the V43 detail polish `f7875fd`, not a merge of that Git object. Home and Catalog preserve the same shell and header. Existing non-route shelf reveals, detail-to-detail sweeps and Combo are untouched.

The shared-element layer copies the exact visible WebP, including the cropping wrapper when both frames match. It snapshots viewport bounds before changing routes; the browser history and the existing controller own filters, page and scroll. The return destination is the current product, not the original selection. Missing, offscreen or mismatched destinations fall back to a short fade; resize, Back and reduced motion clean up the ghost and release the lock. The GSAP catalog entrance clears temporary transforms so hover remains independent.

QA: `npm run build:v43`, `npm run test:v43`, `qa/v43-detail-polish.py` and `qa/v43-morph.py` on a loopback Vite preview. The browser tests use API-shaped catalog fixtures and real repository artwork. A simulated authenticated cart verifies the client PUT uses the selected sale-unit ID; this is not a production database test. No DB migration or server writes are required.
