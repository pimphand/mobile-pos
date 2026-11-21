import { create } from 'zustand';
import { createSale } from '@/api/sales';
import { toApiError, type ApiError } from '@/api/errors';
import { buildOfflinePayload, isOfflineRetryDue, type OfflineSaleRecord } from '@/lib/offline';
import {
  listQueue,
  markQueueFailed,
  markQueuePending,
  markQueueSyncing,
  removeQueueEntry,
} from '@/storage/db';
import { useAuthStore } from './auth';

interface SyncResult {
  synced: number;
  failed: number;
}

interface SyncState {
  entries: OfflineSaleRecord[];
  loading: boolean;
  syncing: boolean;
  error: ApiError | null;
  lastInvoice: string | null;
  load(): Promise<void>;
  syncAll(force?: boolean): Promise<SyncResult>;
  retry(id: string): Promise<boolean>;
  remove(id: string): Promise<void>;
  clearError(): void;
}

function scope() {
  const user = useAuthStore.getState().user;
  if (!user?.id || !user.store_id) return null;
  return { storeId: user.store_id, userId: user.id };
}

function belongsToScope(entry: OfflineSaleRecord, current: NonNullable<ReturnType<typeof scope>>) {
  return entry.store_id === current.storeId && entry.user_id === current.userId;
}

function submitQueuedSale(entry: OfflineSaleRecord) {
  if (!entry.payload.checkout_id || !entry.payload.shift_id) {
    throw { code: 'SHIFT_UNKNOWN', message: 'SHIFT_UNKNOWN' };
  }
  return createSale(buildOfflinePayload(entry.payload, entry.payload.checkout_id));
}

export const useSyncStore = create<SyncState>((set, get) => ({
  entries: [],
  loading: false,
  syncing: false,
  error: null,
  lastInvoice: null,

  clearError: () => set({ error: null }),

  load: async () => {
    const current = scope();
    if (!current) {
      set({ entries: [], loading: false, lastInvoice: null, error: null });
      return;
    }

    set({ loading: true });
    try {
      const entries = await listQueue(current.storeId, current.userId);
      const active = scope();
      if (active?.storeId === current.storeId && active.userId === current.userId) {
        set({ entries, loading: false });
      }
    } catch (cause) {
      set({ error: toApiError(cause), loading: false });
    }
  },

  /**
   * `force` dipakai tombol manual dan saat koneksi pulih. Auto-sync biasa
   * menghormati backoff transport agar request gagal tidak diulang tiap menit.
   */
  syncAll: async (force = false) => {
    if (get().syncing) return { synced: 0, failed: 0 };

    const current = scope();
    if (!current) return { synced: 0, failed: 0 };
    const now = Date.now();
    const pending = get().entries.filter(
      (entry) =>
        belongsToScope(entry, current) && entry.status === 'pending' && (force || isOfflineRetryDue(entry, now)),
    );
    if (pending.length === 0) return { synced: 0, failed: 0 };

    set({ syncing: true, error: null });
    let synced = 0;
    let failed = 0;
    let activeId: string | null = null;

    try {
      for (const entry of pending) {
        activeId = entry.id;
        const attemptedAt = new Date().toISOString();
        if (!await markQueueSyncing(entry.id)) {
          activeId = null;
          continue;
        }
        set({
          entries: get().entries.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  status: 'syncing',
                  attempts: item.attempts + 1,
                  error: undefined,
                  last_attempt_at: attemptedAt,
                }
              : item,
          ),
        });

        try {
          const active = scope();
          if (!active || !belongsToScope(entry, active)) {
            await markQueuePending(entry.id, 'SESSION_CHANGED');
            activeId = null;
            break;
          }
          const sale = await submitQueuedSale(entry);
          await removeQueueEntry(entry.id);
          synced += 1;
          activeId = null;
          set({
            lastInvoice: sale.invoice_number,
            entries: get().entries.filter((item) => item.id !== entry.id),
          });
        } catch (cause) {
          const apiError = toApiError(cause);

          if (apiError.code === 'UNAVAILABLE') {
            await markQueuePending(entry.id, apiError.message);
            activeId = null;
            set({
              error: apiError,
              entries: get().entries.map((item) =>
                item.id === entry.id
                  ? {
                      ...item,
                      status: 'pending',
                      error: apiError.message,
                      last_attempt_at: attemptedAt,
                    }
                  : item,
              ),
            });
            break;
          }

          failed += 1;
          await markQueueFailed(entry.id, apiError.message || apiError.code);
          activeId = null;
          set({
            error: apiError,
            entries: get().entries.map((item) =>
              item.id === entry.id
                ? {
                    ...item,
                    status: 'failed',
                    error: apiError.message || apiError.code,
                    last_attempt_at: attemptedAt,
                  }
                : item,
            ),
          });
        }
      }
    } catch (cause) {
      set({ error: toApiError(cause) });
      // Jangan biarkan satu entri tersangkut di `syncing` sampai app dibuka ulang.
      if (activeId) {
        await markQueueFailed(activeId, 'SYNC_INTERRUPTED').catch(() => undefined);
      }
    } finally {
      await get().load();
      set({ syncing: false });
    }

    return { synced, failed };
  },

  retry: async (id) => {
    if (get().syncing) return false;

    const current = scope();
    const entry = get().entries.find((item) => item.id === id);
    if (!current || !entry || !belongsToScope(entry, current)) return false;

    set({ syncing: true, error: null });
    try {
      const attemptedAt = new Date().toISOString();
      if (!await markQueueSyncing(id)) return false;
      set({
        entries: get().entries.map((item) =>
          item.id === id
            ? {
                ...item,
                status: 'syncing',
                attempts: item.attempts + 1,
                error: undefined,
                last_attempt_at: attemptedAt,
              }
            : item,
        ),
      });

      const active = scope();
      if (!active || !belongsToScope(entry, active)) {
        await markQueuePending(id, 'SESSION_CHANGED');
        return false;
      }
      const sale = await submitQueuedSale(entry);
      await removeQueueEntry(id);
      set({
        lastInvoice: sale.invoice_number,
        entries: get().entries.filter((item) => item.id !== id),
      });
      return true;
    } catch (cause) {
      const apiError = toApiError(cause);
      const interrupted = apiError.code === 'UNAVAILABLE' && entry.error === 'SYNC_INTERRUPTED';
      const nextStatus = apiError.code === 'UNAVAILABLE' && !interrupted ? 'pending' : 'failed';
      const message = interrupted ? 'SYNC_INTERRUPTED' : apiError.message || apiError.code;

      try {
        if (nextStatus === 'pending') {
          await markQueuePending(id, message);
        } else {
          await markQueueFailed(id, message);
        }
      } catch {
        await markQueueFailed(id, 'SYNC_INTERRUPTED').catch(() => undefined);
      }

      set({
        error: apiError,
        entries: get().entries.map((item) =>
          item.id === id
            ? {
                ...item,
                status: nextStatus,
                error: message,
                last_attempt_at: new Date().toISOString(),
              }
            : item,
        ),
      });
      return false;
    } finally {
      await get().load();
      set({ syncing: false });
    }
  },

  remove: async (id) => {
    const current = scope();
    if (get().syncing || !current || !get().entries.some((entry) => entry.id === id && belongsToScope(entry, current))) return;
    try {
      await removeQueueEntry(id, false);
    } catch (cause) {
      set({ error: toApiError(cause) });
      return;
    }
    await get().load();
  },
}));
