import type { Receipt, ReceiptAlign, ReceiptLine } from '@/printer/types';
import type { CartLine } from '@/lib/cart';
import type { Sale, StoreSettings } from '@/types';

export interface ReceiptData {
  sale: Sale;
  lines: CartLine[];
  taxRate: number;
  discount: number;
  customerName?: string;
  cashReceived: number;
  change: number;
  cashierName?: string;
  storeName?: string;
  storeAddress?: string;
  storePhone?: string;
  settings: StoreSettings | null;
}

export interface ReceiptInput {
  invoiceNumber: string;
  createdAt: string;
  lines: ReceiptLine[];
  subtotal: number;
  discount: number;
  taxRate: number;
  tax: number;
  total: number;
  paymentMethod?: string;
  paid?: number;
  change?: number;
  cashierName?: string;
  customerName?: string;
  storeName?: string;
  storeAddress?: string;
  storePhone?: string;
  header?: string;
  footer?: string;
  footerAlign?: ReceiptAlign;
  settings?: StoreSettings | null;
}

/**
 * Nilai toggle struk; tanpa settings (belum termuat) semua baris tampil, sama
 * seperti `PosReceiptPaper.vue` di web. Settings dari server selalu lengkap
 * lewat normalizeSettings, jadi field yang hilang tidak lagi dianggap nyala.
 */
export function showSetting(
  settings: StoreSettings | null | undefined,
  key: keyof StoreSettings,
  fallback = true,
): boolean {
  if (!settings) return fallback;
  const value = settings[key] as boolean | undefined;
  return value === undefined ? fallback : value;
}

/** Perataan kaki nota dari settings toko; nilai tak dikenal kembali ke center. */
export function receiptFooterAlign(
  settings: StoreSettings | null | undefined,
): ReceiptAlign {
  const align = (settings?.receipt_footer_align || '').toLowerCase();
  return align === 'left' || align === 'right' ? align : 'center';
}

/** Susunan field struk mengikuti flag di StoreSettings; bila tidak ada, pakai default toko. */
export function buildReceipt(input: ReceiptInput): Receipt {
  const settings = input.settings ?? null;
  const showPayment = showSetting(settings, 'show_payment');
  const showSku = showSetting(settings, 'show_item_sku');
  const showBarcode = showSetting(settings, 'show_item_barcode');

  return {
    invoiceNumber: input.invoiceNumber,
    createdAt: input.createdAt,
    storeName: showSetting(settings, 'show_store_name') ? input.storeName : undefined,
    storeAddress: showSetting(settings, 'show_store_contact') ? input.storeAddress : undefined,
    storePhone: showSetting(settings, 'show_store_contact') ? input.storePhone : undefined,
    cashierName: showSetting(settings, 'show_cashier') ? input.cashierName : undefined,
    customerName: showSetting(settings, 'show_customer') ? input.customerName : undefined,
    header: settings?.receipt_header || undefined,
    footer: settings?.receipt_footer || undefined,
    footerAlign: input.footerAlign ?? receiptFooterAlign(settings),
    lines: input.lines.map((line): ReceiptLine => ({
      ...line,
      skuCode: showSku ? line.skuCode : undefined,
      barcode: showBarcode ? line.barcode : undefined,
    })),
    subtotal: input.subtotal,
    discount: showSetting(settings, 'show_discount') ? input.discount : 0,
    taxRate: input.taxRate,
    tax: showSetting(settings, 'show_tax') ? input.tax : 0,
    total: input.total,
    paymentMethod: showPayment ? input.paymentMethod : undefined,
    paid: showPayment ? input.paid : undefined,
    change: showPayment && showSetting(settings, 'show_change') ? input.change : undefined,
  };
}
