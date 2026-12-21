import { describe, expect, it } from 'vitest';
import { PRODUCTS, CATEGORIES } from './fixtures/catalog';
import { stageMarketLink, readStageMarketShop, stageSellerClosedLabel, stageSellerSearchText } from '../src/utils/stageSellerDiscovery';
import { matchesCatalogSource } from '../src/utils/v1SellerDisplay';
import { rankProducts } from '../src/utils/smartSearch';
import type { Product } from '../src/types';

const product: Product = {
  ...PRODUCTS[0], id: 'seller-snack', name: 'Khoai giòn', brand: 'Hạt ngon',
  partnerStoreId: 'bep-thuy',
  partnerStore: {
    id:'bep-thuy', name:'Bếp Thuỷ', isOpenNow:false, availability:'outside_hours',
  } as NonNullable<Product['partnerStore']>,
};

describe('V3 buyer discovery', () => {
  it('matches an accent-folded seller, and seller + product together, only if opted in', () => {
    const shelf = [...PRODUCTS, product];
    expect(rankProducts(shelf, 'bep thuy khoai', CATEGORIES)).toHaveLength(0);
    expect(rankProducts(shelf, 'bếp thủy khoai', CATEGORIES, stageSellerSearchText).map(hit=>hit.product.id)).toEqual([product.id]);
    expect(rankProducts(shelf, 'gian hang lien ket', CATEGORIES, stageSellerSearchText).map(hit=>hit.product.id)).toEqual([product.id]);
    expect(matchesCatalogSource(product, 'partner')).toBe(true);
    expect(matchesCatalogSource(product, 'dop')).toBe(false);
  });

  it('links a concrete booth and cleanly falls back to the public market', () => {
    expect(stageMarketLink('bep-thuy')).toEqual({ name: 'stage-community', query: { shop: 'bep-thuy' }, hash: '#v2-office-shops' });
    expect(stageMarketLink('../shop/private')).toEqual({ name: 'stage-community', hash: '#v2-office-shops' });
    expect(readStageMarketShop(['bep-thuy'])).toBe('');
  });

  it('can distinguish closed business hours from an unowned DOP product', () => {
    expect(stageSellerClosedLabel(product)).toBe('Ngoài giờ mở bán');
    expect(stageSellerClosedLabel({ partnerStore: { ...product.partnerStore!, availability: 'paused' } })).toBe('Quầy tạm nghỉ');
    expect(stageSellerClosedLabel(PRODUCTS[0])).toBe('');
  });
});
