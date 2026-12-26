import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const files = readdirSync(src, { recursive: true, encoding: 'utf8' })
  .map(p=>p.replaceAll('\\','/'))
  .filter(p=>p.endsWith('.vue')&&!/^design-v[23]\//.test(p));
const read=(p:string)=>readFileSync(join(src,p),'utf8');

describe('V1 shared dropdown contract',()=>{
  it('requires DopSelect for all V1 discrete value menus; the only native selects are gated to other designs',()=>{
    const legacy=files.flatMap(p=>Array.from(read(p).matchAll(/<select\b/g),()=>p));
    expect(legacy.sort()).toEqual([
      'components/ClassifiedFeed.vue','components/ClassifiedFeed.vue','components/seller/SellerProductTools.vue',
    ]);
    const board=read('components/ClassifiedFeed.vue');
    expect(board).toContain("const v1Select = __STOREFRONT_DESIGN__ === 'v1'");
    expect([...board.matchAll(/<DopSelect v-if="v1Select"[\s\S]*?\/>\s*<label v-else[^>]*>Lý do báo cáo\s*<select\b/g)].length).toBe(2);
    const seller=read('components/seller/SellerProductTools.vue');
    expect(seller).toContain("const v1 = __STOREFRONT_DESIGN__ === 'v1'");
    expect(seller).toMatch(/<DopSelect v-if="v1"[\s\S]*?(?:\/>|<\/DopSelect>)\s*<select v-else/);
  });
  it('keeps toolbar styling in V1 only',()=>{
    expect(read('assets/styles/theme/v1-common.css')).toContain('.dop-select.v1-select-toolbar > .dop-select-trigger');
    for(const version of ['v2','v3']){
      const sheets=readdirSync(join(src,'assets','styles-'+version),{recursive:true,encoding:'utf8'}).filter(p=>p.endsWith('.css'));
      expect(sheets.some(p=>read('assets/styles-'+version+'/'+p).includes('.v1-select-toolbar'))).toBe(false);
    }
  });
});
