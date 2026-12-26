import { test } from "node:test";
import assert from "node:assert/strict";
import { RateLimiter } from "../src/rate-limit.ts";
import {
  issueAccess,
  verifyAccess,
  hashPassword,
  verifyPassword,
} from "../src/security.ts";
import { quote, transition, promotionQuotaAvailable } from "../src/commerce-domain.ts";
process.env.JWT_SECRET = "test-only-secret-".repeat(4);
test("rate limit and reset", () => {
  const r = new RateLimiter(2, 100);
  assert.ok(r.take("a", 0));
  assert.ok(r.take("a", 1));
  assert.equal(r.take("a", 2), false);
  assert.ok(r.take("a", 100));
});
test("separate clients", () => {
  const r = new RateLimiter(1);
  assert.ok(r.take("a"));
  assert.ok(r.take("b"));
});
test("bounded storage fails closed", () => {
  const r = new RateLimiter(1, 100, 1);
  assert.ok(r.take("a", 0));
  assert.equal(r.take("b", 1), false);
  assert.ok(r.take("b", 100));
});
test("password salts and verification", () => {
  const a = hashPassword("example password");
  assert.notEqual(a, hashPassword("example password"));
  assert.ok(verifyPassword("example password", a));
  assert.equal(verifyPassword("wrong", a), false);
});
test("JWT valid", () => {
  assert.equal(verifyAccess(issueAccess("a", "b")).sid, "b");
});
test("JWT tampering", () => {
  const t = issueAccess("a", "b");
  assert.throws(() => verifyAccess(t + "x"));
});
test("JWT oversized", () =>
  assert.throws(() => verifyAccess("x".repeat(4097))));
test("voucher expiry boundary", () => {
  const now = new Date();
  assert.throws(() =>
    quote(
      100,
      {
        kind: "fixed",
        value: 1,
        minimum: 0,
        active: true,
        startsAt: null,
        endsAt: now,
      },
      now,
    ),
  );
});
test("invalid totals", () => {
  for (const n of [-1, 1.5, Infinity, 2000000001])
    assert.throws(() => quote(n, null));
});
test("terminal order states", () => {
  for (const s of ["cancelled", "completed"])
    for (const t of [
      "pending",
      "confirmed",
      "shipping",
      "completed",
      "cancelled",
    ])
      assert.equal(transition(s, t), false);
});


test("promotion usage quota: zero is unlimited and the configured cap is enforced", () => {
  assert.equal(promotionQuotaAvailable(0, 0), true);
  assert.equal(promotionQuotaAvailable(0, 100000), true);
  assert.equal(promotionQuotaAvailable(1, 0), true);
  assert.equal(promotionQuotaAvailable(1, 1), false);
  assert.equal(promotionQuotaAvailable(5, 4), true);
  assert.equal(promotionQuotaAvailable(5, 5), false);
  assert.equal(promotionQuotaAvailable(-1, 0), false);
  assert.equal(promotionQuotaAvailable(5, -1), false);
});

test('async password KDF matches existing hashes and never accepts a dummy record', async () => {
 const { hashPasswordAsync, verifyPasswordAsync } = await import('../src/security.ts');
 const stored = hashPassword('legacy-compatible password');
 assert.ok(await verifyPasswordAsync('legacy-compatible password', stored));
 assert.equal(await verifyPasswordAsync('wrong', stored), false);
 assert.equal(await verifyPasswordAsync('wrong', undefined), false);
 assert.equal(await verifyPasswordAsync('wrong', 'malformed'), false);
 const asyncHash = await hashPasswordAsync('new password');
 assert.ok(verifyPassword('new password', asyncHash));
});

test('async KDF accommodates an ordinary concurrent office-login burst', async () => {
 const { verifyPasswordAsync } = await import('../src/security.ts');
 const guesses=await Promise.all(Array.from({length:12},()=>verifyPasswordAsync('fixture',null)));
 assert.ok(guesses.every(x=>x===false));
});
test('password work caps queue, expires waiters and releases slots exactly once', async()=>{
 const {PasswordWorkLimiter,PasswordWorkBusy}=await import('../src/security.ts');
 const limiter=new PasswordWorkLimiter(1,1,20);
 const release=await limiter.acquire();
 const pending=limiter.acquire();
 await assert.rejects(limiter.acquire(),PasswordWorkBusy);
 const expired=assert.rejects(pending,PasswordWorkBusy);
 await expired;release();release();
 const next=await limiter.acquire();next();
});
