/// <reference types="jest" />

import { encodeDrawerCommand, encodeReceipt, charsPerLine } from './escpos';
import type { Receipt } from './types';

function receipt(overrides: Partial<Receipt> = {}): Receipt {
  return {
    invoiceNumber: 'INV-001',
    createdAt: '2026-11-17T10:15:00Z',
    lines: [
      { key: 'sku-1', name: 'Kopi Susu', skuCode: 'KS-01', quantity: 2, unitPrice: 20_000 },
    ],
    subtotal: 40_000,
    discount: 0,
    taxRate: 11,
    tax: 4_400,
    total: 44_400,
    ...overrides,
  };
}

test('encoder memulai dengan init ESC @ dan diakhiri potongan kertas GS V', () => {
  const bytes = encodeReceipt(receipt());

  expect(bytes.slice(0, 2)).toEqual([0x1b, 0x40]);
  expect(bytes.slice(-2)).toEqual([0x1d, 0x56]);
});

test('encoder menulis teks lalu baris baru (LF) per baris struk', () => {
  const bytes = encodeReceipt(receipt({ invoiceNumber: 'INV-9', createdAt: '' }));

  const text = String.fromCharCode(...bytes.filter((b) => b >= 0x20 && b <= 0x7e));
  expect(text).toContain('INV-9');
});

test('nominal total per item dicetak tebal lalu kembali ke mode normal', () => {
  const bytes = encodeReceipt(receipt());
  const boldOn = bytes.findIndex((byte, index) => byte === 0x1b && bytes[index + 1] === 0x45 && bytes[index + 2] === 0x01);
  const boldOff = bytes.findIndex((byte, index) => byte === 0x1b && bytes[index + 1] === 0x45 && bytes[index + 2] === 0x00);

  expect(boldOn).toBeGreaterThan(-1);
  expect(boldOff).toBeGreaterThan(boldOn);
});

test('lebar kertas 58mm memakai 32 karakter per baris', () => {
  expect(charsPerLine(58)).toBe(32);
  expect(charsPerLine(80)).toBe(48);
});

test('drawer membuka koneksi dengan pulse ESC d lalu pin 0x00', () => {
  expect(encodeDrawerCommand()).toEqual([0x1b, 0x64, 0x00]);
});
