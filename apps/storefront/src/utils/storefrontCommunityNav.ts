import { Megaphone, Newspaper, Store, UsersRound } from '@lucide/vue';
import type { RouteLocationNormalizedLoaded } from 'vue-router';
import { groupCartEntry, groupCartEntryHash, groupStageEntry } from './groupLifecycle';

export const hasSaasHeader = __STOREFRONT_DESIGN__ !== 'v2';
const stage = __STOREFRONT_DESIGN__ === 'v3';

export const communityNav = [
  {
    to: stage ? groupStageEntry : groupCartEntry,
    label: 'Đặt hàng nhóm',
    description: 'Rủ đồng nghiệp mua chung.',
    icon: UsersRound,
    active: (route: RouteLocationNormalizedLoaded) =>
      (route.name === 'cart' && route.hash === groupCartEntryHash) || ['group-orders', 'group-order'].includes(String(route.name)),
  },
  {
    to: stage ? '/community#v2-office-shops' : '/partner-stores',
    label: 'Gian hàng liên kết',
    description: 'Khám phá các gian hàng đối tác.',
    icon: Store,
    active: (route: RouteLocationNormalizedLoaded) => route.name === (stage ? 'stage-community' : 'partner-market'),
  },
  {
    to: '/rao-vat',
    label: 'Rao vặt',
    description: 'Mua bán, trao đổi và tặng đồ.',
    icon: Megaphone,
    active: (route: RouteLocationNormalizedLoaded) => route.name === (stage ? 'stage-classifieds' : 'classifieds'),
  },
  ...(stage ? [{
    to: '/news',
    label: 'DOP News',
    description: 'Đọc tin mới từ DOP Mart.',
    icon: Newspaper,
    active: (route: RouteLocationNormalizedLoaded) => route.name === 'stage-news',
  }] : []),
];
