import type { CreateSaleRequest, OfflineSaleItem, OfflineSaleTotals } from '@/types';

export const OFFLINE_QUEUE_LIMIT = 200;

export type OfflineStatus = 'pending' | 'syncing' | 'failed';

export interface OfflineSaleRecord {
  id: string;
  store_id: string;
  user_id: string;
  username: string;
  created_at: string;
  payload: CreateSaleRequest;
  items: OfflineSaleItem[];
  totals: OfflineSaleTotals;
  customer_name: string;
  payment_method: string;
  tax_rate: number;
  status: OfflineStatus;
  error?: string;
  attempts: number;
  last_attempt_at?: string;
  server_invoice?: string;
}

export function offlineInvoice(localId: string): string {
  return `OFFLINE-${localId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}`;
}

export function offlineNote(localId: string): string {
  return `OFFLINE:${localId}`;
}

export function isOfflineInvoice(invoiceNumber: string): boolean {
  return invoiceNumber.startsWith('OFFLINE-');
}

/**
 * Server tidak punya idempotency key. local_id dicatat di notes agar duplikat
 * akibat respons yang hilang bisa dikenali dan direfund manual.
 */
export function buildOfflinePayload(
  base: Omit<CreateSaleRequest, 'notes'>,
  localId: string,
): CreateSaleRequest {
  return { ...base, notes: offlineNote(localId) };
}

export function canQueueOffline(count: number): boolean {
  return count < OFFLINE_QUEUE_LIMIT;
}

export const AUTO_SYNC_BASE_DELAY_MS = 60_000;
export const AUTO_SYNC_MAX_DELAY_MS = 30 * 60_000;

/** Backoff eksponensial untuk kegagalan transport pada auto-sync. */
export function offlineRetryDelayMs(attempts: number): number {
  const safeAttempts = Number.isFinite(attempts) ? Math.max(0, Math.floor(attempts)) : 0;
  const exponent = Math.min(Math.max(safeAttempts - 1, 0), 9);
  return Math.min(AUTO_SYNC_BASE_DELAY_MS * 2 ** exponent, AUTO_SYNC_MAX_DELAY_MS);
}

export function isOfflineRetryDue(
  entry: Pick<OfflineSaleRecord, 'status' | 'attempts' | 'last_attempt_at'>,
  now = Date.now(),
): boolean {
  if (entry.status !== 'pending') return false;
  if (!entry.last_attempt_at) return true;

  const lastAttempt = Date.parse(entry.last_attempt_at);
  if (!Number.isFinite(lastAttempt)) return true;

  return now >= lastAttempt + offlineRetryDelayMs(entry.attempts);
}

/** Baris struk yang disimpan untuk layar Sinkron (server tetap menghitung ulang). */
export function snapshotOfflineItems(
  lines: ReadonlyArray<{ name: string; skuCode?: string; quantity: number; unitPrice: number }>,
): OfflineSaleItem[] {
  return lines.map((line) => ({
    name: line.name,
    sku_code: line.skuCode ?? '',
    quantity: line.quantity,
    unit_price: line.unitPrice,
  }));
}
