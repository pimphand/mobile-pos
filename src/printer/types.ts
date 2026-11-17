import type { PaperWidthMm } from './escpos';

export type ReceiptAlign = 'left' | 'center' | 'right';

export interface ReceiptLine {
  key: string;
  name: string;
  skuCode?: string;
  barcode?: string;
  quantity: number;
  unitPrice: number;
}

export interface Receipt {
  invoiceNumber: string;
  createdAt: string;
  storeName?: string;
  storeAddress?: string;
  storePhone?: string;
  cashierName?: string;
  customerName?: string;
  header?: string;
  footer?: string;
  footerAlign?: ReceiptAlign;
  lines: ReceiptLine[];
  subtotal: number;
  discount: number;
  taxRate: number;
  tax: number;
  total: number;
  paymentMethod?: string;
  paid?: number;
  change?: number;
}

export interface ReceiptPrinter {
  connect(deviceId: string): Promise<void>;
  print(receipt: Receipt, paperWidthMm?: PaperWidthMm): Promise<void>;
  openCashDrawer(): Promise<void>;
  disconnect(): Promise<void>;
}
