import type { Product } from '@/types';
import { http } from './client';

interface ProductListResponse {
  products?: Product[];
}

export async function listProducts(search?: string): Promise<Product[]> {
  const term = search?.trim();

  const { data } = term
    ? await http.get<ProductListResponse>('/v1/products/search', {
        params: { name: term, is_active: 'true', get_sku: true, page: 1, per_page: 50 },
      })
    : await http.get<ProductListResponse>('/v1/products', {
        params: { is_active: 'true', get_sku: true, page: 1, per_page: 100 },
      });

  return data.products ?? [];
}

const CACHE_TTL_MS = 60_000;
let searchCache = new Map<string, { at: number; products: Product[] }>();

/** Hasil katalog/pencarian disimpan singkat di memori; hanya respons sukses yang di-cache. */
export async function listProductsCached(search?: string): Promise<Product[]> {
  const key = search?.trim().toLowerCase() ?? '';
  const cache = searchCache;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.products;

  const products = await listProducts(search);
  cache.set(key, { at: Date.now(), products });
  return products;
}

/** Dipanggil setelah penjualan karena stok di server berubah. */
export function clearProductCache(): void {
  searchCache = new Map();
}

export async function getProduct(id: string): Promise<Product> {
  const { data } = await http.get<{ product: Product }>(`/v1/products/${id}`, {
    params: { get_sku: true },
  });
  return data.product;
}
