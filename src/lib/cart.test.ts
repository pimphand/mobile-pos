/// <reference types="jest" />

import { availableStock, calculateTotals, mergeCartLines, type CartLine } from './cart';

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

test('stok tersedia mengikuti jumlah cart dan tidak mengurangi varian lain', () => {
  const items = [line({ quantity: 3 })];
  expect(availableStock(10, 'sku-1', items)).toBe(7);
  expect(availableStock(10, 'sku-2', items)).toBe(10);
  expect(availableStock(10, 'sku-1', [line({ quantity: 1 })])).toBe(9);
  expect(availableStock(10, 'sku-1', [])).toBe(10);
  expect(availableStock(2, 'sku-1', items)).toBe(0);
});

test('subtotal, pajak, dan total dihitung dari seluruh baris', () => {
  const totals = calculateTotals(
    [line(), line({ key: 'sku-2', skuId: 'sku-2', unitPrice: 15_500, quantity: 1 })],
    11,
  );

  expect(totals.itemCount).toBe(3);
  expect(totals.subtotal).toBe(55_500);
  expect(totals.taxAmount).toBe(6_105);
  expect(totals.total).toBe(61_605);
});

test('pajak 0 tidak menambah total', () => {
  const totals = calculateTotals([line({ unitPrice: 10_000, quantity: 1 })], 0);

  expect(totals.taxAmount).toBe(0);
  expect(totals.total).toBe(10_000);
});

test('diskon dipotong sebelum pajak', () => {
  const totals = calculateTotals([line()], 11, 5_000);

  expect(totals.subtotal).toBe(40_000);
  expect(totals.discount).toBe(5_000);
  expect(totals.taxAmount).toBe(3_850);
  expect(totals.total).toBe(38_850);
});

test('diskon melebihi subtotal dipangkas', () => {
  const totals = calculateTotals([line()], 11, 999_999);

  expect(totals.discount).toBe(40_000);
  expect(totals.taxAmount).toBe(0);
  expect(totals.total).toBe(0);
});

test('restore menggabungkan baris SKU yang sama', () => {
  const merged = mergeCartLines([
    line({ quantity: 2 }),
    line({ quantity: 3, unitPrice: 21_000 }),
  ]);

  expect(merged).toHaveLength(1);
  expect(merged[0].quantity).toBe(5);
  expect(merged[0].unitPrice).toBe(20_000);
});

test('keranjang kosong menghasilkan nol', () => {
  expect(calculateTotals([], 11)).toEqual({
    itemCount: 0,
    subtotal: 0,
    discount: 0,
    taxAmount: 0,
    total: 0,
  });
});
