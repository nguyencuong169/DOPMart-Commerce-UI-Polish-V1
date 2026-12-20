import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickStorefrontDesign } from '../src/storefront-documents.ts';

test('Storefront uses V1 by default and remembers an explicit selection', () => {
  assert.deepEqual(pickStorefrontDesign(undefined, undefined), { chosen: null, version: 'v1' });
  assert.deepEqual(pickStorefrontDesign('v2', 'dop_storefront_ui=v1'), { chosen: 'v2', version: 'v2' });
  assert.deepEqual(pickStorefrontDesign('v3', 'dop_storefront_ui=v2'), { chosen: 'v3', version: 'v3' });
  assert.deepEqual(pickStorefrontDesign(undefined, 'dop_storefront_ui=v3'), { chosen: null, version: 'v3' });
  assert.deepEqual(pickStorefrontDesign('v1', 'dop_storefront_ui=v2'), { chosen: 'v1', version: 'v1' });
  assert.deepEqual(pickStorefrontDesign('invalid', 'account=example; dop_storefront_ui=v2'), { chosen: null, version: 'v2' });
  assert.deepEqual(pickStorefrontDesign(['v2'], 'dop_storefront_ui=invalid'), { chosen: null, version: 'v1' });
});
