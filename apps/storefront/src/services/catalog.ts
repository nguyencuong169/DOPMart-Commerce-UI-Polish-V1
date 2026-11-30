import { PRODUCTS } from '../data/mockData';
import type { Product } from '../types';
import { createHttpClient } from './http';
export interface CatalogService { list(): Promise<Product[]>; detail(id: string): Promise<Product | null> }
export const mockCatalog: CatalogService = {
  async list() { return structuredClone(PRODUCTS); },
  async detail(id) { const product = PRODUCTS.find(p => p.id === id); return product ? structuredClone(product) : null; }
};
export function createRemoteCatalog(baseUrl: string): CatalogService {
  const request = createHttpClient(baseUrl);
  return { list: () => request<Product[]>('/products'), detail: id => request<Product | null>('/products/' + encodeURIComponent(id)) };
}
export const catalogService = import.meta.env.VITE_API_MODE === 'remote' ? createRemoteCatalog(import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api') : mockCatalog;
