export type SalesRange = 'today' | 'week' | 'all';

export interface SalesDateRange {
  start_date?: string;
  end_date?: string;
}

/**
 * Backend membandingkan `created_at` langsung dengan string tanggal. Mengirim
 * `YYYY-MM-DD` membuat `end_date` menjadi tengah malam, sehingga transaksi hari
 * ini tidak ikut. Kirim instan awal/akhir hari lokal sebagai RFC3339 agar batas
 * tetap inklusif dan tidak bergeser oleh UTC.
 */
export function salesDateRange(range: SalesRange, now = new Date()): SalesDateRange {
  if (range === 'all') return {};

  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0,
  );
  if (range === 'week') start.setDate(start.getDate() - 6);

  const end = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999,
  );

  return {
    start_date: start.toISOString(),
    end_date: end.toISOString(),
  };
}
