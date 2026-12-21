import type { Product } from '../types';
import { productSeller } from './v1SellerDisplay';

type SellerProduct = Pick<Product, 'partnerStore' | 'partnerStoreId'>;

export function stageSellerSearchText(product: SellerProduct) {
  const seller = productSeller(product);
  return seller.name + (seller.storeId ? ' Gian hàng liên kết' : '');
}

export function readStageMarketShop(value: unknown): string {
  return typeof value === 'string' && value.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
    ? value
    : '';
}

export function stageMarketLink(storeId?: string | null) {
  const shop = readStageMarketShop(storeId);
  return {
    name: 'stage-community',
    ...(shop ? { query: { shop } } : {}),
    hash: '#v2-office-shops',
  };
}

export function stageSellerClosedLabel(product: SellerProduct): string {
  const store = product.partnerStore;
  if (store?.isOpenNow !== false) return '';
  return store.availability === 'outside_hours' ? 'Ngoài giờ mở bán' : 'Quầy tạm nghỉ';
}
