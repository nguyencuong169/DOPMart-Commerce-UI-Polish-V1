import type { Product } from '../types';
import { createHttpClient } from './http';
import { resolveApiBaseUrl } from '../utils/apiBase';

export interface CatalogService {
  list(): Promise<Product[]>;
  detail(id: string): Promise<Product | null>;
}

export function createRemoteCatalog(baseUrl: string): CatalogService {
  const request = createHttpClient(baseUrl);
  return {
    list: () => request<Product[]>('/products'),
    detail: id => request<Product | null>('/products/' + encodeURIComponent(id)),
  };
}

const baseUrl = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);
export const catalogService = createRemoteCatalog(baseUrl);
