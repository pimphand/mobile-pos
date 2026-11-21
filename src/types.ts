export interface ProductSKU {
  id: string;
  product_id: string;
  sku: string;
  barcode?: string;
  variant?: string;
  color?: string;
  size?: string;
  unit?: string;
  selling_price: number;
  stock: number;
  is_active: boolean;
}

export interface Product {
  id: string;
  name: string;
  category_name?: string;
  selling_price: number;
  stock: number;
  is_active: boolean;
  skus?: ProductSKU[];
}

export interface Customer {
  id: string;
  code?: string;
  name: string;
  email?: string;
  phone?: string;
  is_active?: boolean;
}

export interface CashierShift {
  id: string;
  user_id: string;
  user_name?: string;
  store_id: string;
  opening_cash: number;
  status: string;
  opened_at: string;
  closed_at?: string;
  cash_sales?: number;
  cash_refund?: number;
  expected_cash?: number;
  actual_cash?: number;
  cash_difference?: number;
}

export interface ShiftSummary {
  shift_id: string;
  cashier_name: string;
  store_name: string;
  opening_cash: number;
  cash_sales: number;
  cash_refund: number;
  expected_cash: number;
  actual_cash: number;
  cash_difference: number;
  total_transactions: number;
  total_sales_amount: number;
  /** Total penjualan per metode bayar, mis. { CASH: 50000, QRIS: 20000 }. */
  revenue_by_method: Record<string, number>;
  status: string;
  opened_at: string;
  closed_at: string;
}

export interface StoreSettings {
  tax_rate: number;
  receipt_header: string;
  receipt_footer: string;
  /** Perataan kaki nota: 'left' | 'center' | 'right' (kosong = center). */
  receipt_footer_align: string;
  show_store_name: boolean;
  show_store_contact: boolean;
  show_cashier: boolean;
  show_customer: boolean;
  show_item_sku: boolean;
  show_item_barcode: boolean;
  show_discount: boolean;
  show_tax: boolean;
  show_payment: boolean;
  show_change: boolean;
}

export interface StoreInfo {
  name: string;
  address: string;
  phone: string;
}

export interface Sale {
  id: string;
  invoice_number: string;
  store_id?: string;
  store_name?: string;
  cashier_id?: string;
  cashier_name?: string;
  customer_id?: string;
  customer_name?: string;
  subtotal: number;
  discount: number;
  tax: number;
  grand_total: number;
  status: string;
  item_count?: number;
  created_at: string;
  updated_at?: string;
  notes?: string;
}

export interface SaleItem {
  id: string;
  sale_id: string;
  product_id: string;
  product_name?: string;
  sku_id?: string;
  sku_code?: string;
  quantity: number;
  unit_price: number;
  discount: number;
  subtotal: number;
  created_at?: string;
}

export interface SalePayment {
  id: string;
  sale_id: string;
  payment_method: string;
  amount: number;
  reference?: string;
  paid_at?: string;
}

export interface SaleDetail {
  sale: Sale;
  items: SaleItem[];
  payments: SalePayment[];
  amount_paid: number;
  change: number;
}

export interface ListSalesResponse {
  sales: Sale[];
  total_count: number;
  page: number;
  per_page: number;
}

export interface LowStockProduct {
  product_id: string;
  product_name: string;
  category_name?: string;
  total_stock: number;
  minimum_stock: number;
  deficit?: number;
}

export interface OfflineSaleItem {
  name: string;
  sku_code: string;
  quantity: number;
  unit_price: number;
}

export interface OfflineSaleTotals {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paid: number;
}

export interface SaleItemInput {
  product_id: string;
  sku_id?: string;
  quantity: number;
  unit_price: number;
  discount?: number;
}

export interface CreateSaleRequest {
  store_id: string;
  checkout_id?: string;
  shift_id?: string;
  items: SaleItemInput[];
  tax_rate: number;
  payment_method: string;
  amount_paid: number;
  customer_id?: string;
  customer_name?: string;
  discount?: number;
  notes?: string;
}
