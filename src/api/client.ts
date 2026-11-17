import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { tokenStore } from '@/auth/tokenStore';
import { createRefreshCoordinator } from '@/auth/refreshCoordinator';
import { API_BASE_URL } from '@/config/env';
import { useConnectivityStore } from '@/stores/connectivity';
import { toApiError } from './errors';

const coordinator = createRefreshCoordinator({
  getRefreshToken: () => tokenStore.getRefreshToken(),
  getDeviceId: () => tokenStore.getDeviceId(),
  requestRefresh: async (body) => {
    const { data } = await axios.post<{ access_token?: string; refresh_token?: string }>(
      `${API_BASE_URL}/v1/auth/refresh`,
      body,
      { timeout: 30_000 },
    );
    return data;
  },
  persist: async (accessToken, refreshToken) => {
    // Simpan refresh token lebih dulu, baru aktifkan access token di memori.
    await tokenStore.setRefreshToken(refreshToken);
    tokenStore.setAccessToken(accessToken);
  },
});

export function refreshAccessToken(): Promise<string | null> {
  return coordinator.refresh();
}

export function cancelRefresh(): void {
  coordinator.cancel();
}

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});

http.interceptors.request.use((config) => {
  const token = tokenStore.getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function isAuthEndpoint(url?: string): boolean {
  return (
    !!url &&
    ['/v1/auth/login', '/v1/auth/refresh', '/v1/auth/logout'].some((path) => url.includes(path))
  );
}

http.interceptors.response.use(
  (response) => {
    useConnectivityStore.getState().setOffline(false);
    return response;
  },
  async (error: AxiosError) => {
    if (!error.response) {
      useConnectivityStore.getState().setOffline(true);
    } else {
      useConnectivityStore.getState().setOffline(false);
    }

    const original = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    // 401 pada endpoint auth = kredensial/token tidak valid, bukan sesi
    // kedaluwarsa. Jangan memicu refresh atau logout otomatis.
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !isAuthEndpoint(original.url)
    ) {
      original._retry = true;
      const accessToken = await refreshAccessToken().catch(() => null);

      if (accessToken) {
        if (original.headers) {
          original.headers.Authorization = `Bearer ${accessToken}`;
        }
        return http(original);
      }
    }

    return Promise.reject(toApiError(error));
  },
);
