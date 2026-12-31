import type { PartnerStorePublic, PartnerStoreTone, Product } from '../types';
import type { Classified } from '../services/classifieds';
import type { ClassifiedType } from './classifiedRules';
import { CLASSIFIED_TYPES } from './classifiedRules';
import { classifiedEngagement, classifiedHotScore } from './classifiedTrends';
import { discountPercent } from './discountPercent';
import { homeUnitDisplay, smallestHomeUnit } from './homeSaleUnit';
import { deepestDiscountFirst, newestFirst } from './homeShelfOrder';

export interface HomeCommunityOffer {
  storeId: string;
  storeName: string;
  productId: string;
  unitId: string;
  productName: string;
  unitName: string;
  price: number;
}
export interface HomeMarketPreview extends HomeCommunityOffer {
  product: Product;
}
export type HomeMarketFilter = 'new' | 'deals' | 'budget';
export type HomeBoardFilter = 'new' | 'hot' | ClassifiedType;
export type HomeBoardPreview = Pick<Classified, 'id' | 'title' | 'type' | 'author' | 'created' | 'until' | 'ended' | 'expired' | 'likeCount' | 'commentCount'>;

/** Public storefront previews only. Never infer stock, price or shop status. */
function collectMarketPreviews(stores: readonly PartnerStorePublic[]): HomeMarketPreview[] {
  const previews: HomeMarketPreview[] = [];
  const seen = new Set<string>();
  for (const store of stores) {
    if (store.status !== 'ACTIVE' || !store.isOpenNow || store.availability !== 'open' ||
        !store.id || !store.name?.trim()) continue;
    for (const product of store.previewProducts ?? []) {
      // The public endpoint selects active, non-combo products. Treat an
      // inconsistent seller identity or explicitly inactive listing as invalid.
      if (product.category === 'combo' || (product as Product & {active?: boolean}).active === false ||
          !product.id || !product.name?.trim() || seen.has(product.id) ||
          (product.partnerStoreId && product.partnerStoreId !== store.id)) continue;
      const unit = smallestHomeUnit(product);
      const available = product.inventory?.availableQuantity;
      if (!unit || !unit.name?.trim() || (unit.productId && unit.productId !== product.id) ||
          typeof available !== 'number' || !Number.isFinite(available) ||
          available < unit.multiplier) continue;
      seen.add(product.id);
      previews.push({
        storeId: store.id, storeName: store.name,
        productId: product.id, productName: product.name,
        unitId: unit.id, unitName: unit.name, price: unit.price,
        product: {...homeUnitDisplay(product, unit), partnerStoreId: store.id, partnerStore: store},
      });
    }
  }
  return previews;
}

/** Compatibility with callers of the original diverse, two-item preview. */
export function selectHomeCommunityOffers(stores: readonly PartnerStorePublic[]): HomeCommunityOffer[] {
  const seen = new Set<string>();
  const firstByStore: HomeMarketPreview[] = [];
  const extras: HomeMarketPreview[] = [];
  for (const preview of collectMarketPreviews(stores)) {
    (seen.has(preview.storeId) ? extras : firstByStore).push(preview);
    seen.add(preview.storeId);
  }
  return [...firstByStore, ...extras].slice(0, 2).map(({product: _, ...offer}) => offer);
}

/** Sort only the real sellable items from the public preview endpoint. It does not
 * supply cross-store sales ranking, so the UI never calls these best sellers. */
function sortedMarketPreviews(stores: readonly PartnerStorePublic[], filter: HomeMarketFilter): HomeMarketPreview[] {
  let rows = collectMarketPreviews(stores);
  if (filter === 'deals') {
    rows = rows.filter(r => discountPercent(r.price, r.product.oldPrice) > 0)
      .sort((a, b) => deepestDiscountFirst(a.product, b.product));
  } else if (filter === 'budget') {
    rows = rows.filter(r => r.price <= 20000).sort((a, b) => newestFirst(a.product, b.product));
  } else {
    rows.sort((a, b) => newestFirst(a.product, b.product));
  }
  return rows;
}

export function selectHomeMarketPreviews(stores: readonly PartnerStorePublic[], filter: HomeMarketFilter): HomeMarketPreview[] {
  return sortedMarketPreviews(stores, filter).slice(0, 3);
}

export interface HomeMarketRow {
  store: PartnerStorePublic | null;
  offers: HomeMarketPreview[];
}

/** Two visually balanced, non-overlapping storefront shelves. Use actual
 * store identities when both shelves can be filled; otherwise use generic
 * linked-market introductions and retain each product's seller identity. */
