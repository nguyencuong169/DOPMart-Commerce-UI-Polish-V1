# DOP Community Board — Product & Technical Specification

Status: Implementation baseline; the confirmed decisions in `docs/community-board-po-decisions.md` override conflicting proposals below.  
Target: Storefront + API + PostgreSQL/Prisma  
Feature key: COMMUNITY_BOARD  
Proposed route: `/community`  
Branch: `feature/community-board-mvp-spec`

## 1. Product definition

DOP Community Board is a lightweight, friendly community noticeboard for colleagues to publish short posts and interact. It is not a marketplace checkout flow and must not create Cart, Checkout, Payment or Order records.

Supported post intents:
- `LOST_FOUND`: lost/found items and help requests.
- `SHARE`: moments, recommendations, cute objects, office-life sharing.
- `PASS_EXCHANGE`: passing on or exchanging drinks, snacks and personal items. No in-app payment.
- `MESSAGE`: friendly notes, appreciation and light-hearted messages.
- `OTHER`: fallback category.

Product principles:
1. Fast posting: a colleague can publish a short text post in under a minute.
2. Social, not transactional: reactions, comments, likes and saved posts are the core interactions.
3. Clear lifecycle: active posts expire automatically; the owner can close a post early.
4. Trust and safety: authenticated authors, reporting, moderation, rate limits and privacy-aware author display.
5. Mobile-first: feed and composer must work comfortably at 360–390px.

## 2. Audience and access decision

Confirmed Product Owner decision: **any registered DOP MART Customer with a valid signed-in session may use the Community Board**.

- Anonymous visitors and customers without a valid session cannot access community pages or APIs.
- Reuse the existing `Customer` and `CustomerSession` Bearer-token authentication. Do not require employee verification, company email validation, HR directory or SSO.
- Author identity is always visible; anonymous or pseudonymous posts are not allowed.
- Every community API endpoint, including image reads, must validate the active CustomerSession server-side. Frontend route guards are supplementary only.
- Ownership and interaction identity are derived exclusively from the authenticated Customer.

## 3. Information architecture

Storefront navigation entry: “Bảng rao vặt” / “Cộng đồng”.

Routes:
- `/community`: feed, search, category filters, status tabs.
- `/community/new`: create post.
- `/community/:id`: post detail, reactions and comments.
- `/community/mine`: authored posts and lifecycle management.
- `/community/saved`: saved posts.

Feed controls:
- Category chips: Tất cả, Tìm đồ, Chia sẻ, Pass đồ, Lời nhắn, Khác.
- Sort: Mới nhất (default), Sắp hết hạn.
- Feed tabs: Đang hiệu lực, Đã đóng (optional; expired/closed are visible on detail and My Posts, not mixed into default feed).
- Search title/body.
- Primary CTA: “Đăng tin”.

Post card:
- Author avatar/initials and display name (or approved privacy alias).
- Category badge.
- “Mới đăng” freshness badge (derived from createdAt; not a persisted lifecycle status).
- Relative created time and expiry countdown.
- Title and body excerpt.
- Optional up to 4 images.
- Like/reaction count, comment count, save action.
- Status label: “Đang hiệu lực”, “Hết hạn”, “Không còn khả dụng”.
- Detail link.

Composer:
- Category (required).
- Title (required, 5–100 chars).
- Body (required, 10–1,000 chars).
- Optional images (0–4, JPEG/PNG/WebP, max 5 MB each; server-side validation).
- Expiration preset (required): 1 day, 3 days, 7 days, 14 days, custom up to 30 days.
- Preview and publish.
- For PASS_EXCHANGE: optional item condition and optional asking price/note; this is descriptive only, no payment integration.
- For MESSAGE: display author identity rules clearly; anonymous posting is out of MVP unless moderated anonymous identity is explicitly approved.

My Posts:
- Active, Expired, Closed tabs.
- Edit active post (policy: allow edits while active; edits do not extend expiry automatically).
- Close post early with confirmation.
- Closed post remains visible to its owner and in historical detail as “Không còn khả dụng”.
- Expired post remains visible to owner, cannot receive new comments/reactions, and may be renewed by owner through a new expiry selection.

