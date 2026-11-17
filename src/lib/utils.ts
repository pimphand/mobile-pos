import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Format rupiah tanpa desimal; IDR tidak memakai sen. */
export function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

/** Format angka input dengan pemisah ribuan titik, mis. 1000000 -> 1.000.000. */
export function formatDigitsGrouped(digits: string): string {
  const clean = digits.replace(/[^0-9]/g, '');
  return clean ? Number(clean).toLocaleString('id-ID') : '';
}

/** Format tanggal ringkas untuk daftar: 17 Nov, 14.30. */
export function formatShortDateTime(value: string, locale: 'id' | 'en'): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(locale === 'id' ? 'id-ID' : 'en-US', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Format waktu struk: "18 Nov 2026, 09.31". Sama dengan `formatReceiptDateTime`
 * di web/desktop dan dialog struk mobile, jadi nota tercetak identik.
 */
export function formatReceiptDate(value: string, locale: 'id' | 'en' = 'id'): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(locale === 'id' ? 'id-ID' : 'en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
