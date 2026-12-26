import assert from 'node:assert/strict';
import test from 'node:test';
import {guestExpiryMinutes,guestExpiryCutoff} from '../src/guest-expiry-policy.ts';
test('pending guest expiry defaults to sixty minutes, zero disables',()=>{
 assert.equal(guestExpiryMinutes(undefined),60);assert.equal(guestExpiryMinutes('0'),0);
 assert.equal(guestExpiryMinutes('120'),120);assert.equal(guestExpiryMinutes('-1'),60);
 assert.equal(guestExpiryMinutes('Infinity'),60);assert.equal(guestExpiryMinutes('10081'),60);
 const now=new Date(3600000);
 assert.equal(guestExpiryCutoff(now,0),null);assert.equal(+guestExpiryCutoff(now,60),0);
});
