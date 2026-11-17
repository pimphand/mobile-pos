import type { Receipt, ReceiptLine } from '@/printer/types';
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
  footerAlign?: 'left' | 'center' | 'right';
  settings?: StoreSettings | null;
}

function show(
  settings: StoreSettings | null | undefined,
  key: keyof StoreSettings,
  fallback: boolean,
): boolean {
  if (!settings) return fallback;
  const value = settings[key] as boolean | undefined;
  return value === undefined ? fallback : value;
}

/** Susunan field struk mengikuti flag di StoreSettings; bila tidak ada, pakai default toko. */
export function buildReceipt(input: ReceiptInput): Receipt {
  const settings = input.settings ?? null;

  return {
    invoiceNumber: input.invoiceNumber,
    createdAt: input.createdAt,
    storeName: show(settings, 'show_store_name', true) ? input.storeName : undefined,
    storeAddress: show(settings, 'show_store_contact', true) ? input.storeAddress : undefined,
    storePhone: show(settings, 'show_store_contact', true) ? input.storePhone : undefined,
    cashierName: show(settings, 'show_cashier', true) ? input.cashierName : undefined,
    customerName: show(settings, 'show_customer', true) ? input.customerName : undefined,
    header: settings?.receipt_header || undefined,
    footer: settings?.receipt_footer || undefined,
    footerAlign: input.footerAlign ?? 'center',
    lines: input.lines,
    subtotal: input.subtotal,
    discount: input.discount,
    taxRate: input.taxRate,
    tax: input.tax,
    total: input.total,
    paymentMethod: input.paymentMethod,
    paid: input.paid,
    change: input.change,
  };
}
