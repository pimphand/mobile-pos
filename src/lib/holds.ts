import type { Product } from '@/types';
import type { CartLine } from './cart';

export const HOLD_LIMIT = 10;
export const HOLDS_VERSION = 1;

/** Snapshot keranjang yang ditahan; tidak pernah menyentuh server. */
export interface HeldOrder {
  id: string;
  storeId: string;
  userId: string;
  items: CartLine[];
  discount: number;
  taxRate: number;
  customerId?: string;
  customerName?: string;
  createdAt: string;
}

interface HeldOrderStore {
  version: number;
  holds: HeldOrder[];
}

/** Key sudah di-scope store+user, jadi akun lain di perangkat sama tidak melihat hold. */
export function holdsStorageKey(storeId: string, userId: string): string {
  return `pos.holds.v1.${storeId}.${userId}`;
}

function isValidOrder(value: unknown): value is HeldOrder {
  if (!value || typeof value !== 'object') return false;
  const order = value as Partial<HeldOrder>;
  return (
    typeof order.id === 'string' &&
    typeof order.storeId === 'string' &&
    typeof order.userId === 'string' &&
    Array.isArray(order.items) &&
    typeof order.discount === 'number' &&
    typeof order.taxRate === 'number' &&
    typeof order.createdAt === 'string'
  );
}

/** JSON korup / versi tak dikenal diperlakukan sebagai kosong (tidak pernah throw). */
export function parseHeldOrders(raw: string | null): HeldOrder[] {
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as HeldOrderStore;
    if (!parsed || parsed.version !== HOLDS_VERSION || !Array.isArray(parsed.holds)) {
      return [];
    }
    return parsed.holds
      .filter(isValidOrder)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export function serializeHeldOrders(holds: HeldOrder[]): string {
  return JSON.stringify({ version: HOLDS_VERSION, holds });
}

/**
 * Android melaporkan UPC-A sebagai EAN-13 berawalan 0; coba kode asli lalu
 * varian tanpa/ dengan nol di depan.
 */
export function normalizeBarcodeCandidates(raw: string): string[] {
  const code = raw.trim();
  if (!code) return [];

  const candidates = [code];
  if (/^\d{13}$/.test(code) && code.startsWith('0')) candidates.push(code.slice(1));
  if (/^\d{12}$/.test(code)) candidates.push(`0${code}`);

  return Array.from(new Set(candidates));
}

export interface StockClampResult {
  lines: CartLine[];
  adjusted: number;
  unavailable: number;
}

/**
 * Validasi snapshot terhadap stok terkini. Bila produk tidak ikut termuat
 * (offline), snapshot dibiarkan apa adanya dan server tetap memvalidasi saat pay.
 */
export function clampLinesToStock(lines: CartLine[], products: Product[]): StockClampResult {
  const byId = new Map(products.map((product) => [product.id, product]));
  let adjusted = 0;
  let unavailable = 0;

  const next = lines.map((line) => {
    const product = byId.get(line.productId);
    if (!product || !product.is_active) {
      unavailable += 1;
      return { ...line, unavailable: true };
    }

    if (!line.skuId) {
      const stock = Math.max(product.stock, 0);
      if (stock <= 0) {
        unavailable += 1;
        return { ...line, stock, unavailable: true };
      }
      const quantity = Math.min(line.quantity, stock);
      if (quantity !== line.quantity) adjusted += 1;
      return { ...line, stock, quantity, unavailable: false };
    }

    const sku = product.skus?.find((candidate) => candidate.id === line.skuId);
    if (!sku || !sku.is_active) {
      unavailable += 1;
      return { ...line, unavailable: true };
    }

    const stock = Math.max(sku.stock, 0);
    if (stock <= 0) {
      unavailable += 1;
      return { ...line, stock, unavailable: true };
    }

    const quantity = Math.min(line.quantity, stock);
    if (quantity !== line.quantity) adjusted += 1;
    return { ...line, stock, quantity, unavailable: false };
  });

  return { lines: next, adjusted, unavailable };
}