export function selectHomeMarketRows(stores: readonly PartnerStorePublic[], filter: HomeMarketFilter, v1Rail = false): HomeMarketRow[] {
  const offers = sortedMarketPreviews(stores, filter);
  const first = offers[0];
  if (!first) return [{ store: null, offers: [] }];
  const firstStore = stores.find(store => store.id === first.storeId)!;
  if (offers.length === 1) return [{ store: firstStore, offers }];
  const rankedStoreIds = [...new Set(offers.map(offer => offer.storeId))];
  const byStore = rankedStoreIds.map(id => ({
    store: stores.find(store => store.id === id)!,
    offers: offers.filter(offer => offer.storeId === id),
  }));
  if (v1Rail && byStore.length === 1) return [{store:firstStore, offers:offers.slice(0,6)}];
  // A 1-card stall opposite a 3-card stall wastes the shared canvas. Prefer
  // two genuine stores only if both can support an equally populated shelf.
  const balancedStores = byStore.filter(row => row.offers.length >= 2);
  if (balancedStores.length >= 2) {
    const [a,b] = balancedStores;
    const size = Math.min(3,a!.offers.length,b!.offers.length);
    // V1 preserves a full independent preview when the other seller has fewer.
    return [a!,b!].map(row => ({store:row.store,offers:row.offers.slice(0,v1Rail ? 6 : size)}));
  }
  if (offers.length >= 4) {
    const size = Math.min(v1Rail ? 5 : 3,Math.floor(offers.length/2));
    // No individual store can honestly claim a mixed shelf: both intros link
    // to the linked market, and every product retains its own seller chip.
    return [
      {store:null,offers:offers.slice(0,size)},
      {store:null,offers:offers.slice(size,size*2)},
    ];
  }
  const second=byStore[1];
  if (second) return [byStore[0]!,second];
  const cut = Math.ceil(offers.length / 2);
  return [
    { store: firstStore, offers: offers.slice(0,cut) },
    { store: null, offers: offers.slice(cut) },
  ];
}

/** Keep configured store identity whenever possible; distinct presentation tones
 * for generic/missing or repeated tones are confined to these homepage panels. */
export function homeMarketRowTones(rows: readonly HomeMarketRow[]): PartnerStoreTone[] {
  const palette: PartnerStoreTone[] = ['community', 'green', 'navy', 'orange', 'purple'];
  const valid = (tone: unknown): tone is PartnerStoreTone => palette.includes(tone as PartnerStoreTone);
  const reserved = new Set(rows.map(row => row.store?.themeTone).filter(valid));
  const used = new Set<PartnerStoreTone>();
  return rows.map(row => {
    const preferred = row.store?.themeTone;
    const tone = valid(preferred) && !used.has(preferred) ? preferred :
      palette.find(t => !used.has(t) && !reserved.has(t)) ?? palette.find(t => !used.has(t)) ?? 'community';
    used.add(tone);
    return tone;
  });
}

/** Re-read the actual public seller snapshot at the time of a cart increase.
 * The exact advertised sale unit, including its identity, must still agree. */
export function freshHomeMarketOffer(stores: readonly PartnerStorePublic[], shown: HomeMarketPreview, strict = true): HomeMarketPreview | undefined {
  const offer = collectMarketPreviews(stores).find(row => row.storeId === shown.storeId && row.productId === shown.productId);
  return offer && matchesHomeMarketOffer(shown, offer.product, strict) ? offer : undefined;
}
export function matchesHomeMarketOffer(shown: HomeMarketPreview, current: Product, strict = true): boolean {
  const a = shown.product.units?.find(unit => unit.id === shown.unitId);
  const b = smallestHomeUnit(current);
  const available = current.inventory?.availableQuantity;
  return !!a && !!b && current.id === shown.productId &&
    (current.partnerStoreId || current.partnerStore?.id) === shown.storeId &&
    current.partnerStore?.isOpenNow !== false &&
    (current as Product & {active?:boolean}).active !== false &&
    b.id === shown.unitId && a.name === b.name && a.multiplier === b.multiplier && a.price === b.price &&
    typeof available === 'number' && Number.isFinite(available) && available >= b.multiplier &&
    (!strict || !homeMarketObservationConflict(shown,current));
}

