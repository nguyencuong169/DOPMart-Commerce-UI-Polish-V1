import {describe,expect,it} from 'vitest';
import {canWarmHero,heroArtworkSizes,preloadLandingHero,responsiveHeroSrcset} from '../src/utils/heroArtwork';

describe('V2.32 hero resource priority',()=>{
  it('shares responsive selection between preload and rendered hero',()=>{
    expect(responsiveHeroSrcset('full.webp','small.webp')).toBe('small.webp 768w, full.webp 1448w');
    expect(responsiveHeroSrcset('full.webp')).toBeUndefined();
    expect(heroArtworkSizes).toContain('max-width: 767px');
  });
  it('avoids speculative artwork on constrained connections',()=>{
    expect(canWarmHero({saveData:true,effectiveType:'4g'})).toBe(false);
    for(const effectiveType of ['slow-2g','2g','3g'])expect(canWarmHero({effectiveType})).toBe(false);
    expect(canWarmHero({effectiveType:'4g'})).toBe(true);
    expect(canWarmHero()).toBe(true);
  });
  it('preloads only once and only for the landing route',()=>{
    const attrs:Record<string,string>={};
    const link={rel:'',as:'',setAttribute:(k:string,v:string)=>{attrs[k]=v;}};
    let appended=0;
    const doc={querySelector:()=>appended?link:null,createElement:()=>link,head:{append:()=>{appended++;}}} as unknown as Document;
    preloadLandingHero('/products',doc);
    expect(appended).toBe(0);
    preloadLandingHero('/',doc);
    preloadLandingHero('/',doc);
    expect(appended).toBe(1);
    expect(link.rel).toBe('preload');
    expect(link.as).toBe('image');
    expect(attrs.imagesrcset).toMatch(/768w.*1448w/);
    expect(attrs.imagesizes).toBe(heroArtworkSizes);
    expect(attrs.fetchpriority).toBe('high');
  });
});
