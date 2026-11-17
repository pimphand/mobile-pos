import { create } from 'zustand';
import { getCurrentShift, openShift } from '@/api/cashier';
import { toApiError, type ApiError } from '@/api/errors';
import { loadShiftSnapshot, saveShiftSnapshot } from '@/storage/cache';
import type { CashierShift } from '@/types';
import { useAuthStore } from './auth';

type ShiftStatus = 'idle' | 'loading' | 'ready';

interface ShiftState {
  shift: CashierShift | null;
  status: ShiftStatus;
  saving: boolean;
  error: ApiError | null;
  refresh(): Promise<void>;
  open(openingCash: number): Promise<CashierShift>;
}

export const useShiftStore = create<ShiftState>((set, get) => ({
  shift: null,
  status: 'idle',
  saving: false,
  error: null,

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
}));
