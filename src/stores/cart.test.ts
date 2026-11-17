/// <reference types="jest" />

import { availableStock } from '@/lib/cart';
import { useCartStore } from './cart';

beforeEach(() => useCartStore.getState().clear());

test('stok tersedia berkurang saat ditambahkan, kembali saat dikurangi atau cart dibersihkan', () => {
  const product = { key: 'product-1', productId: 'product-1', name: 'Kopi', unitPrice: 10000, stock: 2 };
  const cart = useCartStore.getState();
  const remaining = () => availableStock(product.stock, product.key, useCartStore.getState().items);

  cart.addItem(product);
  expect(remaining()).toBe(1);
  cart.increment(product.key);
  expect(remaining()).toBe(0);
  cart.addItem(product);
  cart.increment(product.key);
  expect(useCartStore.getState().items[0].quantity).toBe(2);
  cart.decrement(product.key);
  expect(remaining()).toBe(1);
  cart.remove(product.key);
  expect(remaining()).toBe(2);
  cart.addItem(product);
  cart.clear();
  expect(remaining()).toBe(2);
});
