import type { StoreSettings } from '@/types';

function bool(v: unknown): boolean {
  if (v == null) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  return String(v) === 'true' || String(v) === '1';
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function str(v: unknown): string {
  return v == null ? '' : String(v);
}

/**
 * proto3 JSON membuang nilai nol: toggle yang dimatikan dan teks kosong datang
 * sebagai field yang hilang. Setiap key diisi di sini sehingga field hilang
 * selalu berarti "mati" (bukan "nyala"), sama seperti `normalizeSettings` di
 * web — struk di mobile dan website memakai setelan toko yang sama persis.
 */
export function normalizeSettings(
  raw: Record<string, unknown> | null | undefined,
): StoreSettings {
  const r = raw ?? {};
  const footerAlign = str(r.receipt_footer_align).toLowerCase();
  return {
    // Nilai 0% yang benar-benar tersimpan juga hilang; default 11% dari backend
    // tidak nol sehingga selalu ikut terkirim.
    tax_rate: num(r.tax_rate),
    receipt_header: str(r.receipt_header),
    receipt_footer: str(r.receipt_footer),
    receipt_footer_align:
      footerAlign === 'left' || footerAlign === 'right' ? footerAlign : 'center',
    show_store_name: bool(r.show_store_name),
    show_store_contact: bool(r.show_store_contact),
    show_cashier: bool(r.show_cashier),
    show_customer: bool(r.show_customer),
    show_item_sku: bool(r.show_item_sku),
    show_item_barcode: bool(r.show_item_barcode),
    show_discount: bool(r.show_discount),
    show_tax: bool(r.show_tax),
    show_payment: bool(r.show_payment),
    show_change: bool(r.show_change),
  };
}
