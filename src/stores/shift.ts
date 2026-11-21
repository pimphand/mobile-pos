import { create } from 'zustand';
import { closeShift, getCurrentShift, getShiftSummary, openShift } from '@/api/cashier';
import { toApiError, type ApiError } from '@/api/errors';
import { loadShiftSnapshot, saveShiftSnapshot } from '@/storage/cache';
import { listQueue } from '@/storage/db';
import type { CashierShift, ShiftSummary } from '@/types';
import { useAuthStore } from './auth';

type ShiftStatus = 'idle' | 'loading' | 'ready';

interface ShiftState {
  shift: CashierShift | null;
  status: ShiftStatus;
  saving: boolean;
  checkoutInProgress: boolean;
  error: ApiError | null;
  /** Shift yang baru saja ditutup (sumber kas awal di layar). */
  closedShift: CashierShift | null;
  /** Ringkasan pendapatan shift yang baru ditutup; null bila gagal diambil. */
  closedSummary: ShiftSummary | null;
  refresh(): Promise<void>;
  open(openingCash: number): Promise<CashierShift>;
  close(actualCash: number, closingCash?: number): Promise<CashierShift>;
}

export const useShiftStore = create<ShiftState>((set, get) => ({
  shift: null,
  status: 'idle',
  saving: false,
  checkoutInProgress: false,
  error: null,
  closedShift: null,
  closedSummary: null,

  refresh: async () => {
    if (get().status === 'loading') return;
    set({ status: 'loading', error: null });

    const user = useAuthStore.getState().user;
    const storeId = user?.store_id;
    const userId = user?.id;

    try {
      const shift = await getCurrentShift();
      set({ shift, status: 'ready' });
      if (storeId && userId) {
        await saveShiftSnapshot(storeId, userId, shift).catch(() => undefined);
      }
    } catch (error) {
      const apiError = toApiError(error);

      // Offline: checkout hanya boleh bila shift OPEN milik user ini tercache.
      if (apiError.code === 'UNAVAILABLE' && storeId && userId) {
        const cached = await loadShiftSnapshot(storeId, userId).catch(() => null);
        if (cached?.status === 'OPEN') {
          set({ shift: cached, error: apiError, status: 'ready' });
          return;
        }
      }

      set({ shift: null, error: apiError, status: 'ready' });
    }
  },

  open: async (openingCash) => {
    if (get().saving) throw new Error('Shift sedang dibuka');
    set({ saving: true, error: null });

    try {
      const user = useAuthStore.getState().user;
      const storeId = user?.store_id;
      if (!storeId || !user?.id) throw new Error('Sesi tidak memiliki store_id');

      const shift = await openShift(storeId, openingCash);
      set({ shift, status: 'ready' });
      await saveShiftSnapshot(storeId, user.id, shift).catch(() => undefined);
      return shift;
    } catch (error) {
      const apiError = toApiError(error);

      // "Sudah punya shift open" bukan error fatal: ambil shift yang ada.
      if (apiError.code === 'INVALID_ARGUMENT') {
        await get().refresh();
        const nextShift = get().shift;
        if (nextShift?.status === 'OPEN') {
          return nextShift;
        }
        throw apiError;
      }

      set({ error: apiError });
      throw apiError;
    } finally {
      set({ saving: false });
    }
  },

  close: async (actualCash, closingCash) => {
    const current = get().shift;
    if (!current) throw new Error('Tidak ada shift yang bisa ditutup');
    if (get().saving) throw new Error('Shift sedang diproses');
    if (get().checkoutInProgress) {
      throw { code: 'SHIFT_CHECKOUT_IN_PROGRESS', message: 'Pembayaran sedang diproses' };
    }
    set({ saving: true, error: null });

    try {
      const user = useAuthStore.getState().user;
      const storeId = user?.store_id;
      if (!storeId || !user?.id || current.user_id !== user.id || current.store_id !== storeId) {
        throw new Error('Shift tidak sesuai dengan sesi kasir');
      }
      const queued = await listQueue(storeId, user.id);
      if (queued.some(({ payload }) => !payload.shift_id || payload.shift_id === current.id)) {
        throw { code: 'SHIFT_PENDING_SALES', message: 'Ada transaksi offline yang belum selesai' };
      }
      const closed = await closeShift(current.id, actualCash, closingCash ?? actualCash);

      // Simpan hasil tutup dulu agar layar langsung punya datanya.
      set({ shift: null, status: 'ready', closedShift: closed, closedSummary: null });

      // Shift tertutup tidak boleh lagi dipakai checkout offline, jadi snapshot
      // lokalnya ikut dikosongkan.
      if (storeId && user?.id) {
        await saveShiftSnapshot(storeId, user.id, null).catch(() => undefined);
      }

      // Ringkasan pendapatan diambil setelah tutup; kegagalannya tidak
      // membatalkan penutupan shift.
      const summary = await getShiftSummary(current.id).catch((err: unknown) => {
        if (__DEV__) console.warn('getShiftSummary gagal', err);
        return null;
      });
      set({ closedSummary: summary });
      return closed;
    } catch (error) {
      const apiError = toApiError(error);
      set({ error: apiError });
      throw apiError;
    } finally {
      set({ saving: false });
    }
  },
}));
