import { create } from 'zustand';
import { login as loginRequest, revokeSession, type AuthUser } from '@/api/auth';
import { cancelRefresh, refreshAccessToken } from '@/api/client';
import { toApiError, type ApiError } from '@/api/errors';
import { tokenStore } from '@/auth/tokenStore';
import { clearProductCache } from '@/api/products';
import { useCartStore } from './cart';
import { useConnectivityStore } from './connectivity';

export type AuthStatus = 'idle' | 'restoring' | 'authenticated' | 'unauthenticated';

interface AuthState {
  user: AuthUser | null;
  status: AuthStatus;
  /** Sesi dipulihkan dari cache saat server tidak bisa dijangkau. */
  offline: boolean;
  submitting: boolean;
  error: ApiError | null;
  login(username: string, password: string): Promise<void>;
  restore(): Promise<void>;
  logout(): Promise<void>;
  clearError(): void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: 'idle',
  offline: false,
  submitting: false,
  error: null,

  clearError: () => set({ error: null }),

  login: async (username, password) => {
    if (get().submitting) return;
    set({ submitting: true, error: null });

    try {
      const deviceId = await tokenStore.getDeviceId();
      const data = await loginRequest(username.trim(), password, deviceId);

      tokenStore.setAccessToken(data.access_token);
      await tokenStore.setRefreshToken(data.refresh_token);
      await tokenStore.setCachedUser(data.user);

      useConnectivityStore.getState().setOffline(false);
      set({
        user: data.user,
        status: 'authenticated',
        offline: false,
        submitting: false,
        error: null,
      });
    } catch (error) {
      const apiError = toApiError(error);
      set({ error: apiError, status: 'unauthenticated', submitting: false });
      throw apiError;
    }
  },

  restore: async () => {
    if (get().status === 'restoring') return;
    set({ status: 'restoring', error: null });

    const [refreshToken, cachedUser] = await Promise.all([
      tokenStore.getRefreshToken(),
      tokenStore.getCachedUser(),
    ]);

    if (!refreshToken) {
      await tokenStore.clear();
      useConnectivityStore.getState().setOffline(false);
      set({ user: null, status: 'unauthenticated', offline: false });
      return;
    }

    try {
      const accessToken = await refreshAccessToken();
      if (!accessToken) {
        await tokenStore.clear();
        useConnectivityStore.getState().setOffline(false);
        set({ user: null, status: 'unauthenticated', offline: false });
        return;
      }
      useConnectivityStore.getState().setOffline(false);
      set({ user: cachedUser, status: 'authenticated', offline: false });
    } catch (error) {
      const apiError = toApiError(error);

      // Gangguan transport tidak membuktikan token tidak valid: izinkan
      // sesi offline dengan profil cache (semantik web §6.4).
      if (apiError.code === 'UNAVAILABLE' && cachedUser) {
        useConnectivityStore.getState().setOffline(true);
        set({ user: cachedUser, status: 'authenticated', offline: true });
        return;
      }

      await tokenStore.clear();
      useConnectivityStore.getState().setOffline(false);
      set({ user: null, status: 'unauthenticated', offline: false });
    }
  },

  logout: async () => {
    const refreshToken = await tokenStore.getRefreshToken();
    const deviceId = await tokenStore.getDeviceId().catch(() => '');
    // Tangkap access token sebelum dibersihkan agar revoke server tetap terautentikasi.
    const accessToken = tokenStore.getAccessToken();

    // Batalkan refresh yang masih berjalan sebelum menghapus token.
    cancelRefresh();
    tokenStore.setAccessToken(null);
    useCartStore.setState(useCartStore.getInitialState());
    clearProductCache();
    useConnectivityStore.getState().setOffline(false);
    set({ user: null, status: 'unauthenticated', offline: false, submitting: false, error: null });
    await tokenStore.clear();

    if (refreshToken) {
      try {
        await revokeSession(refreshToken, deviceId, accessToken);
      } catch {
        // Offline / sudah dicabut: sesi lokal tetap berakhir.
      }
    }
  },
}));
