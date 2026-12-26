import {describe,it,expect} from 'vitest';
import {productThumbnailUrl,productThumbnailSrcset} from '../../product-artwork-variants';
describe('responsive product hints',()=>{
 it('preserves exact API path and origin, unit mapping, query revision',()=>{
  const url='https://api.example.test/uploads/products/sku-04990/pack.webp?rev=abc';
  expect(productThumbnailUrl(url,320)).toBe(url+'&w=320');
  expect(productThumbnailSrcset(url)).toBe(url+'&w=320 320w, '+url+'&w=640 640w');
  expect(productThumbnailUrl('/uploads/products/sku-04990/can.webp',640)).toBe('/uploads/products/sku-04990/can.webp?w=640');
 });
 it('preserves stable cover originals and rejects non-product content',()=>{
  for(const url of ['/uploads/products/sku-04990/cover.webp?rev=x','/uploads/products/sku-04990/cover.PNG','/uploads/products/sku-04990/cover.jpg','/uploads/categories/a.webp','/uploads/products/../private.webp','/uploads/products/.thumbnails/a.webp','/uploads/products/sku-04990/pack.webp?w=320','https://example.test/a.jpg','data:image/png;base64,x','/uploads/products/sku%2fetc/pack.webp'])
    expect(productThumbnailSrcset(url),url).toBeUndefined();
 });
});
