import { ScrollView, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { useI18n } from '@/i18n';
import { buildReceipt } from '@/lib/receipt';
import { isOfflineInvoice } from '@/lib/offline';
import { formatIDR } from '@/lib/utils';
import { usePrinterStore } from '@/stores/printer';
import type { ReceiptLine } from '@/printer/types';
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

interface ReceiptDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  receipt: ReceiptData | null;
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text variant={strong ? 'default' : 'muted'} className={strong ? 'font-semibold' : undefined}>
        {label}
      </Text>
      <Text className={strong ? 'text-base font-semibold' : 'text-sm'}>{value}</Text>
    </View>
  );
}

export function ReceiptDialog({ open, onOpenChange, receipt }: ReceiptDialogProps) {
  const { t, locale } = useI18n();
  const status = usePrinterStore((state) => state.status);
  const error = usePrinterStore((state) => state.error);
  const print = usePrinterStore((state) => state.print);
  const printing = status === 'PRINTING';

  async function handlePrint(): Promise<void> {
    if (!receipt) return;

    const ok = await print(
      buildReceipt({
        invoiceNumber: receipt.sale.invoice_number,
        createdAt: receipt.sale.created_at,
        lines: receipt.lines.map(
          (line): ReceiptLine => ({
            key: line.key,
            name: line.name,
            skuCode: line.skuCode,
            barcode: line.barcode,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
          }),
        ),
        subtotal: receipt.sale.subtotal,
        discount: receipt.discount,
        taxRate: receipt.taxRate,
        tax: receipt.sale.tax,
        total: receipt.sale.grand_total,
        paymentMethod: t('pay.methodCash'),
        paid: receipt.cashReceived,
        change: receipt.change,
        cashierName: receipt.cashierName ?? receipt.sale.cashier_name ?? undefined,
        customerName: receipt.customerName ?? receipt.sale.customer_name ?? undefined,
        storeName: receipt.storeName,
        header: receipt.settings?.receipt_header ?? undefined,
        footer: receipt.settings?.receipt_footer ?? undefined,
        settings: receipt.settings,
      }),
    );

    if (ok) onOpenChange(false);
  }

  if (!receipt) {
    return (
      <Dialog open={false} onOpenChange={onOpenChange} title={t('receipt.title')} />
    );
  }

  const { sale, settings } = receipt;
  const createdAt = new Date(sale.created_at).toLocaleString(
    locale === 'id' ? 'id-ID' : 'en-US',
    { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' },
  );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('receipt.title')}
      footer={
        <View className="flex-row justify-end gap-2">
          <Button size="sm" variant="outline" onPress={() => onOpenChange(false)}>
            {t('receipt.done')}
          </Button>
          <Button size="sm" disabled={printing} onPress={() => void handlePrint()}>
            {printing ? t('receipt.printing') : t('receipt.print')}
          </Button>
        </View>
      }
    >
      <ScrollView className="max-h-[60vh]" contentContainerClassName="gap-1">
        {error ? <Text className="text-sm text-destructive">{t('receipt.printFailed')}</Text> : null}
        {settings?.show_store_name !== false && receipt.storeName ? (
          <Text className="text-center text-base font-semibold">{receipt.storeName}</Text>
        ) : null}
        {settings?.receipt_header ? (
          <Text variant="muted" className="text-center">
            {settings.receipt_header}
          </Text>
        ) : null}

        <Separator className="my-2" />

        <Row label={t('receipt.invoice')} value={sale.invoice_number} />
        {isOfflineInvoice(sale.invoice_number) ? (
          <Text className="text-sm text-destructive">{t('receipt.offline')}</Text>
        ) : null}
        <Row label={t('receipt.date')} value={createdAt} />
        {settings?.show_cashier !== false && (receipt.cashierName || sale.cashier_name) ? (
          <Row
            label={t('receipt.cashier')}
            value={receipt.cashierName ?? sale.cashier_name ?? '—'}
          />
        ) : null}
        {settings?.show_customer !== false && receipt.customerName ? (
          <Row label={t('receipt.customer')} value={receipt.customerName} />
        ) : null}

        <Separator className="my-2" />

        {receipt.lines.map((line) => (
          <View key={line.key} className="flex-row justify-between gap-2">
            <View className="flex-1">
              <Text className="text-sm">{line.name}</Text>
              <Text variant="muted">
                {line.quantity} × {formatIDR(line.unitPrice)}
              </Text>
            </View>
            <Text className="text-sm">{formatIDR(line.unitPrice * line.quantity)}</Text>
          </View>
        ))}

        <Separator className="my-2" />

        <Row label={t('receipt.subtotal')} value={formatIDR(sale.subtotal)} />
        {settings?.show_discount !== false && receipt.discount > 0 ? (
          <Row label={t('receipt.discount')} value={`−${formatIDR(receipt.discount)}`} />
        ) : null}
        {settings?.show_tax !== false && sale.tax > 0 ? (
          <Row label={`${t('receipt.tax')} (${receipt.taxRate}%)`} value={formatIDR(sale.tax)} />
        ) : null}
        <Row label={t('receipt.total')} value={formatIDR(sale.grand_total)} strong />
        {settings?.show_payment !== false ? (
          <Row label={t('receipt.paid')} value={`${t('pay.methodCash')} · ${formatIDR(receipt.cashReceived)}`} />
        ) : null}
        {settings?.show_change !== false ? (
          <Row label={t('receipt.change')} value={formatIDR(receipt.change)} />
        ) : null}

        {settings?.receipt_footer ? (
          <>
            <Separator className="my-2" />
            <Text variant="muted" className="text-center">
              {settings.receipt_footer}
            </Text>
          </>
        ) : null}
      </ScrollView>
    </Dialog>
  );
}
