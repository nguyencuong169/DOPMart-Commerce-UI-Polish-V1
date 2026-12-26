import assert from 'node:assert/strict';
import test from 'node:test';
import {guestPendingPolicy,guestPendingAllowed} from '../src/guest-pending-policy.ts';
test('guest caps use safe defaults and reject unsafe env values',()=>{
 assert.deepEqual(guestPendingPolicy({}),{orders:40,units:1000,orderUnits:600});
 assert.deepEqual(guestPendingPolicy({GUEST_MAX_PENDING_ORDERS:'0',GUEST_MAX_PENDING_BASE_UNITS:'Infinity',GUEST_MAX_ORDER_BASE_UNITS:'-1'}),{orders:40,units:1000,orderUnits:600});
});
test('guest caps enforce order count and total physical stock including pack units',()=>{
 const policy=guestPendingPolicy({GUEST_MAX_PENDING_ORDERS:'2',GUEST_MAX_PENDING_BASE_UNITS:'12',GUEST_MAX_ORDER_BASE_UNITS:'8'});
 assert.equal(guestPendingAllowed(policy,1,4n,8),true);
 assert.equal(guestPendingAllowed(policy,1,5n,8),false);
 assert.equal(guestPendingAllowed(policy,2,0n,1),false);
 assert.equal(guestPendingAllowed(policy,0,0n,9),false);
 assert.equal(guestPendingAllowed(policy,0,0n,0),false);
});
