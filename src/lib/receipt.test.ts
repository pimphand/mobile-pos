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
    receipt_footer_align: 'center',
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

test('struk membangun field dari input nota', () => {
  const result = buildReceipt({
    ...base,
    paid: 22_200,
    change: 0,
  });

  expect(result.invoiceNumber).toBe('INV-1');
  expect(result.lines).toHaveLength(1);
  expect(result.total).toBe(22_200);
});

test('flag show_* pada settings menentukan baris yang ikut dicetak', () => {
  expect(buildReceipt({ ...base, settings: settings() }).storeName).toBeUndefined();
  expect(buildReceipt({ ...base, settings: settings({ show_store_name: true }) }).storeName).toBeUndefined();
  expect(
    buildReceipt({ ...base, storeName: 'Warung', settings: settings({ show_store_name: false }) }).storeName,
  ).toBeUndefined();
});

test('default tanpa settings menampilkan field struk', () => {
  const result = buildReceipt({
    ...base,
    cashierName: 'Kasir 1',
    customerName: 'Walk-in',
    storeName: 'Warung',
    storeAddress: 'Jl. Mawar 1',
  });

  expect(result.storeName).toBe('Warung');
  expect(result.storeAddress).toBe('Jl. Mawar 1');
  expect(result.cashierName).toBe('Kasir 1');
  expect(result.customerName).toBe('Walk-in');
  expect(result.footerAlign).toBe('center');
});

test('perataan kaki nota mengikuti receipt_footer_align', () => {
  expect(buildReceipt({ ...base, settings: settings({ receipt_footer_align: 'right' }) }).footerAlign).toBe('right');
  expect(buildReceipt({ ...base, settings: settings({ receipt_footer_align: 'left' }) }).footerAlign).toBe('left');
  // Nilai tak dikenal / kosong kembali ke center, bukan diteruskan apa adanya.
  expect(buildReceipt({ ...base, settings: settings({ receipt_footer_align: 'kiri' }) }).footerAlign).toBe('center');
});

test('toggle item dan pembayaran membuang baris dari struk', () => {
  const input = {
    ...base,
    lines: [line({ skuCode: 'KS-01', barcode: '8991234' })],
    discount: 5_000,
    paid: 30_000,
    change: 2_800,
    paymentMethod: 'Tunai',
  };

  const hidden = buildReceipt({
    ...input,
    settings: settings({
      show_item_sku: false,
      show_item_barcode: false,
      show_discount: false,
      show_tax: false,
      show_payment: false,
      show_change: false,
    }),
  });

  expect(hidden.lines[0].skuCode).toBeUndefined();
  expect(hidden.lines[0].barcode).toBeUndefined();
  expect(hidden.discount).toBe(0);
  expect(hidden.tax).toBe(0);
  expect(hidden.paid).toBeUndefined();
  expect(hidden.paymentMethod).toBeUndefined();
  expect(hidden.change).toBeUndefined();

  const shown = buildReceipt({
    ...input,
    settings: settings({ show_item_sku: true, show_item_barcode: true }),
  });

  expect(shown.lines[0].skuCode).toBe('KS-01');
  expect(shown.lines[0].barcode).toBe('8991234');
  expect(shown.paid).toBe(30_000);
  expect(shown.change).toBe(2_800);
});

test('kontak toko hanya ikut bila show_store_contact aktif', () => {
  const hidden = buildReceipt({
    ...base,
    storeAddress: 'Jl. Mawar 1',
    storePhone: '0812',
    settings: settings({ show_store_contact: false }),
  });
  expect(hidden.storeAddress).toBeUndefined();
  expect(hidden.storePhone).toBeUndefined();

  const shown = buildReceipt({
    ...base,
    storeAddress: 'Jl. Mawar 1',
    storePhone: '0812',
    settings: settings({ show_store_contact: true }),
  });
  expect(shown.storeAddress).toBe('Jl. Mawar 1');
  expect(shown.storePhone).toBe('0812');
});
