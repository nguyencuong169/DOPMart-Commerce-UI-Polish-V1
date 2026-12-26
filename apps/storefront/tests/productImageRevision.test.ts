import { describe, expect, it, vi } from 'vitest';
import { recordProductImageReplacement, revisedProductImageUrl } from '../../product-image-revision';
import { packCardMotif, packCardPaint, packComboStagePaint } from '../src/design-v3/packCardDesign';
import { packFamily } from '../src/design-v3/packTone';
import { productPhotoSize } from '../../product-photo-size';

describe('fixed SKU cover refresh', () => {
  it('updates only the displayed cover URL, not another SKU or the persisted path', () => {
    const path='uploads/products/sku-75708/cover.webp';
    const url='/'+path;
    const other='uploads/products/sku-04990/can.webp';
    expect(revisedProductImageUrl(url,path)).toBe(url);
    recordProductImageReplacement(path);
    const first=revisedProductImageUrl(url,path);
    expect(first).toMatch(/^\/uploads\/products\/sku-75708\/cover\.webp\?rev=/);
    recordProductImageReplacement(path);
    expect(revisedProductImageUrl(url,path)).not.toBe(first);
    expect(revisedProductImageUrl('/'+other,other)).toBe('/'+other);
    recordProductImageReplacement(other);
    expect(revisedProductImageUrl('/'+other,other)).toBe('/'+other);
  });
  it('re-samples the new bytes at an unchanged Ponnie cover path for V3 cards and combos', () => {
    const product={id:'sku-75708',name:'Ponnie',category:'snacks',imagePath:'uploads/products/sku-75708/cover.webp'};
    const requested:string[]=[];
    let pixels=new Uint8ClampedArray([220,65,25,255]);
    class SampleImage {
      onload?:()=>void;
      set src(url:string) { requested.push(url); this.onload?.(); }
    }
    vi.stubGlobal('Image',SampleImage);
    vi.stubGlobal('document',{createElement:()=>({getContext:()=>({
      drawImage:()=>{},getImageData:()=>({data:pixels}),
    })})});
    try {
      expect(packCardMotif({...product,imagePath:'uploads/products/sku-75708/packshot.webp'})).toBe('ponnie');
      expect(packCardMotif(product)).toBeUndefined();
      expect(productPhotoSize(product.imagePath)).toBeUndefined();
      recordProductImageReplacement(product.imagePath);
      packFamily(product); // first read samples a fresh URL
      const first=packCardPaint(product)['--v3-tone-base'];
      expect(first).toBeDefined();
      const original=packComboStagePaint([product,product])['--v3-combo-ground'];
      const oldUrl=requested.at(-1);
      pixels=new Uint8ClampedArray([20,80,220,255]);
      recordProductImageReplacement(product.imagePath);
      packFamily(product);
      expect(requested.at(-1)).not.toBe(oldUrl);
      expect(packCardPaint(product)['--v3-tone-base']).not.toBe(first);
      expect(packComboStagePaint([product,product])['--v3-combo-ground']).not.toBe(original);
      expect(product.imagePath).toBe('uploads/products/sku-75708/cover.webp');
      expect(packCardMotif(product)).toBeUndefined();
    } finally {vi.unstubAllGlobals();}
  });
});
