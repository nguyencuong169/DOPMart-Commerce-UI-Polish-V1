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

- Whether affectionate messages may be anonymous/pseudonymous. Recommended MVP: author identity visible.
- Whether closed posts remain readable to all authenticated users with an “Không còn khả dụng” label, or become visible only to their author.
- Whether image attachments are required at MVP launch.
