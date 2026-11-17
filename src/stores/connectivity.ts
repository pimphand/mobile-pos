import { create } from 'zustand';

interface ConnectivityState {
  offline: boolean;
  setOffline(offline: boolean): void;
}

/**
 * Sumber kebenaran "offline" adalah error transport tanpa HTTP response
 * (`UNAVAILABLE`), bukan tebakan NetInfo. Diperbarui interceptor axios.
 */
export const useConnectivityStore = create<ConnectivityState>((set) => ({
  offline: false,
  setOffline: (offline) => set({ offline }),
}));