## 4. Lifecycle and business rules

Persisted post status:
- `ACTIVE`: published and `expiresAt > now`.
- `EXPIRED`: expiry reached.
- `CLOSED`: owner closed early; public UI label is “Không còn khả dụng”.
- `HIDDEN`: hidden by moderator after report/review; not shown in public feed.

Do not persist `NEW` as a lifecycle status. “Mới đăng” is a derived badge, e.g. created within the last 24 hours, independent of ACTIVE.

Lifecycle:
- Publish -> ACTIVE.
- ACTIVE + expiresAt <= now -> EXPIRED.
- ACTIVE + owner closes -> CLOSED.
- ACTIVE + moderator hides -> HIDDEN.
- CLOSED / EXPIRED / HIDDEN cannot be reopened in MVP. Owner may duplicate/repost as a new post.
- Comments and reactions are accepted only while post is ACTIVE.
- Owner can delete own post only before interaction; otherwise use soft removal / moderation status to preserve discussion integrity.
- Expiry must be server-authoritative. Do not rely on browser timers.
- Feed/detail queries must treat `expiresAt <= now` as expired even if the background expiry worker has not yet run.
- Background worker should batch-update ACTIVE posts to EXPIRED at least every 5 minutes. If no scheduler infrastructure exists, add a NestJS scheduled task only after confirming dependency/deployment support; lazy expiry in read paths is mandatory.

Default expiry recommendation:
- LOST_FOUND: 7 days.
- SHARE: 7 days.
- PASS_EXCHANGE: 3 days.
- MESSAGE: 7 days.
- OTHER: 7 days.
Allow author to select 1/3/7/14 days; hard maximum 30 days.

## 5. Reactions, likes, saves and comments

Reaction set for MVP:
- `LIKE` (👍)
- `LOVE` (❤️)
- `HAHA` (😂)
- `WOW` (😮)
- `CARE` (🥰)

Rules:
- One reaction per user per post. Selecting another reaction replaces the previous one; selecting the current reaction toggles it off.
- Like is represented by `LIKE`; do not create a second overlapping like counter.
- Save/bookmark is private to the current user and separate from reactions.
- Comment length 1–500 chars; plain text only in MVP.
- Top-level comments only in MVP. Replies/threads can be Phase 2.
- Author can delete own comment; post owner can hide/delete comments on their post; moderator can remove any comment.
- Comment edits are not in MVP (delete and repost instead).
- Expired/closed/hidden posts are read-only; no new comments/reactions.
- Show reaction summary and current user's selected reaction.

## 6. Data model proposal

Use the existing `Customer` identity, with a later employee-verification relation/flag once access policy is approved.

### CommunityPost
- id: String @id @default(cuid())
- authorId: String (FK Customer)
- category: String (enum-like values above)
- title: String
- body: String
- status: String @default("ACTIVE")
- expiresAt: DateTime
- closedAt: DateTime?
- hiddenAt: DateTime?
- createdAt: DateTime @default(now())
- updatedAt: DateTime @updatedAt
- images: CommunityPostImage[]
- comments: CommunityComment[]
- reactions: CommunityReaction[]
- saves: CommunitySavedPost[]
- reports: CommunityReport[]
Indexes: (status, expiresAt, createdAt), (authorId, createdAt), (category, status, createdAt).

### CommunityPostImage
- id, postId, imagePath, sortOrder, createdAt.
- Max 4 images per post; validate actual MIME and file signature, not filename only.

### CommunityComment
- id, postId, authorId, body, status (VISIBLE/HIDDEN/REMOVED), createdAt, updatedAt.
- Indexes: (postId, createdAt), (authorId, createdAt).

### CommunityReaction
- id, postId, customerId, type, createdAt, updatedAt.
- Unique: (postId, customerId). This enforces one active reaction per person per post.

### CommunitySavedPost
- postId, customerId, createdAt.
- Composite primary key (postId, customerId).

### CommunityReport
- id, postId, reporterId, reason, details, status (OPEN/REVIEWED/DISMISSED), createdAt, reviewedAt, reviewedByStaffId?.
- Unique or rate-limited duplicate reports per reporter/post.
- Indexes: (status, createdAt), (postId, createdAt).

