import type { Product, ProductSKU } from '@/types';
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

export async function getProduct(id: string): Promise<Product> {
  const { data } = await http.get<{ product: Product }>(`/v1/products/${id}`, {
    params: { get_sku: true },
  });
  return data.product;
}

export async function getSkuByBarcode(barcode: string): Promise<ProductSKU> {
  const { data } = await http.get<{ product_sku: ProductSKU }>(
    `/v1/product-skus/barcode/${encodeURIComponent(barcode)}`,
  );
  return data.product_sku;
}
