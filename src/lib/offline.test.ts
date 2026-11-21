/// <reference types="jest" />

import {
  buildOfflinePayload,
  canQueueOffline,
  isOfflineInvoice,
  offlineInvoice,
  isOfflineRetryDue,
  offlineNote,
  offlineRetryDelayMs,
  OFFLINE_QUEUE_LIMIT,
  snapshotOfflineItems,
} from './offline';
import type { CreateSaleRequest } from '@/types';

const basePayload: Omit<CreateSaleRequest, 'notes'> = {
  store_id: 'store-1',
  items: [{ product_id: 'product-1', quantity: 1, unit_price: 20_000 }],
  tax_rate: 11,
  payment_method: 'CASH',
  amount_paid: 22_200,
};

test('invoice offline memakai 8 karakter local id', () => {
  expect(offlineInvoice('abcd1234-ef56-7890')).toBe('OFFLINE-ABCD1234');
  expect(isOfflineInvoice('OFFLINE-ABCD1234')).toBe(true);
  expect(isOfflineInvoice('INV-20261115-abc')).toBe(false);
});

test('payload replay memakai ID checkout dan shift yang sama', () => {
  const payload = buildOfflinePayload({ ...basePayload, shift_id: 'shift-1', checkout_id: 'local-1' }, 'local-1');

  expect(payload.notes).toBe(offlineNote('local-1'));
  expect(payload.checkout_id).toBe('local-1');
  expect(payload.shift_id).toBe('shift-1');
  expect(payload.amount_paid).toBe(22_200);
  expect(payload.items).toEqual(basePayload.items);
});

test('snapshot item struk tidak membawa harga modal', () => {
  const items = snapshotOfflineItems([
    { name: 'Kopi', skuCode: 'KOPI-1', quantity: 2, unitPrice: 20_000 },
  ]);

  expect(items).toEqual([
    { name: 'Kopi', sku_code: 'KOPI-1', quantity: 2, unit_price: 20_000 },
  ]);
});

test('batas antrean 200 per scope', () => {
  expect(OFFLINE_QUEUE_LIMIT).toBe(200);
  expect(canQueueOffline(199)).toBe(true);
  expect(canQueueOffline(200)).toBe(false);
});

test('backoff transport tumbuh eksponensial dan dibatasi 30 menit', () => {
  expect(offlineRetryDelayMs(0)).toBe(60_000);
  expect(offlineRetryDelayMs(1)).toBe(60_000);
  expect(offlineRetryDelayMs(2)).toBe(120_000);
  expect(offlineRetryDelayMs(3)).toBe(240_000);
  expect(offlineRetryDelayMs(20)).toBe(30 * 60_000);
});

test('auto-sync hanya memproses pending yang sudah jatuh tempo', () => {
  const last = '2026-11-15T10:00:00.000Z';
  const lastMs = Date.parse(last);

  expect(
    isOfflineRetryDue(
      { status: 'pending', attempts: 1, last_attempt_at: last },
      lastMs + 60_000,
    ),
  ).toBe(true);
  expect(
    isOfflineRetryDue(
      { status: 'pending', attempts: 1, last_attempt_at: last },
      lastMs + 30_000,
    ),
  ).toBe(false);
  expect(
    isOfflineRetryDue(
      { status: 'pending', attempts: 2, last_attempt_at: last },
      lastMs + 90_000,
    ),
  ).toBe(false);
  expect(
    isOfflineRetryDue(
      { status: 'pending', attempts: 2, last_attempt_at: last },
      lastMs + 120_000,
    ),
  ).toBe(true);
  expect(
    isOfflineRetryDue({ status: 'failed', attempts: 1, last_attempt_at: last }, Infinity),
  ).toBe(false);
  expect(isOfflineRetryDue({ status: 'pending', attempts: 0 })).toBe(true);
});
