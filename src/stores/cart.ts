import { create } from 'zustand';
import { mergeCartLines, type CartLine } from '@/lib/cart';
import type { Customer } from '@/types';

interface CartSnapshot {
  items: CartLine[];
  discount: number;
  taxRate: number;
  customer: Customer | null;
}

interface CartState {
  items: CartLine[];
  taxRate: number;
  defaultTaxRate: number;
  discount: number;
  customer: Customer | null;
  addItem(item: Omit<CartLine, 'quantity'>): void;
  increment(key: string): void;
  decrement(key: string): void;
  remove(key: string): void;
  clear(): void;
  setTaxRate(rate: number): void;
  setDefaultTaxRate(rate: number): void;
  setDiscount(amount: number): void;
  setCustomer(customer: Customer | null): void;
  restoreSnapshot(snapshot: CartSnapshot): void;
}

export const useCartStore = create<CartState>((set) => ({
  items: [],
  taxRate: 11,
  defaultTaxRate: 11,
  discount: 0,
  customer: null,

  addItem: (item) =>
    set((state) => {
      if (item.stock <= 0) return state;

      const existing = state.items.find((line) => line.key === item.key);
      if (existing) {
        if (existing.unavailable || existing.quantity >= item.stock) return state;
        return {
          items: state.items.map((line) =>
            line.key === item.key
              ? { ...line, stock: item.stock, quantity: line.quantity + 1 }
              : line,
          ),
        };
      }

      return { items: [...state.items, { ...item, quantity: 1 }] };
    }),

  increment: (key) =>
    set((state) => ({
      items: state.items.map((line) =>
        line.key === key && !line.unavailable
          ? { ...line, quantity: Math.min(line.quantity + 1, line.stock) }
          : line,
      ),
    })),

  decrement: (key) =>
    set((state) => ({
      items: state.items
        .map((line) =>
          line.key === key ? { ...line, quantity: line.quantity - 1 } : line,
        )
        .filter((line) => line.quantity > 0),
    })),

  remove: (key) =>
    set((state) => ({ items: state.items.filter((line) => line.key !== key) })),

  clear: () =>
    set((state) => ({
      items: [],
      discount: 0,
      customer: null,
      taxRate: state.defaultTaxRate,
    })),

  setTaxRate: (rate) =>
    set({ taxRate: Math.min(Math.max(Number.isFinite(rate) ? rate : 0, 0), 100) }),

  setDefaultTaxRate: (rate) =>
    set((state) => ({
      defaultTaxRate: rate,
      taxRate: state.items.length === 0 ? rate : state.taxRate,
    })),

  setDiscount: (amount) =>
    set((state) => {
      const subtotal = state.items.reduce(
        (sum, line) => sum + line.unitPrice * line.quantity,
        0,
      );
      return {
        discount: Math.min(
          Math.max(Number.isFinite(amount) ? amount : 0, 0),
          subtotal,
        ),
      };
    }),

  setCustomer: (customer) => set({ customer }),

  restoreSnapshot: (snapshot) =>
    set({
      items: mergeCartLines(snapshot.items),
      discount: snapshot.discount,
      taxRate: snapshot.taxRate,
      customer: snapshot.customer,
    }),
}));
