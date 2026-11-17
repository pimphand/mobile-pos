import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';
import { getProduct } from '@/api/products';
import {
  clampLinesToStock,
  HOLD_LIMIT,
  type HeldOrder,
} from '@/lib/holds';
import { loadHolds, saveHolds } from '@/storage/holds';
import type { Customer } from '@/types';
import { useAuthStore } from './auth';
import { useCartStore } from './cart';

export interface RestoreResult {
  adjusted: number;
  unavailable: number;
}

interface HoldsState {
  holds: HeldOrder[];
  loaded: boolean;
  busy: boolean;
  load(): Promise<void>;
  holdCurrent(): Promise<HeldOrder>;
  restore(id: string): Promise<RestoreResult>;
  remove(id: string): Promise<void>;
}

function scope() {
  const user = useAuthStore.getState().user;
  if (!user?.id || !user.store_id) return null;
  return { storeId: user.store_id, userId: user.id };
}

export const useHoldsStore = create<HoldsState>((set, get) => ({
  holds: [],
  loaded: false,
  busy: false,

  load: async () => {
    const current = scope();
    if (!current) {
      set({ holds: [], loaded: true });
      return;
    }

    const holds = await loadHolds(current.storeId, current.userId);
    set({ holds, loaded: true });
  },

  holdCurrent: async () => {
    const current = scope();
    if (!current) throw new Error('NO_SESSION');

    const cart = useCartStore.getState();
    if (cart.items.length === 0) throw new Error('EMPTY_CART');
    if (get().holds.length >= HOLD_LIMIT) throw new Error('HOLD_LIMIT');

    const order: HeldOrder = {
      id: randomUUID(),
      storeId: current.storeId,
      userId: current.userId,
      items: cart.items.map((line) => ({ ...line })),
      discount: cart.discount,
      taxRate: cart.taxRate,
      customerId: cart.customer?.id,
      customerName: cart.customer?.name,
      createdAt: new Date().toISOString(),
    };

    const next = [order, ...get().holds];
    set({ holds: next });
    await saveHolds(current.storeId, current.userId, next);
    cart.clear();
    return order;
  },

  restore: async (id) => {
    const current = scope();
    if (!current) throw new Error('NO_SESSION');

    const order = get().holds.find((hold) => hold.id === id);
    if (!order) throw new Error('NOT_FOUND');

    set({ busy: true });

    try {
      let lines = order.items.map((line) => ({ ...line }));
      let adjusted = 0;
      let unavailable = 0;

      try {
        const productIds = Array.from(new Set(lines.map((line) => line.productId)));
        const products = (
          await Promise.all(productIds.map((productId) => getProduct(productId).catch(() => null)))
        ).filter((product): product is NonNullable<typeof product> => Boolean(product));

        if (products.length > 0) {
          ({ lines, adjusted, unavailable } = clampLinesToStock(lines, products));
        }
      } catch {
        // Offline: pulihkan snapshot; server tetap memvalidasi stok saat bayar.
      }

      const next = get().holds.filter((hold) => hold.id !== id);
      set({ holds: next });
      await saveHolds(current.storeId, current.userId, next);

      const customer: Customer | null =
        order.customerId && order.customerName
          ? { id: order.customerId, name: order.customerName }
          : null;

      useCartStore.getState().restoreSnapshot({
        items: lines,
        discount: order.discount,
        taxRate: order.taxRate,
        customer,
      });

      return { adjusted, unavailable };
    } finally {
      set({ busy: false });
    }
  },

  remove: async (id) => {
    const current = scope();
    if (!current) return;

    const next = get().holds.filter((hold) => hold.id !== id);
    set({ holds: next });
    await saveHolds(current.storeId, current.userId, next);
  },
}));
