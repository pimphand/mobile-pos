import { http } from './client';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  full_name: string;
  role_id: string;
  role_name?: string;
  store_id: string;
  is_active: boolean;
  permissions?: string[];
}

export interface LoginResponse {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  user: AuthUser;
}

export async function login(
  username: string,
  password: string,
  deviceId: string,
): Promise<LoginResponse> {
  const { data } = await http.post<LoginResponse>('/v1/auth/login', {
    username,
    password,
    device_id: deviceId,
  });
  return data;
}

/** Ganti password akses saat ini; server memverifikasi password lama. */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await http.post('/v1/auth/change-password', {
    current_password: currentPassword,
    new_password: newPassword,
  });
}

/** Revoke refresh token di server; dibatasi 3 detik agar logout tetap cepat. */
export async function revokeSession(
  refreshToken: string,
  deviceId: string,
  accessToken?: string | null,
): Promise<void> {
  await http.post(
    '/v1/auth/logout',
    { refresh_token: refreshToken, device_id: deviceId },
    {
      timeout: 3_000,
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    },
  );
}
