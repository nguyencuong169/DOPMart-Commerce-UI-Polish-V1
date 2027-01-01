# Repository development instructions

For every task affecting DOP Mart Admin (including UI, logic, API, database and shared code), MUST read and follow [the mandatory Admin engineering contract](.ui-craft/brief.md) before making changes. Inspect the relevant templates in `apps/admin/design-system` and existing common components. Reuse the logout confirmation pattern, semantic button variants and shared controls. Do not introduce native browser confirmation dialogs or independent design systems.

Follow the acceptance gate in the contract. Report actual verification and blockers; do not claim tests that were not run. Document approved exceptions and update the contract when shared patterns change. Preserve unrelated Storefront behavior.

## Storefront color and interaction contract
For every Storefront V1 UI change, follow the mandatory cross-surface layout, typography, spacing, icon/CTA and responsive verification contract in [Design System Rules — Phần 6](docs/DESIGN_SYSTEM_RULES.md#phần-6--hợp-đồng-ui-v1-toàn-bộ-bề-mặt-01012027). Apply it to pages, shared components, modal/drawer/right panel, state surfaces and bottom navigation; preserve documented artwork and other-design exceptions. Follow [Phần 7 — Chuẩn màu, disclosure và masthead](docs/DESIGN_SYSTEM_RULES.md#phần-7--chuẩn-màu-disclosure-và-masthead-01012027): one canonical V1 red, neutral labels/icons, semantic feedback, shared mobile disclosures, compact titles and stable hero/sticky navigation. Follow Phần 8 of docs/DESIGN_SYSTEM_RULES.md for form rhythm, UI Kit adoption/role-based exceptions and full-bleed authentication.
For every Storefront change, read the Storefront section of [.ui-craft/brief.md](.ui-craft/brief.md). Reuse existing semantic color tokens for every interaction state. Run `npm run lint:colors -- <base> <head>` before handoff. Do not introduce raw color literals or bypass the CI guard. Preserve campaign artwork.

## Vue 3 + Pure CSS & UI Redesign Rules (Bắt buộc)
1. **Strict Pure CSS:** Mọi style trong DOP Mart phải được viết bằng **Pure CSS** trong `<style scoped>` của component hoặc hệ thống Design Tokens (`:root` variables tại `apps/storefront/src/assets/styles/design-tokens.css` và các stylesheet V1 tương ứng). **Tuyệt đối cấm** sử dụng Tailwind CSS classes hoặc inline style bừa bãi.
2. **21st MCP Translation Rule:** Khi sử dụng **21st MCP** (`https://21st.dev`) để tham khảo ý tưởng bố cục, micro-interaction hoặc lấy SVG logo/minh họa, **bắt buộc** phải chuyển đổi hoàn toàn mã nguồn React/Tailwind sang **Vue 3 `<script setup lang="ts">` + Pure CSS** dùng Design Tokens của dự án trước khi lưu file.
3. **Safety Gate:** Mọi thay đổi sau khi refactor hoặc redesign bắt buộc phải vượt qua kiểm tra TypeScript (`npx vue-tsc --noEmit` trong `apps/storefront` và `npm run lint:colors` khi chỉnh màu) và **bảo toàn 100%** toàn bộ `props`, `emits`, API calls, store bindings, route params và logic nghiệp vụ hiện có.

## Mandatory development ports and host policy
Keep the established development ports and trusted office LAN access:
- API (`apps/api`): port `3000`, dev host `0.0.0.0`.
- Frontend (`apps/storefront`): port `5173`, dev host `0.0.0.0`.
- Admin (`apps/admin`): port `5174`, dev host `0.0.0.0`.
- V43 (`prototypes/storefront-v43`): port `5175`, dev host `0.0.0.0`.

IP-based LAN access stays available by default; use `DOP_DEV_LAN=0` for loopback-only sessions. Custom DNS names use the exact `DOP_DEV_ALLOWED_HOSTS` allowlist, not wildcard hosts. Production API binds loopback by default behind the reverse proxy; never expose development servers to the public internet. Preserve the explicit browser-safe shared-module allowlist; do not expose the monorepo/API sources to Vite.

## Storefront V1 form-sheet acceptance

Use `DopResponsiveFormSheet` for modal form, filter and selection surfaces. Follow [the page-by-page form sheet acceptance checklist](docs/V1_RESPONSIVE_FORM_SHEET_ACCEPTANCE.md); preserve master layouts and explicitly document separate confirmation, navigation, lightbox and inline interactions. Never reintroduce duplicate native modal ownership for an eligible V1 editor.

## Graphify knowledge graph (bắt buộc)

Trước khi bắt đầu bất kỳ tác vụ ảnh hưởng đến code, mọi session AI mới phải gọi `/graphify query "<câu hỏi liên quan>"` trên `graphify-out/graph.json` đã tồn tại và đọc `GRAPH_REPORT.md` để nắm kiến trúc, thay vì đọc lại toàn bộ `src/`. Graph lưu tại `graphify-out/` (graph.json, GRAPH_REPORT.md, graph.html).

Khi có thay đổi code, cấu hình, dependencies hoặc xóa/thêm file, phải gọi lại `/graphify` (hoặc `/graphify --update`) để rebuild/cập nhật `graph.json` và `GRAPH_REPORT.md` trước khi kết thúc session, đảm bảo tài liệu mô tả luôn đồng bộ với code thực tế.

## Ponytail (lazy senior dev mode)

Applies Ponytail rules from `.clinerules/ponytail.md`: prefer the smallest complete change, skip unrequested features, reuse existing code, and end replies with what was skipped and any user-facing risk.
