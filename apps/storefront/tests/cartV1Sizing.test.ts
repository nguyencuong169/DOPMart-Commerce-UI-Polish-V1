import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('keeps the Cart-specific typography and width limits on semantic tokens', () => {
 const hardcoded: string[] = [];
 for (const file of ['cart-workspace.css','commerce.css']) {
   const css=readFileSync(new URL('../src/assets/styles/pages/'+file,import.meta.url),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
   for (const [,selector,declarations] of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
     if (!selector?.includes('#cart-view') || selector.includes(':where(.gs-v1-cart-room)')) continue;
     for (const [,property,value] of declarations!.matchAll(/(?:^|;)\s*(font(?:-size)?|max-(?:width|inline-size))\s*:\s*([^;]+)/g)) {
       if (/(?:\d|\.)\d*(?:px|rem|ch)\b/.test(value!)) hardcoded.push(selector.trim()+' — '+property+': '+value!.trim());
     }
   }
 }
 expect(hardcoded).toEqual([]);
});
