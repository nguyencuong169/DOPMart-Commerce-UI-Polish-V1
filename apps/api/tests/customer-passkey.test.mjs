import assert from 'node:assert/strict';
import test from 'node:test';
import {customerPasskeyConfig} from '../src/customer-passkey-config.ts';
const cfg=(origin,rpId,NODE_ENV='production')=>customerPasskeyConfig({CUSTOMER_PASSKEY_ORIGIN:origin,CUSTOMER_PASSKEY_RP_ID:rpId,NODE_ENV});
test('passkeys require a configured exact RP hostname and secure origin',()=>{
 assert.equal(customerPasskeyConfig({}),null);
 assert.deepEqual(cfg('https://shop.example.test','shop.example.test'),{origin:'https://shop.example.test',rpId:'shop.example.test'});
 for(const [origin,domain] of [['http://shop.example.test','shop.example.test'],['https://shop.example.test/path','shop.example.test'],['https://shop.example.test','example.test'],['https://evil.example.test','shop.example.test'],['https://user:pass@shop.example.test','shop.example.test'],['https://shop.example.test/?x=1','shop.example.test']])assert.equal(cfg(origin,domain),null);
});
test('loopback HTTP is allowed only outside production; LAN HTTP is not',()=>{
 assert.ok(cfg('http://localhost:5173','localhost','test'));
 assert.equal(cfg('http://localhost:5173','localhost'),null);
 assert.equal(cfg('http://192.168.1.5:5173','192.168.1.5','development'),null);
});
