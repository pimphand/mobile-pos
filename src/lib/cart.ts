export interface CartLine {
  /** sku_id bila ada, jika tidak product_id. */
  key: string;
  productId: string;
  skuId?: string;
  name: string;
  skuCode?: string;
  unitPrice: number;
  quantity: number;
  stock: number;
  barcode?: string;
  /** Baris hasil restore hold yang stok/produknya tidak lagi tersedia. */
  unavailable?: boolean;
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  discount: number;
  taxAmount: number;
  total: number;
}

/** Stok katalog tetap utuh; barang di cart mengurangi stok yang bisa ditambahkan. */
export function availableStock(stock: number, key: string, lines: CartLine[]): number {
  const reserved = lines.reduce(
    (sum, line) => sum + (line.key === key ? line.quantity : 0),
    0,
  );
  return Math.max(0, stock - reserved);
}

/** R12: baris SKU yang sama digabung saat restore, qty dibatasi stok baris. */
export function mergeCartLines(lines: CartLine[]): CartLine[] {
  const merged = new Map<string, CartLine>();

  for (const line of lines) {
    const existing = merged.get(line.key);
    if (!existing) {
      merged.set(line.key, { ...line });
      continue;
    }

    const stock = Math.min(existing.stock, line.stock);
    merged.set(line.key, {
      ...existing,
      quantity:
        stock > 0
          ? Math.min(existing.quantity + line.quantity, stock)
          : existing.quantity + line.quantity,
      stock,
      unavailable: Boolean(existing.unavailable || line.unavailable),
    });
  }

  return Array.from(merged.values());
}

/**
 * Diskon nominal dipotong sebelum pajak (sama seperti backend); pajak dibulatkan
 * ke rupiah utuh.
 */
export function calculateTotals(
  lines: CartLine[],
  taxRate: number,
  discount = 0,
): CartTotals {
  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const appliedDiscount = Math.min(Math.max(discount, 0), subtotal);
  const taxable = subtotal - appliedDiscount;
  const taxAmount = Math.round(taxable * (taxRate / 100));

  return {
    itemCount,
    subtotal,
    discount: appliedDiscount,
    taxAmount,
    total: taxable + taxAmount,
  };
}
