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

test('normal npm dev defaults to the fixed localhost storefront, never a production or partial configuration',()=>{
 const expected={origin:'http://localhost:5173',rpId:'localhost'};
 assert.deepEqual(customerPasskeyConfig({npm_lifecycle_event:'dev'}),expected);
 assert.deepEqual(customerPasskeyConfig({NODE_ENV:'development',CUSTOMER_PASSKEY_ORIGIN:' ',CUSTOMER_PASSKEY_RP_ID:''}),expected);
 assert.equal(customerPasskeyConfig({NODE_ENV:'production',npm_lifecycle_event:'dev'}),null);
 assert.equal(customerPasskeyConfig({npm_lifecycle_event:'start'}),null);
 assert.equal(customerPasskeyConfig({NODE_ENV:'test'}),null);
 assert.equal(customerPasskeyConfig({NODE_ENV:'development',CUSTOMER_PASSKEY_ORIGIN:'http://localhost:5173'}),null);
 assert.equal(customerPasskeyConfig({NODE_ENV:'development',CUSTOMER_PASSKEY_RP_ID:'localhost'}),null);
 assert.deepEqual(cfg('http://localhost:4174','localhost','development'),{origin:'http://localhost:4174',rpId:'localhost'});
 assert.equal(cfg('http://192.168.1.5:5173','192.168.1.5','development'),null);
});
