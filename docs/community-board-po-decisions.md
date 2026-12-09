# DOP Community Board — Product Owner Decision Log

Date: 2026-12-09
Feature: COMMUNITY_BOARD
Related specification: docs/community-board-product-spec.md
Branch: feature/community-board-mvp-spec

## Confirmed decision: access policy

The Product Owner confirmed: **only registered DOP MART users may use the Community Board**.

For MVP, interpret this as registered users who are currently authenticated:
- Anonymous visitors cannot access the community feed, search, post detail or interactions.
- Registered users without an active session must sign in before accessing the feature.
- Authenticated registered users may view posts and create posts, comment, react, save and report, subject to moderation, ownership checks and rate limits.
- Every community API read and write endpoint must enforce the existing CustomerSession/Bearer authentication server-side.
- Reuse the existing Customer identity. Do not introduce employee verification, company email validation, HR directory, or SSO as a dependency.
- Post ownership and interaction identity are tied to the authenticated Customer.

## Architecture implications

1. Add the Community navigation entry only for authenticated users; unauthenticated deep links should redirect to the existing sign-in flow and return to the requested community route after successful login.
2. Protect feed, detail, search, comments, reactions, saves, reports and My Posts at the API layer.
3. Do not rely on frontend route guards or hidden controls as the security boundary.
4. Apply existing session expiry and logout behavior consistently.
5. Add tests for anonymous access denied, authenticated access allowed, expired/invalid session denied, and ownership enforcement.

## Still open for Product Owner decision

- Confirmed: anonymous/pseudonymous posts are not allowed. Always display the authenticated Customer author.
- Confirmed: closed posts remain readable to authenticated users and display “Unavailable · Không còn khả dụng”. They are read-only: no new comments, reactions, saves or uploads. Users may copy/share the link.
- Confirmed: allow up to 4 JPEG, PNG or WebP images per post, max 5 MB each. Validate file signatures server-side and store image files outside PostgreSQL; keep only metadata/path in the database.
