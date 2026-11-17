import type { AuthUser } from '@/api/auth';

export type Permission =
  | 'sales.read'
  | 'sales.cancel'
  | 'sales.refund'
  | 'inventory.read'
  | 'products.read';

const ROLE_PERMISSIONS: Record<string, string[]> = {
  superadmin: ['sales.read', 'sales.cancel', 'sales.refund', 'inventory.read', 'products.read'],
  admin: ['sales.read', 'sales.cancel', 'sales.refund', 'inventory.read', 'products.read'],
  manager: ['sales.read', 'sales.cancel', 'sales.refund', 'inventory.read', 'products.read'],
  cashier: ['sales.read', 'products.read', 'inventory.read'],
};

/**
 * UI-only gate. Server tetap menolak aksi tanpa izin; permissions dari login
 * adalah sumber utama, fallback role hanya untuk profil cache lama.
 */
export function can(user: AuthUser | null, permission: Permission): boolean {
  if (!user) return false;
  if (user.permissions !== undefined) return user.permissions.includes(permission);
  return (ROLE_PERMISSIONS[user.role_name ?? ''] ?? []).includes(permission);
}
