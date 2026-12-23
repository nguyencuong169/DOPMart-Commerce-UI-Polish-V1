import { describe, expect, it } from 'vitest';
import { packCardMotif, packCardWord, packCardPaint, packComboStagePaint, arrangeComboCardPacks } from '../src/design-v3/packCardDesign';
import { packFamily, stageTone } from '../src/design-v3/packTone';

const product = (id:string, file:string, name='Sản phẩm', category='drinks') => ({
  id, name, category, imagePath:'uploads/products/'+id+'/'+file,
});
describe('V3 common pack stage', () => {
  it('uses a verified design only with the audited artwork, not a new upload; reuse only an identical audited asset', () => {
    const milk = product('sku-00058','box.webp','TH true MILK không đường');
    expect(packCardMotif(milk)).toBe('sky');
    expect(packCardWord(milk)).toBe('KHÔNG ĐƯỜNG');
    expect(packCardMotif({...milk,imagePath:'uploads/products/sku-00058/71c5ba1e-756c-47c1-ab43-48b8bdaaf975.webp'})).toBeUndefined();
    expect(packCardMotif({...milk,id:'new-product'})).toBe('sky'); // Identical audited image, independently sourced.
    expect(packCardMotif({...milk,imagePath:null})).toBeUndefined();
    expect(packCardMotif(product('sku-07617','studio-carton.webp','Red Bull Extra'))).toBeUndefined();
    expect(packCardMotif(product('sku-07617','can.webp','Red Bull Extra'))).toBe('extra');
  });
  it('covers previously unthemed demo and pilot packshots, across seller identity', () => {
    expect(packCardMotif({...product('sku-22348','packshot.webp'),id:'demo-seller-poca-68'})).toBe('poca-coconut');
    expect(packCardMotif(product('sku-23291','packshot.webp'))).toBe('poca-squid');
    expect(packCardMotif(product('sku-54590','packshot.webp'))).toBe('pillows-cookies');
    expect(packCardMotif(product('sku-51138','packshot.webp'))).toBe('haohao');
    expect(packCardMotif(product('sku-00358','studio-product.webp'))).toBe('lime');
    expect(packCardMotif(product('sku-22348','new-upload.webp'))).toBeUndefined();
    expect(packCardPaint(product('sku-22348','packshot.webp'))['--v3-tone-base'])
      .not.toBe(stageTone(product('sku-22348','packshot.webp'))['--v3-tone-base']);
    expect(packCardPaint(product('sku-52719','packshot.webp'))['--v3-tone-base']).toBe('var(--commerce-ink)');
  });
  it('continues exactly the real visible combo colors, including repeated packs and unknown images', () => {
    const milk = product('sku-00058','box.webp');
    const redbull = product('sku-04990','can.webp');
    const unknown = product('new','unknown.webp');
    const paint = packComboStagePaint([milk, milk, redbull, unknown]);
    const sky = packCardPaint(milk)['--v3-tone-base'];
    const gold = packCardPaint(redbull)['--v3-tone-base'];
    expect(paint['--v3-combo-ground']).toBe(`linear-gradient(90deg,${sky} 0% 25%,${sky} 25% 50%,${gold} 50% 75%,var(--v2-stage-cream) 75% 100%)`);
    expect(paint['--v3-tone-base']).toBe('var(--v2-stage-cream)');
    expect(paint['--v3-combo-tail']).toBe(`linear-gradient(90deg,${gold} 0% 50%,var(--v2-stage-cream) 50% 100%)`);
    expect(packComboStagePaint([])).toEqual({});
  });
  it('does not guess flavor or decorations for unfamiliar artwork', () => {
    const newPack = product('new','packshot.webp','Nước giải khát mới');
    expect(packCardMotif(newPack)).toBeUndefined();
    expect(packCardWord(newPack)).toBeUndefined();
    expect(packCardWord({...newPack,name:'Trà ít đường'})).toBe('ÍT ĐƯỜNG');
    expect(packCardWord({...newPack,imagePath:null})).toBeUndefined();
    expect(packCardWord({...newPack,category:'combo'})).toBeUndefined();
  });
  it('keeps the actual known pack color, never reusing audited hue for an uploaded replacement', () => {
    const redBull = product('sku-04990','can.webp');
    expect(packFamily(redBull)).toBe('yellow');
    expect(stageTone(redBull)['--v3-tone-base']).toBeDefined();
    // In node the image sampler cannot run. In the browser it reads the fresh
    // path; neither instance may inherit the old SKU's yellow.
    expect(packFamily(product('sku-04990','new-artwork.webp'))).toBe('neutral');
    expect(stageTone(product('sku-04990','new-artwork.webp'))['--v3-tone-base']).toBeUndefined();
  });
});

describe('V3 combo card color adjacency', () => {
  const yellow = product('sku-04990','can.webp');
  const red = product('sku-12255','packshot.webp');
  const blue = product('sku-00058','box.webp');
  it('alternates two color families diagonally for four packs', () => {
    expect(arrangeComboCardPacks([yellow,yellow,red,red])).toEqual([yellow,red,red,yellow]);
    expect(arrangeComboCardPacks([red,yellow,yellow,red])).toEqual([red,yellow,yellow,red]);
  });
  it('puts the distinct color between same-family packs for three', () => {
    expect(arrangeComboCardPacks([red,red,yellow])).toEqual([red,yellow,red]);
    expect(arrangeComboCardPacks([yellow,red,red])).toEqual([red,yellow,red]);
    expect(arrangeComboCardPacks([yellow,red,blue])).toEqual([yellow,red,blue]);
  });
  it('keeps all packs and deterministic stable order when repeats cannot be separated', () => {
    const source = [red,red,red,yellow,blue];
    const output = arrangeComboCardPacks(source);
    expect(output.slice(0,4).filter(p=>p===red)).toHaveLength(3);
    expect(output[4]).toBe(blue);
    expect(arrangeComboCardPacks(source)).toEqual(output);
    expect(arrangeComboCardPacks([red,red,red,red])).toEqual([red,red,red,red]);
    expect(arrangeComboCardPacks([red,yellow])).toEqual([red,yellow]);
    expect(source).toEqual([red,red,red,yellow,blue]);
  });
});