// Compare only fields the authoritative source actually carries. Group rows
// carry selected-unit terms (not catalogue units), while cart/cat rows carry
// complete unit definitions. A removed explicit pack does not mean every
// other unit has zero stock. Return the observed values, not just a boolean,
// so a second newer change under the same displayed offer schedules a read.
type MarketObservation = Partial<Product> & {active?:boolean};
export function homeMarketObservationConflict(
  shown: HomeMarketPreview, current: MarketObservation,
  selected?: {unitId:string; unitName?:string; unitMultiplier?:number|null; unitPrice?:number; stock?:number},
): string {
  const a = shown.product.units?.find(unit=>unit.id===shown.unitId);
  if(!a)return 'missing-shown-unit';
  const changes: [string,unknown][]=[];
  const compare=(field:string,observed:unknown,expected:unknown)=>{
    if(observed!==undefined && observed!==expected)changes.push([field,observed]);
  };
  const exact=selected?.unitId===shown.unitId;
  const invalidSelected=!!selected?.unitId &&
    (selected.unitMultiplier===null || (current.units!==undefined && !current.units.some(u=>u.id===selected.unitId)));
  const b = current.units===undefined ? undefined : smallestHomeUnit({category:current.category??shown.product.category,units:current.units});
  // Group active includes whether *its selected unit* resolves, not just SKU activity.
  if(!invalidSelected || exact)compare('active',current.active,true);
  compare('name',current.name,shown.productName);
  compare('seller',current.partnerStoreId??current.partnerStore?.id??
    (current.partnerStoreId===null || current.partnerStore===null ? null : undefined),shown.storeId);
  compare('sellerOpen',current.partnerStore?.isOpenNow,true);
  compare('sellerStatus',current.partnerStore?.status,'ACTIVE');
  compare('sellerAvailability',current.partnerStore?.availability,'open');
  if(current.units!==undefined){
    compare('smallest',b?.id??null,shown.unitId);
    if(b?.id===a.id){
      compare('unitName',b.name,a.name);compare('multiplier',b.multiplier,a.multiplier);
      compare('price',b.price,a.price);compare('oldPrice',b.oldPrice??null,a.oldPrice??null);
      compare('unitImage',b.imagePath??null,a.imagePath??null);
    }
  }
  const expectedStock=shown.product.inventory?.availableQuantity;
  if(!invalidSelected)compare('availableBase',current.inventory?.availableQuantity,expectedStock);
  if(exact && selected){
    compare('lineName',selected.unitName,a.name);compare('lineMultiplier',selected.unitMultiplier,a.multiplier);
    compare('linePrice',selected.unitPrice,a.price);
    if(typeof expectedStock==='number')compare('lineStock',selected.stock,Math.floor(expectedStock/a.multiplier));
  }
  return changes.length?JSON.stringify(changes):'';
}

// Validate the public preview contract before replacing an authenticated snapshot.
// Expired/ended rows are well-formed; visibility is a separate time-dependent rule.
export function validHomeBoardPreview(post: unknown): post is HomeBoardPreview {
  if (!post || typeof post!=='object') return false;
  const p=post as Record<string,unknown>;
  return typeof p.id==='string' && /^[a-zA-Z0-9_-]{1,100}$/.test(p.id) &&
    typeof p.title==='string' && !!p.title.trim() && typeof p.author==='string' &&
    CLASSIFIED_TYPES.some(type=>type===p.type) &&
    typeof p.created==='number' && Number.isFinite(p.created) &&
    typeof p.until==='number' && Number.isFinite(p.until) &&
    typeof p.ended==='boolean' && typeof p.expired==='boolean' &&
    typeof p.likeCount==='number' && Number.isSafeInteger(p.likeCount) && p.likeCount>=0 &&
    typeof p.commentCount==='number' && Number.isSafeInteger(p.commentCount) && p.commentCount>=0;
}
export function validHomeBoardSnapshot(entries: unknown): entries is HomeBoardPreview[] {
  return Array.isArray(entries) && entries.every(validHomeBoardPreview) &&
    new Set(entries.map(post=>post.id)).size===entries.length;
}
export function nextHomeBoardExpiry(entries: readonly HomeBoardPreview[], now: number): number | undefined {
  let earliest=Infinity;
  for(const post of entries) {
    if(validHomeBoardPreview(post) && !post.ended && !post.expired && post.until>now)
      earliest=Math.min(earliest,post.until);
  }
  return Number.isFinite(earliest) ? earliest : undefined;
}

/** Only visible, currently active entries from the authenticated board, never
 * the separate 'mine' feed (which also contains ended and expired posts). */
export function selectHomeBoardPreviews(entries: readonly HomeBoardPreview[], filter: HomeBoardFilter, now = Date.now()): HomeBoardPreview[] {
  const seen = new Set<string>();
  let rows = entries.filter(post => {
    if (!validHomeBoardPreview(post) || seen.has(post.id) || post.created>now || post.until<=now ||
        post.ended || post.expired) return false;
    seen.add(post.id);
    return true;
  });
  if (filter === 'hot') rows = rows.filter(p => classifiedEngagement(p) > 0)
    .sort((a, b) => classifiedHotScore(b, now) - classifiedHotScore(a, now) || b.created - a.created || a.id.localeCompare(b.id));
  else rows = rows.filter(p => filter === 'new' || p.type === filter)
    .sort((a, b) => b.created - a.created || a.id.localeCompare(b.id));
  return rows.slice(0, 3);
}
