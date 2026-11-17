import type { CartLine } from '@/lib/cart';
import { normalizeBarcodeCandidates } from '@/lib/holds';
import {
  loadCacheValue,
  saveCacheValue,
} from '@/storage/db';
import type {
  CashierShift,
  Product,
  StoreInfo,
  StoreSettings,
} from '@/types';

const PRODUCT_LIMIT = 300;

interface SettingsSnapshot {
  settings: StoreSettings | null;
  storeInfo: StoreInfo | null;
}

export async function saveCatalog(storeId: string, products: Product[]): Promise<void> {
  await saveCacheValue(storeId, 'products', products.slice(0, PRODUCT_LIMIT));
}

export async function loadCatalog(storeId: string): Promise<Product[]> {
  return (await loadCacheValue<Product[]>(storeId, 'products')) ?? [];
}

export async function saveSettingsSnapshot(
  storeId: string,
  settings: StoreSettings | null,
  storeInfo: StoreInfo | null,
): Promise<void> {
  await saveCacheValue(storeId, 'settings', { settings, storeInfo });
}

export async function loadSettingsSnapshot(
  storeId: string,
): Promise<SettingsSnapshot | null> {
  return loadCacheValue<SettingsSnapshot>(storeId, 'settings');
}

/** Shift milik user, bukan toko: perangkat yang dipakai bergantian kasir. */
export function shiftCacheKey(userId: string): string {
  return `shift:${userId}`;
}

export async function saveShiftSnapshot(
  storeId: string,
  userId: string,
  shift: CashierShift | null,
): Promise<void> {
  await saveCacheValue(storeId, shiftCacheKey(userId), shift);
}

export async function loadShiftSnapshot(
  storeId: string,
  userId: string,
): Promise<CashierShift | null> {
  return loadCacheValue<CashierShift | null>(storeId, shiftCacheKey(userId));
}

/** Stok cache dikurangi setelah enqueue; server tetap otoritatif saat sync. */
export async function reduceCachedStock(
  storeId: string,
  lines: ReadonlyArray<Pick<CartLine, 'productId' | 'skuId' | 'quantity'>>,
): Promise<void> {
  const products = await loadCatalog(storeId);
  if (products.length === 0) return;

  const next = products.map((product) => {
    const affected = lines.filter((line) => line.productId === product.id);
    if (affected.length === 0) return product;

    const quantity = affected.reduce((sum, line) => sum + line.quantity, 0);
    const stock = Math.max(product.stock - quantity, 0);

    if (!product.skus || product.skus.length === 0) {
      return { ...product, stock };
    }

    // Kurangi stok SKU dan agregat produk; kartu menghitung ulang dari SKU,
    // tetapi produk.stock tetap harus konsisten untuk fallback produk-level.
    const skus = product.skus.map((sku) => {
      const skuQuantity = affected
        .filter((line) => line.skuId === sku.id)
        .reduce((sum, line) => sum + line.quantity, 0);
      return skuQuantity > 0
        ? { ...sku, stock: Math.max(sku.stock - skuQuantity, 0) }
        : sku;
    });

    return { ...product, stock, skus };
  });

  await saveCatalog(storeId, next);
}

export interface CachedSkuHit {
  product: Product;
  sku: NonNullable<Product['skus']>[number];
}

/** Fallback scan saat API barcode tidak bisa dijangkau. */
export async function findCachedSkuByBarcode(
  storeId: string,
  barcode: string,
): Promise<CachedSkuHit | null> {
  const candidates = normalizeBarcodeCandidates(barcode);
  const products = await loadCatalog(storeId);

  for (const product of products) {
    for (const sku of product.skus ?? []) {
      if (sku.barcode && candidates.includes(sku.barcode)) return { product, sku };
      if (candidates.includes(sku.sku)) return { product, sku };
    }
  }

  return null;
}
