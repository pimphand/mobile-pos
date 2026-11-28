import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { AuthUser } from '@/api/auth';

const REFRESH_KEY = 'pos.refresh_token';
const DEVICE_KEY = 'pos.device_id';
const USER_KEY = 'pos.cached_user';

// Web preview keeps credentials in memory for the lifetime of the page.
const webSession = new Map<string, string>();
const storage: Pick<typeof SecureStore, 'getItemAsync' | 'setItemAsync' | 'deleteItemAsync'> =
  Platform.OS === 'web'
    ? {
        async getItemAsync(key) {
          return webSession.get(key) ?? null;
        },
        async setItemAsync(key, value) {
          webSession.set(key, value);
        },
        async deleteItemAsync(key) {
          webSession.delete(key);
        },
      }
    : SecureStore;

let accessToken: string | null = null;

export const tokenStore = {
  getAccessToken(): string | null {
    return accessToken;
  },

  setAccessToken(token: string | null): void {
    accessToken = token;
  },

  async getRefreshToken(): Promise<string | null> {
    try {
      return await storage.getItemAsync(REFRESH_KEY);
    } catch {
      return null;
    }
  },

  async setRefreshToken(token: string): Promise<void> {
    await storage.setItemAsync(REFRESH_KEY, token, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  },

  async getDeviceId(): Promise<string> {
    const existing = await storage.getItemAsync(DEVICE_KEY);
    if (existing) return existing;

    const created = Crypto.randomUUID();
    await storage.setItemAsync(DEVICE_KEY, created);
    return created;
  },

  async getCachedUser(): Promise<AuthUser | null> {
    try {
      const raw = await storage.getItemAsync(USER_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as AuthUser;
    } catch {
      return null;
    }
  },

  async setCachedUser(user: AuthUser | null): Promise<void> {
    if (user) {
      await storage.setItemAsync(USER_KEY, JSON.stringify(user));
    } else {
      await storage.deleteItemAsync(USER_KEY);
    }
  },

  /** Hapus sesi lokal. Device ID sengaja dipertahankan agar binding tetap sama. */
  async clear(): Promise<void> {
    accessToken = null;
    try {
      await storage.deleteItemAsync(REFRESH_KEY);
    } catch {
      // Sudah tidak ada / keystore tidak tersedia.
    }
    try {
      await storage.deleteItemAsync(USER_KEY);
    } catch {
      // idem
    }
  },
};
