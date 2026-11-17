import * as SQLite from 'expo-sqlite';
import {
  OFFLINE_QUEUE_LIMIT,
  type OfflineSaleRecord,
  type OfflineStatus,
} from '@/lib/offline';
import type { CreateSaleRequest, OfflineSaleItem, OfflineSaleTotals } from '@/types';

const DB_NAME = 'pos.db';

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS sale_queue (
      local_id       TEXT PRIMARY KEY,
      store_id       TEXT NOT NULL,
      user_id        TEXT NOT NULL,
      created_at     TEXT NOT NULL,
      payload        TEXT NOT NULL,
      items_json     TEXT NOT NULL,
      totals_json    TEXT NOT NULL,
      total          REAL NOT NULL,
      customer_name  TEXT,
      payment_method TEXT NOT NULL,
      tax_rate       REAL NOT NULL,
      status         TEXT NOT NULL DEFAULT 'pending',
      attempts       INTEGER NOT NULL DEFAULT 0,
      last_error     TEXT,
      server_invoice TEXT,
      last_attempt_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_queue_scope
      ON sale_queue (store_id, user_id, status, created_at);

    CREATE TABLE IF NOT EXISTS cache_meta (
      store_id   TEXT NOT NULL,
      key        TEXT NOT NULL,
      value      TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (store_id, key)
    );
  `);

  // Proses sebelumnya bisa berhenti di tengah request. Status `syncing` tidak
  // boleh otomatis diulang (respons server mungkin sudah diterima), jadi tandai
  // gagal agar kasir memeriksa server sebelum retry manual.
  await db.runAsync(
    `UPDATE sale_queue
     SET status = 'failed',
         last_error = COALESCE(last_error, 'SYNC_INTERRUPTED')
     WHERE status = 'syncing'`,
  );

  return db;
}

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = openDatabase().catch((error) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

interface QueueRow {
  local_id: string;
  store_id: string;
  user_id: string;
  created_at: string;
  payload: string;
  items_json: string;
  totals_json: string;
  total: number;
  customer_name: string | null;
  payment_method: string;
  tax_rate: number;
  status: string;
  attempts: number;
  last_error: string | null;
  server_invoice: string | null;
  last_attempt_at: string | null;
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapRow(row: QueueRow): OfflineSaleRecord {
  const status: OfflineStatus =
    row.status === 'syncing' || row.status === 'failed' ? row.status : 'pending';

  return {
    id: row.local_id,
    store_id: row.store_id,
    user_id: row.user_id,
    username: '',
    created_at: row.created_at,
    payload: safeParse<CreateSaleRequest>(row.payload, {} as CreateSaleRequest),
    items: safeParse<OfflineSaleItem[]>(row.items_json, []),
    totals: safeParse<OfflineSaleTotals>(row.totals_json, {
      subtotal: 0,
      discount: 0,
      tax: 0,
      total: row.total,
      paid: row.total,
    }),
    customer_name: row.customer_name ?? '',
    payment_method: row.payment_method,
    tax_rate: row.tax_rate,
    status,
    error: row.last_error ?? undefined,
    attempts: row.attempts,
    last_attempt_at: row.last_attempt_at ?? undefined,
    server_invoice: row.server_invoice ?? undefined,
  };
}

export async function queueCount(storeId: string, userId: string): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM sale_queue WHERE store_id = ? AND user_id = ?',
    storeId,
    userId,
  );
  return row?.count ?? 0;
}

export async function enqueueSaleRecord(record: OfflineSaleRecord): Promise<void> {
  const db = await getDatabase();
  const count = await queueCount(record.store_id, record.user_id);
  if (count >= OFFLINE_QUEUE_LIMIT) throw new Error('QUEUE_LIMIT');

  await db.runAsync(
    `INSERT INTO sale_queue
      (local_id, store_id, user_id, created_at, payload, items_json, totals_json,
       total, customer_name, payment_method, tax_rate, status, attempts)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0)`,
    record.id,
    record.store_id,
    record.user_id,
    record.created_at,
    JSON.stringify(record.payload),
    JSON.stringify(record.items),
    JSON.stringify(record.totals),
    record.totals.total,
    record.customer_name,
    record.payment_method,
    record.tax_rate,
  );
}

export async function listQueue(
  storeId: string,
  userId: string,
): Promise<OfflineSaleRecord[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<QueueRow>(
    `SELECT * FROM sale_queue
     WHERE store_id = ? AND user_id = ?
     ORDER BY created_at DESC`,
    storeId,
    userId,
  );
  return rows.map(mapRow);
}

export async function markQueueSyncing(localId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE sale_queue
     SET status = 'syncing', attempts = attempts + 1, last_error = NULL, last_attempt_at = ?
     WHERE local_id = ?`,
    new Date().toISOString(),
    localId,
  );
}

export async function markQueueFailed(localId: string, error: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE sale_queue
     SET status = 'failed', last_error = ?, last_attempt_at = ?
     WHERE local_id = ?`,
    error,
    new Date().toISOString(),
    localId,
  );
}

export async function markQueuePending(localId: string, error: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE sale_queue
     SET status = 'pending', last_error = ?, last_attempt_at = ?
     WHERE local_id = ?`,
    error,
    new Date().toISOString(),
    localId,
  );
}

export async function removeQueueEntry(localId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM sale_queue WHERE local_id = ?', localId);
}

export async function setQueueServerInvoice(
  localId: string,
  invoice: string,
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE sale_queue SET server_invoice = ? WHERE local_id = ?',
    invoice,
    localId,
  );
}

export async function saveCacheValue(
  storeId: string,
  key: string,
  value: unknown,
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO cache_meta (store_id, key, value, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(store_id, key)
     DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    storeId,
    key,
    JSON.stringify(value),
    new Date().toISOString(),
  );
}

export async function loadCacheValue<T>(storeId: string, key: string): Promise<T | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM cache_meta WHERE store_id = ? AND key = ?',
    storeId,
    key,
  );
  if (!row) return null;
  return safeParse<T | null>(row.value, null);
}

export async function clearCacheValue(storeId: string, key: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'DELETE FROM cache_meta WHERE store_id = ? AND key = ?',
    storeId,
    key,
  );
}
