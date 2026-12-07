# Repository development instructions

For every task affecting DOP Mart Admin (including UI, logic, API, database and shared code), MUST read and follow [the mandatory Admin engineering contract](.ui-craft/brief.md) before making changes. Inspect the relevant templates in `apps/admin/design-system` and existing common components. Reuse the logout confirmation pattern, semantic button variants and shared controls. Do not introduce native browser confirmation dialogs or independent design systems.

Follow the acceptance gate in the contract. Report actual verification and blockers; do not claim tests that were not run. Document approved exceptions and update the contract when shared patterns change. Preserve unrelated Storefront behavior.
