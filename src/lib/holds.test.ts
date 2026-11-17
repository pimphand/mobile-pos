/// <reference types="jest" />

import type { Product } from '@/types';
import {
  clampLinesToStock,
  holdsStorageKey,
  HOLD_LIMIT,
  normalizeBarcodeCandidates,
  parseHeldOrders,
  serializeHeldOrders,
  type HeldOrder,
} from './holds';
import type { CartLine } from './cart';

function line(overrides: Partial<CartLine> = {}): CartLine {
  return {
    key: 'sku-1',
    productId: 'product-1',
    skuId: 'sku-1',
    name: 'Kopi Susu',
    unitPrice: 20_000,
    quantity: 2,
    stock: 10,
    ...overrides,
  };
}

function product(stock: number, skuStock = stock, active = true): Product {
  return {
    id: 'product-1',
    name: 'Kopi Susu',
    selling_price: 20_000,
    stock,
    is_active: active,
    skus: [
      {
        id: 'sku-1',
        product_id: 'product-1',
        sku: 'KOPI-1',
        selling_price: 20_000,
        stock: skuStock,
        is_active: active,
      },
      {
        id: 'sku-2',
        product_id: 'product-1',
        sku: 'KOPI-2',
        selling_price: 22_000,
        stock: skuStock,
        is_active: active,
      },
    ],
  };
}

const order: HeldOrder = {
  id: 'hold-1',
  storeId: 'store-a',
  userId: 'user-a',
  items: [line()],
  discount: 0,
  taxRate: 11,
  createdAt: '2026-11-15T10:00:00.000Z',
};

test('key hold di-scope store dan user', () => {
  expect(holdsStorageKey('store-a', 'user-a')).not.toBe(
    holdsStorageKey('store-b', 'user-a'),
  );
  expect(holdsStorageKey('store-a', 'user-a')).not.toBe(
    holdsStorageKey('store-a', 'user-b'),
  );
  expect(HOLD_LIMIT).toBe(10);
});

test('JSON korup atau versi asing menghasilkan daftar kosong', () => {
  expect(parseHeldOrders('{rusak')).toEqual([]);
  expect(parseHeldOrders(JSON.stringify({ version: 99, holds: [order] }))).toEqual([]);
  expect(parseHeldOrders(null)).toEqual([]);
});

test('snapshot hold bertahan setelah serialisasi', () => {
  const parsed = parseHeldOrders(serializeHeldOrders([order]));

  expect(parsed).toHaveLength(1);
  expect(parsed[0].items[0].unitPrice).toBe(20_000);
  expect(parsed[0].userId).toBe('user-a');
});

test('barcode UPC-A 13 digit dicoba dengan dan tanpa nol depan', () => {
  expect(normalizeBarcodeCandidates('0123456789012')).toEqual([
    '0123456789012',
    '123456789012',
  ]);
  expect(normalizeBarcodeCandidates('123456789012')).toEqual([
    '123456789012',
    '0123456789012',
  ]);
});

test('stok restore dipangkas dan item habis ditandai tidak tersedia', () => {
  const result = clampLinesToStock(
    [line({ quantity: 5 }), line({ key: 'sku-2', skuId: 'sku-2', quantity: 2 })],
    [product(10, 3)],
  );

  expect(result.lines[0].quantity).toBe(3);
  expect(result.lines[0].unavailable).toBe(false);
  expect(result.adjusted).toBe(1);
  expect(result.lines[1].unavailable).toBe(false);
  expect(result.unavailable).toBe(0);
});

test('produk nonaktif ditandai tidak tersedia', () => {
  const result = clampLinesToStock([line()], [product(5, 5, false)]);

  expect(result.lines[0].unavailable).toBe(true);
  expect(result.unavailable).toBe(1);
});
