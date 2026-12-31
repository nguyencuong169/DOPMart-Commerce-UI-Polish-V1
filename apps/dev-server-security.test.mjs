import { test } from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import { devServerSecurity, isTrustedDevHost, frontendSharedFiles } from './dev-server-security.mjs';

test('explicit loopback mode and exact hostname matching', () => {
 const policy = devServerSecurity({DOP_DEV_LAN: '0'});
 assert.equal(policy.host, '127.0.0.1');
 assert.equal(isTrustedDevHost('localhost:5173', policy), true);
 assert.equal(isTrustedDevHost('127.0.0.1:5173', policy), true);
 assert.equal(isTrustedDevHost('[::1]:5173', policy), true);
 assert.equal(isTrustedDevHost('10.0.0.55:5173', policy), false);
 assert.equal(isTrustedDevHost('attacker.example', policy), false);
 assert.equal(isTrustedDevHost('localhost@attacker.example', policy), false);
 assert.equal(isTrustedDevHost(undefined, policy), false);
});

test('LAN default retains literal IP and explicitly allowed host only', () => {
 const policy = devServerSecurity({ DOP_DEV_ALLOWED_HOSTS: 'office.example, test.example' });
 assert.equal(policy.host, '0.0.0.0');
 assert.equal(isTrustedDevHost('10.0.0.55:5173', policy), true);
 assert.equal(isTrustedDevHost('OFFICE.EXAMPLE:5173', policy), true);
 assert.equal(isTrustedDevHost('evil.office.example', policy), false);
 assert.throws(() => devServerSecurity({DOP_DEV_ALLOWED_HOSTS:'*'}), /exact hostnames/);
 assert.throws(() => devServerSecurity({DOP_DEV_ALLOWED_HOSTS:'https://evil.example'}), /exact hostnames/);
});

test('responsive artwork module is allowed without exposing the API source root', () => {
 const apps=resolve('fixture-apps');
 const files=frontendSharedFiles(apps);
 assert.ok(files.includes(resolve(apps,'product-artwork-variants.ts')));
 assert.ok(!files.includes(resolve(apps,'api')));
 assert.ok(!files.includes(resolve(apps,'api','src')));
});
