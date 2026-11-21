import type {
  CreateSaleRequest,
  ListSalesResponse,
  LowStockProduct,
  Sale,
  SaleDetail,
  SaleItem,
  SalePayment,
} from '@/types';
import { http } from './client';

function num(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function str(value: unknown): string {
  return value == null ? '' : String(value);
}

function optional(value: unknown): string | undefined {
  const text = str(value);
  return text ? text : undefined;
}

function normalizeSale(raw: Record<string, unknown>): Sale {
  return {
    id: str(raw.id),
    invoice_number: str(raw.invoice_number),
    store_id: optional(raw.store_id),
    store_name: optional(raw.store_name),
    cashier_id: optional(raw.cashier_id),
    cashier_name: optional(raw.cashier_name),
    customer_id: optional(raw.customer_id),
    customer_name: optional(raw.customer_name),
    subtotal: num(raw.subtotal),
    discount: num(raw.discount),
    tax: num(raw.tax),
    grand_total: num(raw.grand_total),
    status: str(raw.status) || 'PENDING',
    item_count: raw.item_count === undefined ? undefined : num(raw.item_count),
    created_at: str(raw.created_at),
    updated_at: optional(raw.updated_at),
    notes: optional(raw.notes),
  };
}

function normalizeItem(raw: Record<string, unknown>): SaleItem {
  return {
    id: str(raw.id),
    sale_id: str(raw.sale_id),
    product_id: str(raw.product_id),
    product_name: optional(raw.product_name),
    sku_id: optional(raw.sku_id),
    sku_code: optional(raw.sku_code),
    quantity: num(raw.quantity),
    unit_price: num(raw.unit_price),
    discount: num(raw.discount),
    subtotal: num(raw.subtotal),
    created_at: optional(raw.created_at),
  };
}

function normalizePayment(raw: Record<string, unknown>): SalePayment {
  return {
    id: str(raw.id),
    sale_id: str(raw.sale_id),
    payment_method: str(raw.payment_method) || 'OTHER',
    amount: num(raw.amount),
    reference: optional(raw.reference),
    paid_at: optional(raw.paid_at),
  };
}

function normalizeDetail(data: Record<string, unknown>): SaleDetail {
  const saleRaw = (data.sale ?? {}) as Record<string, unknown>;
  return {
    sale: normalizeSale(saleRaw),
    items: Array.isArray(data.items)
      ? (data.items as Record<string, unknown>[]).map(normalizeItem)
      : [],
    payments: Array.isArray(data.payments)
      ? (data.payments as Record<string, unknown>[]).map(normalizePayment)
      : [],
    amount_paid: num(data.amount_paid),
    change: num(data.change),
  };
}

function normalizeSaleEnvelope(data: Record<string, unknown>): Sale {
  const raw = (data.sale ?? data) as Record<string, unknown>;
  return normalizeSale(raw);
}

export async function createSale(input: CreateSaleRequest): Promise<Sale> {
  const { checkout_id, shift_id, ...body } = input;
  const { data } = await http.post<Record<string, unknown>>('/v1/sales', body, {
    headers: { 'Idempotency-Key': checkout_id, 'X-Cashier-Shift-Id': shift_id },
  });
  const detail = normalizeDetail(data);
  return detail.sale;
}

export interface ListSalesParams {
  store_id?: string;
  cashier_id?: string;
  customer_id?: string;
  status?: string;
  start_date?: string;
  end_date?: string;
  page?: number;
  per_page?: number;
}

export async function listSales(params: ListSalesParams = {}): Promise<ListSalesResponse> {
  const { data } = await http.get<Record<string, unknown>>('/v1/sales', {
    params: { page: 1, per_page: 20, ...params },
  });

  return {
    sales: Array.isArray(data.sales)
      ? (data.sales as Record<string, unknown>[]).map(normalizeSale)
      : [],
    total_count: num(data.total_count),
    page: num(data.page) || 1,
    per_page: num(data.per_page) || 20,
  };
}

export async function getSale(id: string): Promise<SaleDetail> {
  const { data } = await http.get<Record<string, unknown>>(`/v1/sales/${encodeURIComponent(id)}`);
  return normalizeDetail(data);
}

export async function cancelSale(id: string, reason?: string): Promise<Sale> {
  const { data } = await http.post<Record<string, unknown>>(
    `/v1/sales/${encodeURIComponent(id)}/cancel`,
    { reason: reason?.trim() || undefined },
  );
  return normalizeSaleEnvelope(data);
}

export async function refundSale(id: string, reason?: string): Promise<Sale> {
  const { data } = await http.post<Record<string, unknown>>(
    `/v1/sales/${encodeURIComponent(id)}/refund`,
    { reason: reason?.trim() || undefined },
  );
  return normalizeSaleEnvelope(data);
}

export async function listLowStock(storeId: string): Promise<LowStockProduct[]> {
  const { data } = await http.get<Record<string, unknown>>('/v1/inventory/low-stock', {
    params: { store_id: storeId, page: 1, per_page: 20 },
  });

  const products = Array.isArray(data.products)
    ? (data.products as Record<string, unknown>[])
    : [];

  return products.map((raw) => ({
    product_id: str(raw.product_id),
    product_name: str(raw.product_name),
    category_name: optional(raw.category_name),
    total_stock: num(raw.total_stock),
    minimum_stock: num(raw.minimum_stock),
    deficit: raw.deficit === undefined ? undefined : num(raw.deficit),
  }));
}
