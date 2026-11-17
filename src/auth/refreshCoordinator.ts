export interface RefreshRequest {
  refresh_token: string;
  device_id: string;
}

export interface RefreshResponse {
  access_token?: string;
  refresh_token?: string;
}

export interface RefreshCoordinatorDeps {
  getRefreshToken(): Promise<string | null>;
  getDeviceId(): Promise<string>;
  requestRefresh(body: RefreshRequest): Promise<RefreshResponse>;
  /** Simpan token baru; refresh token dipersist SEBELUM access token dipakai. */
  persist(accessToken: string, refreshToken: string): Promise<void>;
}

export interface RefreshCoordinator {
  refresh(): Promise<string | null>;
  /** Dipanggil saat logout: hasil refresh yang sedang jalan harus dibuang. */
  cancel(): void;
  isRefreshing(): boolean;
}

/**
 * Satu refresh dibagi ke semua pemanggil (single-flight). Backend saat ini
 * mengembalikan refresh token yang sama, tetapi klien tetap memperlakukan
 * respons sebagai rotasi: token baru disimpan sebelum promise dilepas.
 */
export function createRefreshCoordinator(deps: RefreshCoordinatorDeps): RefreshCoordinator {
  let inFlight: Promise<string | null> | null = null;
  let generation = 0;

  function refresh(): Promise<string | null> {
    if (inFlight) return inFlight;

    const startedAt = generation;
    const pending = (async () => {
      const refreshToken = await deps.getRefreshToken();
      if (!refreshToken) return null;

      const deviceId = await deps.getDeviceId();
      const data = await deps.requestRefresh({
        refresh_token: refreshToken,
        device_id: deviceId,
      });

      // Logout terjadi selama request berjalan: jangan hidupkan sesi lagi.
      if (startedAt !== generation) return null;

      if (!data.access_token || !data.refresh_token) {
        throw new Error('Refresh response missing tokens');
      }

      await deps.persist(data.access_token, data.refresh_token);
      return data.access_token;
    })();

    inFlight = pending;
    pending
      .finally(() => {
        if (inFlight === pending) inFlight = null;
      })
      .catch(() => {
        // Rejection tetap diteruskan ke pemanggil lewat `pending`.
      });

    return pending;
  }

  return {
    refresh,
    cancel() {
      generation += 1;
    },
    isRefreshing() {
      return inFlight !== null;
    },
  };
}
