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

## Graphify knowledge graph (bắt buộc)

Trước khi bắt đầu任何 tác vụ ảnh hưởng đến code, mọi session AI mới phải gọi `/graphify query "<câu hỏi liên quan>"` trên `graphify-out/graph.json` đã tồn tại và đọc `GRAPH_REPORT.md` để nắm kiến trúc, thay vì đọc lại toàn bộ `src/`. Graph lưu tại `graphify-out/` (graph.json, GRAPH_REPORT.md, graph.html).

Khi có thay đổi code, cấu hình, dependencies hoặc xóa/thêm file, phải gọi lại `/graphify` (hoặc `/graphify --update`) để rebuild/cập nhật `graph.json` và `GRAPH_REPORT.md` trước khi kết thúc session, đảm bảo tài liệu mô tả luôn đồng bộ với code thực tế.