Avoid hard-deleting posts with comments/reactions. Prefer lifecycle statuses and soft moderation. Keep auditability without exposing hidden content publicly.

## 7. API contract proposal

Base prefix: `/api/community`. All mutations require customer Bearer session. Feed visibility must pass CommunityAccessPolicy.

Public-to-authorized feed:
- `GET /posts?category=&status=ACTIVE&sort=recent|expiring&cursor=&limit=20`
- `GET /posts/:id`
- `GET /posts/:id/comments?cursor=&limit=30`

Authenticated mutations:
- `POST /posts`
- `PATCH /posts/:id` (author only; ACTIVE only)
- `POST /posts/:id/close` (author only; ACTIVE only)
- `POST /posts/:id/reactions` body { type }
- `DELETE /posts/:id/reactions`
- `PUT /posts/:id/save`
- `DELETE /posts/:id/save`
- `POST /posts/:id/comments`
- `DELETE /comments/:id` (author/post owner/moderator policy)
- `POST /posts/:id/reports`
- `GET /mine?status=ACTIVE|EXPIRED|CLOSED`
- `GET /saved`

Admin moderation (staff-authenticated):
- `GET /admin/community/reports?status=OPEN`
- `POST /admin/community/posts/:id/hide`
- `POST /admin/community/posts/:id/restore` (only if policy allows and not expired)
- `POST /admin/community/comments/:id/remove`
- `POST /admin/community/reports/:id/resolve`

API requirements:
- Validate all strings, enums, IDs, pagination and expiry ranges server-side.
- Use ownership checks in every mutation.
- Return stable DTOs; do not expose password/session hashes or private report details.
- Rate-limit post creation, comments, reactions and reports per authenticated customer.
- Use transactions for create post + image metadata, reaction upsert/toggle and moderation.
- Use cursor pagination, not unbounded findMany.
- Sanitize/escape rendered text; no v-html for user-generated content.
- Add CSRF/origin protections if cookie auth is introduced; current Bearer token model is retained.
- Add structured moderation/audit logs for staff actions.

## 8. UI states and interaction details

Feed:
- Initial loading skeleton.
- Empty category state with “Đăng tin đầu tiên”.
- Error state with retry.
- Infinite load / “Xem thêm”.
- New post appears at top after publish.
- Optimistic reaction only if rollback is implemented on API failure.
- Disabled reaction/comment actions on expired/closed posts.

Post detail:
- Loading, not found, hidden, expired, closed, active.
- Owner sees “Đóng tin”; non-owner does not.
- Owner sees edit action only while ACTIVE.
- Comment composer hidden/disabled for non-active posts.
- Confirm early close with a project-standard modal, not browser confirm.

Composer:
- Client and server validation.
- Character count.
- Image upload progress and remove.
- Expiry preview (“Tin tự hết hạn vào…”).
- Prevent duplicate submit.
- Success only after API confirms.

Accessibility:
- 44px minimum touch targets.
- Keyboard-operable reaction menu and comment form.
- Accessible names for icon-only controls.
- Status communicated in text, not color alone.
- Respect reduced motion.

## 9. Moderation, safety and privacy

- Authenticated authors only.
- Report reasons: spam, inappropriate, harassment, scam/fraud, privacy exposure, other.
- Staff moderation roles should be explicit; do not grant all staff roles automatically.
- Moderators can hide posts/comments; hidden posts must not leak in feed, search, saved list or public detail.
- Rate limits: recommended initial caps 5 posts/day, 20 comments/hour, 30 reactions/minute, 5 reports/day; tune after observing abuse.
- Disallow personal phone numbers, home addresses and sensitive personal information in anonymous messages? At minimum provide a warning and reporting mechanism; do not promise automatic detection unless implemented.
- Prohibit harassment, doxxing, impersonation, threats, illegal sales and discriminatory content.
- “Lời nhắn tình cảm” should remain respectful. No anonymous targeting, repeated unwanted contact or publishing identifiable personal details without consent.
- PASS_EXCHANGE is peer-to-peer coordination only. DOP does not collect money, guarantee goods, mediate disputes or create an order.
- Provide Community Guidelines and privacy notice before first publish.

