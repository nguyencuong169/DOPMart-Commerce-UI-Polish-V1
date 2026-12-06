import { computed, shallowRef } from 'vue';
import { browseReturnPath, type BrowseOrigin } from '../utils/shoppingJourney';
export const browseOrigin=shallowRef<BrowseOrigin|null>(null);
export const shoppingReturn=computed(()=>browseReturnPath(browseOrigin.value));
export const catalogReturn=computed(()=>browseOrigin.value?.kind==='catalog'?browseOrigin.value.path:'/products');
