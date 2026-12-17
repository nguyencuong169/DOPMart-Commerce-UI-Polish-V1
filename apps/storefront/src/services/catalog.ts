import type { Product } from '../types';
import { createHttpClient, HttpError } from './http';
import { resolveApiBaseUrl } from '../utils/apiBase';

export interface CatalogService {
  list(): Promise<Product[]>;
  detail(id: string): Promise<Product | null>;
}

export function createRemoteCatalog(baseUrl: string): CatalogService {
  const request = createHttpClient(baseUrl);
  return {
    list: () => request<Product[]>('/products'),
    // A product that does not exist (removed, or a mistyped link) is "not found", not a failed load.
    detail: id => request<Product | null>('/products/' + encodeURIComponent(id)).catch(error => {
      if (error instanceof HttpError && error.status === 404) return null;
      throw error;
    }),
  };
}

const baseUrl = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);
export const catalogService = createRemoteCatalog(baseUrl);
