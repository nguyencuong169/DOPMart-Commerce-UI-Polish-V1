import { describe, expect, it } from 'vitest';
import { retailDescription, validPackRetail } from '../../combo-retail-comparison';
import { whiteMatteMask } from '../../packshot-white-matte';
import { comboRetailByProduct, comboRetailLines } from '../src/utils/comboComponents';
import type { Product } from '../src/types';
describe('individual combo retail prices',()=>{
 it('uses advertised default unit and maps by product identity, independent of repeated or reordered artwork',()=>{
   const p={id:'p',name:'Ponnie',unit:'cây',price:10000,units:[{isDefault:true,name:'gói 4',price:33300,multiplier:4},{isDefault:false,name:'cây',price:10000,multiplier:1}]} as Product;
   const q={id:'q',name:'Mì ly',unit:'ly',price:17100} as Product;
   const lines=[{product:p,quantity:2},{product:q,quantity:1}];
   const prices=comboRetailByProduct(lines);
   expect([q,p,p].map(x=>prices.get(x.id)?.unitPrice)).toEqual([17100,33300,33300]);
   expect(prices.get('p')?.unit).toBe('gói 4');
   expect(retailDescription(comboRetailLines(lines))).toBe('Ponnie: 33.300đ / gói 4; Mì ly: 17.100đ / ly');
 });
 it('does not invent a price for a missing or invalid row',()=>{
   expect(validPackRetail(undefined)).toBe(false);
   expect(validPackRetail({unit:'gói',unitPrice:-1})).toBe(false);
   expect(validPackRetail({unit:'gói',unitPrice:0})).toBe(true);
 });
});
describe('white matte display mask',()=>{
 it('removes only the border-connected white background and preserves a white logo inside the pack',()=>{
   const w=20,h=20,p=new Uint8ClampedArray(w*h*4).fill(255);
   for(let y=4;y<16;y++)for(let x=4;x<16;x++){const off=(y*w+x)*4;p[off+1]=20;p[off+2]=20}
   const logo=(10*w+10)*4;p[logo+1]=p[logo+2]=255;
   const m=whiteMatteMask(p,w,h)!;
   expect(m[3]).toBe(0);expect(m[logo+3]).toBe(255);expect(m[(4*w+4)*4+3]).toBe(255);
   p[3]=0;expect(whiteMatteMask(p,w,h)).toBeUndefined();
 });
 it('retains ambiguous pale packaging without guessing the silhouette',()=>{
   const p=new Uint8ClampedArray(20*20*4).fill(255);
   for(let y=4;y<16;y++)for(let x=4;x<16;x++){
      if(x>6&&x<13)continue;
      p[(y*20+x)*4+1]=20;p[(y*20+x)*4+2]=20;
   }
   expect(whiteMatteMask(p,20,20)).toBeUndefined();
 });
 it('does not cut out nonwhite border or an all-white image',()=>{
   const p=new Uint8ClampedArray(20*20*4).fill(255);
   expect(whiteMatteMask(p,20,20)).toBeUndefined();p[0]=0;
   expect(whiteMatteMask(p,20,20)).toBeUndefined();
 });
});
