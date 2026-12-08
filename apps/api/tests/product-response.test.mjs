import test from 'node:test';
import assert from 'node:assert/strict';
import { withoutLegacyImageData } from '../src/product-response.ts';

test('runtime product responses never expose the legacy Base64 image payload', () => {
  const source = { id: 'SKU-1', imagePath: 'uploads/products/sku-1.webp', imageData: 'data:image/webp;base64,AAAA', name: 'Test' };
  const result = withoutLegacyImageData(source);
  assert.deepEqual(result, { id: 'SKU-1', imagePath: 'uploads/products/sku-1.webp', name: 'Test' });
  assert.equal('imageData' in result, false);
  assert.equal(source.imageData, 'data:image/webp;base64,AAAA');
});
