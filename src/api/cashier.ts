import type { CashierShift, ShiftSummary } from '@/types';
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

export async function closeShift(
  shiftId: string,
  actualCash: number,
  closingCash?: number,
): Promise<CashierShift> {
  const { data } = await http.post<{ shift: CashierShift }>('/v1/cashier/shifts/close', {
    shift_id: shiftId,
    actual_cash: actualCash,
    closing_cash: closingCash ?? actualCash,
  });
  return data.shift;
}

/** Gateway tidak menyertakan field bernilai 0 (proto3), jadi diisi default 0 di sini. */
export async function getShiftSummary(shiftId: string): Promise<ShiftSummary> {
  const { data } = await http.get<Partial<ShiftSummary>>(
    `/v1/cashier/shifts/${encodeURIComponent(shiftId)}/summary`,
  );
  return {
    shift_id: data.shift_id ?? shiftId,
    cashier_name: data.cashier_name ?? '',
    store_name: data.store_name ?? '',
    opening_cash: data.opening_cash ?? 0,
    cash_sales: data.cash_sales ?? 0,
    cash_refund: data.cash_refund ?? 0,
    expected_cash: data.expected_cash ?? 0,
    actual_cash: data.actual_cash ?? 0,
    cash_difference: data.cash_difference ?? 0,
    total_transactions: data.total_transactions ?? 0,
    total_sales_amount: data.total_sales_amount ?? 0,
    revenue_by_method: data.revenue_by_method ?? {},
    status: data.status ?? '',
    opened_at: data.opened_at ?? '',
    closed_at: data.closed_at ?? '',
  };
}
