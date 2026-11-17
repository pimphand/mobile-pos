/// <reference types="jest" />

import { normalizeSettings } from './settings';

test('field yang dibuang proto3 JSON berarti mati, bukan nyala', () => {
  const result = normalizeSettings({ tax_rate: 11, receipt_header: 'Halo' });

  expect(result.tax_rate).toBe(11);
  expect(result.receipt_header).toBe('Halo');
  expect(result.receipt_footer).toBe('');
  expect(result.receipt_footer_align).toBe('center');
  expect(result.show_store_name).toBe(false);
  expect(result.show_tax).toBe(false);
  expect(result.show_change).toBe(false);
});

test('nilai boolean dari proto dibaca apa adanya dan align divalidasi', () => {
  const result = normalizeSettings({
    show_store_name: true,
    show_payment: 'true',
    show_discount: 1,
    receipt_footer_align: 'RIGHT',
  });

  expect(result.show_store_name).toBe(true);
  expect(result.show_payment).toBe(true);
  expect(result.show_discount).toBe(true);
  expect(result.show_customer).toBe(false);
  expect(result.receipt_footer_align).toBe('right');
});

test('align kosong atau tak dikenal kembali ke center', () => {
  expect(normalizeSettings({ receipt_footer_align: '' }).receipt_footer_align).toBe('center');
  expect(normalizeSettings({ receipt_footer_align: 'kiri' }).receipt_footer_align).toBe('center');
  expect(normalizeSettings(null).receipt_footer_align).toBe('center');
});
