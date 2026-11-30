import { useHomeStore } from './home';
import { useCatalogStore } from './catalog';
import { useDealsStore } from './deals';
import { useCommerceStore } from './commerce';
import { useAuthStore } from './auth';
import { useOrdersStore } from './orders';
import { useModalStore } from './modal';
import type { Pinia } from 'pinia';
export function initializeStores(pinia: Pinia) {
  useHomeStore(pinia);
  useCatalogStore(pinia);
  useDealsStore(pinia);
  useCommerceStore(pinia);
  useAuthStore(pinia);
  useOrdersStore(pinia);
  useModalStore(pinia);
}
