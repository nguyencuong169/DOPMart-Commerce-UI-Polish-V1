# V43 ProductDetail polish
Scope: the V43 detail surface, edges, variant display and descriptions. The application routes, purchase behavior, API/DB, animations and Combo behavior retain the current remote baseline. This branch starts from master 033000a; the earlier unpublished a5479ef shared-image transition was not available here, so this is not a validation of that transition.

QA: build and unit tests via `npm run build:v43` and `npm run test:v43`. Run `qa/v43-detail-polish.py` with `CHROME` and a loopback Vite preview at port 5175. The script intercepts read-only catalog responses with known test fixtures and uses the repository WebP files; no account, inventory or order is mutated. Review Red Bull, two milk sizes and Zoo Jelly at 1440×900, 1024×768, 390×844 and 320×640.