## 10. Non-functional requirements

- Feed query p95 target < 500ms under expected launch traffic (measure in staging).
- Use indexes for status/expiry/category/author/time.
- Images must be resized/compressed, stored outside DB and served through controlled URLs.
- Do not store binary images in PostgreSQL.
- Expiry worker must be idempotent and batch-safe.
- Avoid N+1 counts: aggregate comments/reactions and current-user state efficiently.
- Protect against concurrent duplicate reactions with database uniqueness.
- Keep all timestamps UTC; render local timezone in UI.
- Log moderation actions and security-relevant failures without logging access tokens.

## 11. MVP acceptance criteria

1. An authenticated registered DOP MART Customer can create a post with category, title, body and optional images.
2. Post is visible in feed immediately after successful persistence.
3. Feed supports category filtering and recent-first ordering.
4. “Mới đăng” is derived from creation time; “Đang hiệu lực” derives from status and expiry.
5. Author can set expiry within allowed range.
6. Expired posts are not actionable even before background worker runs.
7. Lazy server-side expiry enforcement marks stale ACTIVE posts EXPIRED before feed, Mine, Saved and detail interactions; a scheduled expiry worker remains future operational work.
8. Owner can close an active post; public card/detail shows “Không còn khả dụng”.
9. Other eligible colleagues can react, change/remove their reaction, save and comment on active posts.
10. Duplicate reactions are prevented by database constraint.
11. Closed/expired/hidden posts reject new comments and reactions server-side.
12. Owner can view own Active/Expired/Closed/Hidden posts; hidden posts are excluded from public and saved feeds.
13. Reporting and staff moderation are Phase 2; the current MVP supports the HIDDEN visibility rule but does not yet include a report queue or moderator UI.
14. Anonymous users and invalid/expired CustomerSessions cannot access community APIs or image assets.
15. User-generated text is escaped; invalid/oversized images are rejected.
16. Mobile layout works at 360px, 375px and 390px; no horizontal overflow.
17. Source-level contract checks are present; real API integration and two-customer browser E2E tests remain a release gate.
18. Prisma schema and canonical `apps/api/prisma/ddl.sql` stay synchronized. The current `db-setup.ts` drops/recreates the public schema, so never run it against production or an existing shared database.

## 12. Delivery backlog

### P0 — Product and access foundation
- PO-01 Confirm internal-only vs all DOP users.
- PO-02 Define company identity verification.
- SEC-01 Implement CommunityAccessPolicy and authorization tests.
- DB-01 Add Prisma models and matching canonical DDL.
- API-01 Add post create/read/list/mine/close endpoints.
- API-02 Add expiry enforcement and idempotent expiry worker.
- UI-01 Add community route, nav entry and feed.
- UI-02 Add post composer and detail page.

### P1 — Engagement
- API-03 Add reactions, saves and comments.
- UI-03 Add reaction picker, comments and saved list.
- UI-04 Add owner post management and close confirmation.
- QA-01 Add mobile/accessibility coverage.

### P2 — Trust and operations
- API-04 Add report and staff moderation endpoints.
- ADMIN-01 Add moderation queue to Admin only after reading Admin design-system contract.
- OPS-01 Add image storage policy, cleanup and monitoring.
- ANALYTICS-01 Track post creation, feed engagement, reaction rate, comments and expiry/close rate.

## 13. Product metrics

- Weekly active contributors.
- Posts created per active colleague.
- Feed view -> post detail CTR.
- Reaction rate = posts with >=1 reaction / active posts.
- Comment rate = posts with >=1 comment / active posts.
- Time to first interaction.
- Percentage of posts closed by owner before expiry.
- Report rate and moderation response time.
- Expired post ratio.
- Returning community visitors.

## 14. Open decisions

1. Is this strictly for verified employees, or for every registered DOP MART user?
2. Should author identity always be visible, or may “Lời nhắn” be anonymous/pseudonymous?
3. Should a closed post remain publicly readable as “Không còn khả dụng”, or be visible only to its author?
4. Which company verification method is available (email domain, employee list, SSO or staff approval)?
5. Are image attachments required in MVP, or can launch start text-only?
