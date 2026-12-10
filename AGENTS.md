# Repository development instructions

For every task affecting DOP Mart Admin (including UI, logic, API, database and shared code), MUST read and follow [the mandatory Admin engineering contract](.ui-craft/brief.md) before making changes. Inspect the relevant templates in `apps/admin/design-system` and existing common components. Reuse the logout confirmation pattern, semantic button variants and shared controls. Do not introduce native browser confirmation dialogs or independent design systems.

Follow the acceptance gate in the contract. Report actual verification and blockers; do not claim tests that were not run. Document approved exceptions and update the contract when shared patterns change. Preserve unrelated Storefront behavior.

## Storefront color and interaction contract
For every Storefront change, read the Storefront section of [.ui-craft/brief.md](.ui-craft/brief.md). Reuse existing semantic color tokens for every interaction state. Run `npm run lint:colors -- <base> <head>` before handoff. Do not introduce raw color literals or bypass the CI guard. Preserve campaign artwork.

## Mandatory development ports and host policy
Never change the service ports or restrict host access in Vite/API configs:
- API (`apps/api`): port `3000`, listen host `0.0.0.0`
- Frontend (`apps/storefront`): port `5173`, `host: '0.0.0.0'`, `allowedHosts: true`
- Backend / Admin (`apps/admin`): port `5714`, `host: '0.0.0.0'`, `allowedHosts: true`

