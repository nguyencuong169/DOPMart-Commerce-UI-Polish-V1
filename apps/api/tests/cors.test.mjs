import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiOrigins } from '../src/cors.ts';

test('local origins include the three UIs and exclude unrelated ports', () => {
  for (const env of [undefined, 'development']) {
    const origins = apiOrigins(undefined, env);
    assert.deepEqual(origins, ['http://localhost:5173', 'http://localhost:5174',
      'http://localhost:5175', 'http://127.0.0.1:5175']);
    assert.ok(!origins.includes('http://localhost:5176'));
  }
});
test('v43 stays out of production defaults and explicit lists remain authoritative', () => {
  assert.deepEqual(apiOrigins('', 'production'), ['http://localhost:5173', 'http://localhost:5174']);
  assert.deepEqual(apiOrigins('https://shop.example, http://localhost:5175 ', 'development'),
    ['https://shop.example', 'http://localhost:5175']);
  assert.deepEqual(apiOrigins('https://shop.example', 'production'), ['https://shop.example']);
  assert.throws(() => apiOrigins('http://localhost:5175, *', 'development'), /Wildcard/);
});
