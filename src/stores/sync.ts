import { create } from 'zustand';
import { createSale } from '@/api/sales';
import { toApiError, type ApiError } from '@/api/errors';
import { isOfflineRetryDue, type OfflineSaleRecord } from '@/lib/offline';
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
      set({ entries, loading: false });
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
    const now = Date.now();
    const pending = get().entries.filter(
      (entry) =>
        entry.status === 'pending' && (force || isOfflineRetryDue(entry, now)),
    );
    if (!current || pending.length === 0) return { synced: 0, failed: 0 };

    set({ syncing: true, error: null });
    let synced = 0;
    let failed = 0;
    let activeId: string | null = null;

    try {
      for (const entry of pending) {
        activeId = entry.id;
        const attemptedAt = new Date().toISOString();
        await markQueueSyncing(entry.id);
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
          const sale = await createSale(entry.payload);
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
    if (!current || !entry) return false;

    set({ syncing: true, error: null });
    try {
      const attemptedAt = new Date().toISOString();
      await markQueueSyncing(id);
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

      const sale = await createSale(entry.payload);
      await removeQueueEntry(id);
      set({
        lastInvoice: sale.invoice_number,
        entries: get().entries.filter((item) => item.id !== id),
      });
      return true;
    } catch (cause) {
      const apiError = toApiError(cause);
      const nextStatus = apiError.code === 'UNAVAILABLE' ? 'pending' : 'failed';

      try {
        if (nextStatus === 'pending') {
          await markQueuePending(id, apiError.message);
        } else {
          await markQueueFailed(id, apiError.message || apiError.code);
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
                error: apiError.message || apiError.code,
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
    try {
      await removeQueueEntry(id);
    } catch (cause) {
      set({ error: toApiError(cause) });
      return;
    }
    await get().load();
  },
}));
