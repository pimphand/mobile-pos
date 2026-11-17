/// <reference types="jest" />

import type { AuthUser } from '@/api/auth';
import { can } from './rbac';

function user(overrides: Partial<AuthUser>): AuthUser {
  return {
    id: 'user-1',
    username: 'kasir',
    email: '',
    full_name: 'Kasir',
    role_id: 'role-1',
    role_name: 'cashier',
    store_id: 'store-1',
    is_active: true,
    ...overrides,
  };
}

test('permissions dari server menjadi sumber utama', () => {
  const cashier = user({ permissions: ['sales.read', 'sales.refund'] });

  expect(can(cashier, 'sales.refund')).toBe(true);
  expect(can(cashier, 'sales.cancel')).toBe(false);
});

test('array permissions kosong tidak jatuh ke fallback role', () => {
  expect(can(user({ permissions: [] }), 'sales.read')).toBe(false);
});

test('fallback role cashier tidak boleh refund', () => {
  expect(can(user({ permissions: undefined }), 'sales.read')).toBe(true);
  expect(can(user({ permissions: undefined }), 'sales.refund')).toBe(false);
});

test('tanpa user tidak punya izin', () => {
  expect(can(null, 'sales.read')).toBe(false);
});
