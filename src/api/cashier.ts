import type { CashierShift } from '@/types';
import { http } from './client';
import { toApiError } from './errors';

/** 404 pada /shifts/current berarti belum buka shift, bukan error fatal. */
export async function getCurrentShift(): Promise<CashierShift | null> {
  try {
    const { data } = await http.get<{ shift?: CashierShift }>('/v1/cashier/shifts/current');
    return data.shift ?? null;
  } catch (error) {
    const apiError = toApiError(error);
    if (apiError.code === 'NOT_FOUND') return null;
    throw apiError;
  }
}

export async function openShift(storeId: string, openingCash: number): Promise<CashierShift> {
  const { data } = await http.post<{ shift: CashierShift }>('/v1/cashier/shifts/open', {
    store_id: storeId,
    opening_cash: openingCash,
  });
  return data.shift;
}
