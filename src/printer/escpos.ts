import type { Receipt, ReceiptAlign } from './types';
import { formatReceiptDate, formatIDR } from '@/lib/utils';

export type PaperWidthMm = 58 | 80;

export const DEFAULT_PAPER_WIDTH_MM: PaperWidthMm = 80;

export interface EscPosOptions {
  paperWidthMm?: PaperWidthMm;
}

/** Lebar kertas 58 mm ≈ 32 karakter dan 80 mm ≈ 48 karakter pada font A. */
export function charsPerLine(paperWidthMm: PaperWidthMm = DEFAULT_PAPER_WIDTH_MM): number {
  return paperWidthMm === 58 ? 32 : 48;
}

const COMMAND_INIT = [0x1b, 0x40];
const COMMAND_BOLD_ON = [0x1b, 0x45, 0x01];
const COMMAND_BOLD_OFF = [0x1b, 0x45, 0x00];
const COMMAND_LINE_FEED = 0x0a;
const COMMAND_DRAWER = [0x1b, 0x64, 0x00];
const COMMAND_CUT = [0x1d, 0x56];

function utf8Bytes(text: string): number[] {
  return Array.from(new TextEncoder().encode(text));
}

function padLine(raw: string, maxChars: number, align: ReceiptAlign): string {
  const line = raw.replace(/\r\n?/g, '');
  const padding = Math.max(0, maxChars - line.length);

  if (align === 'right') return `${line}${' '.repeat(padding)}`;
  if (align === 'center') {
    const leftPad = Math.floor(padding / 2);
    return `${' '.repeat(leftPad)}${line}${' '.repeat(padding - leftPad)}`;
  }
  return line;
}

export function encodeReceipt(receipt: Receipt, options: EscPosOptions = {}): number[] {
  const paperWidthMm = options.paperWidthMm ?? DEFAULT_PAPER_WIDTH_MM;
  const maxChars = charsPerLine(paperWidthMm);
  const bytes: number[] = [...COMMAND_INIT];

  const emit = (text: string | undefined, align: ReceiptAlign = 'left', bold = false): void => {
    const content = text ?? '';
    const rawLines = content.split(/\r\n|\r|\n/);

    for (const raw of rawLines) {
      if (raw.length === 0) {
        bytes.push(COMMAND_LINE_FEED);
        continue;
      }
      if (bold) bytes.push(...COMMAND_BOLD_ON);
      bytes.push(...utf8Bytes(padLine(raw, maxChars, align)));
      if (bold) bytes.push(...COMMAND_BOLD_OFF);
      bytes.push(COMMAND_LINE_FEED);
    }
  };

  if (receipt.storeName) emit(receipt.storeName.toUpperCase(), 'center');
  if (receipt.storeAddress) emit(receipt.storeAddress, 'center');
  if (receipt.storePhone) emit(`Telp: ${receipt.storePhone}`, 'center');
  if (receipt.header) emit(receipt.header, 'center');
  emit('', 'center');

  emit(`Invoice: ${receipt.invoiceNumber}`, 'left');
  if (receipt.createdAt) emit(formatReceiptDate(receipt.createdAt), 'left');
  if (receipt.cashierName) emit(`Kasir: ${receipt.cashierName}`, 'left');
  if (receipt.customerName) emit(`Customer: ${receipt.customerName}`, 'left');
  emit('', 'left');

  for (const line of receipt.lines) {
    emit(line.name, 'left');
    if (line.skuCode) emit(line.skuCode, 'left');
    if (line.barcode) emit(line.barcode, 'left');
    if (line.quantity > 0) emit(`${line.quantity} x ${formatIDR(line.unitPrice)}`, 'right');
    emit(formatIDR(line.quantity * line.unitPrice), 'right', true);
    emit('', 'left');
  }

  emit('', 'left');
  emit(`Subtotal: ${formatIDR(receipt.subtotal)}`, 'left');
  if (receipt.discount > 0) emit(`Diskon: ${formatIDR(receipt.discount)}`, 'left');
  if (receipt.tax > 0) {
    const rate = receipt.taxRate ? ` (${receipt.taxRate}%)` : '';
    emit(`Pajak${rate}: ${formatIDR(receipt.tax)}`, 'left');
  }
  emit(`Total: ${formatIDR(receipt.total)}`, 'left');
  emit('', 'left');
  if (receipt.paid !== undefined) {
    emit(`${receipt.paymentMethod ?? 'Dibayar'}: ${formatIDR(receipt.paid)}`, 'left');
  }
  if (receipt.change) emit(`Kembalian: ${formatIDR(receipt.change)}`, 'left');
  emit('', 'left');
  if (receipt.footer) emit(receipt.footer, receipt.footerAlign ?? 'center');

  bytes.push(...COMMAND_CUT);
  return bytes;
}

export function encodeDrawerCommand(): number[] {
  return [...COMMAND_DRAWER];
}
