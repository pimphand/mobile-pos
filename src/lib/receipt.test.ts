/// <reference types="jest" />

import { buildReceipt } from './receipt';
import type { ReceiptLine } from '@/printer/types';
import type { StoreSettings } from '@/types';

function line(overrides: Partial<ReceiptLine> = {}): ReceiptLine {
  return {
    key: 'sku-1',
    name: 'Kopi Susu',
    quantity: 1,
    unitPrice: 20_000,
    ...overrides,
  };
}

function settings(overrides: Partial<StoreSettings> = {}): StoreSettings {
  return {
    tax_rate: 11,
    receipt_header: '',
    receipt_footer: '',
    show_store_name: true,
    show_store_contact: true,
    show_cashier: true,
    show_customer: true,
    show_item_sku: false,
    show_item_barcode: false,
    show_discount: true,
    show_tax: true,
    show_payment: true,
    show_change: true,
    ...overrides,
  };
}

test('struk membangun field dari input nota', () => {
  const result = buildReceipt({
    invoiceNumber: 'INV-1',
    createdAt: '2026-11-17T10:15:00Z',
    lines: [line()],
    subtotal: 20_000,
    discount: 0,
    taxRate: 11,
    tax: 2_200,
    total: 22_200,
    paid: 22_200,
    change: 0,
  });

  expect(result.invoiceNumber).toBe('INV-1');
  expect(result.lines).toHaveLength(1);
  expect(result.total).toBe(22_200);
});

test('flag show_* pada settings menentukan baris yang ikut dicetak', () => {
  const base = {
    invoiceNumber: 'INV-1',
    createdAt: '2026-11-17T10:15:00Z',
    lines: [line()],
    subtotal: 20_000,
    discount: 0,
    taxRate: 11,
    tax: 2_200,
    total: 22_200,
  };

  expect(buildReceipt({ ...base, settings: settings() }).storeName).toBeUndefined();
  expect(buildReceipt({ ...base, settings: settings({ show_store_name: true }) }).storeName).toBeUndefined();
  expect(
    buildReceipt({ ...base, storeName: 'Warung', settings: settings({ show_store_name: false }) }).storeName,
  ).toBeUndefined();
});

test('default tanpa settings menampilkan field struk', () => {
  const result = buildReceipt({
    invoiceNumber: 'INV-1',
    createdAt: '2026-11-17T10:15:00Z',
    lines: [line()],
    subtotal: 20_000,
    discount: 0,
    taxRate: 11,
    tax: 2_200,
    total: 22_200,
    cashierName: 'Kasir 1',
    customerName: 'Walk-in',
    storeName: 'Warung',
  });

  expect(result.storeName).toBe('Warung');
  expect(result.cashierName).toBe('Kasir 1');
  expect(result.customerName).toBe('Walk-in');
});
