import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { EmptyState, PageHeader, Screen } from '@/components/layout/screen';
import { cancelSale, getSale, refundSale } from '@/api/sales';
import { getSettings } from '@/api/settings';
import { toApiError, type ApiError } from '@/api/errors';
import { useI18n } from '@/i18n';
import { buildReceipt } from '@/lib/receipt';
import { can } from '@/lib/rbac';
import { formatIDR } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth';
import { useConnectivityStore } from '@/stores/connectivity';
import { usePrinterStore } from '@/stores/printer';
import type { SaleDetail, StoreInfo, StoreSettings } from '@/types';

type Action = 'refund' | 'cancel' | 'print';

export default function SaleDetailScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const user = useAuthStore((state) => state.user);
  const offline = useConnectivityStore((state) => state.offline);
  const print = usePrinterStore((state) => state.print);

  const [detail, setDetail] = useState<SaleDetail | null>(null);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [storeInfo, setStoreInfo] = useState<StoreInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) {
      setError({ code: 'INVALID_ARGUMENT', message: 'Missing sale id' });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setDetail(await getSale(id));
      const settingsResult = await getSettings().catch(() => ({
        settings: null,
        storeInfo: null,
      }));
      setSettings(settingsResult.settings);
      setStoreInfo(settingsResult.storeInfo);
    } catch (cause) {
      setError(toApiError(cause));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function runAction() {
    if (!action || !id || actionBusy) return;

    setActionBusy(true);
    setActionError(null);
    setNotice(null);

    try {
      const updated =
        action === 'refund' ? await refundSale(id) : await cancelSale(id);
      setDetail((current) => (current ? { ...current, sale: updated } : current));
      setNotice(
        action === 'refund' ? t('sales.refundSuccess') : t('sales.cancelSuccess'),
      );
    } catch (cause) {
      const apiError = toApiError(cause);
      setActionError(
        apiError.code === 'PERMISSION_DENIED'
          ? t('sales.permissionDenied')
          : apiError.code === 'UNAVAILABLE'
            ? t('pay.errorNetwork')
            : t('sales.actionError'),
      );
    } finally {
      setActionBusy(false);
      setAction(null);
    }
  }

  async function runPrint(): Promise<void> {
    const saleToPrint = detail?.sale;
    const detailToPrint = detail;
    if (!saleToPrint || !detailToPrint) return;

    const ok = await print(
      buildReceipt({
        invoiceNumber: saleToPrint.invoice_number,
        createdAt: saleToPrint.created_at,
        lines: detailToPrint.items.map((item) => ({
          key: item.id,
          name: item.product_name ?? item.product_id,
          skuCode: item.sku_code,
          quantity: item.quantity,
          unitPrice: item.unit_price,
        })),
        subtotal: saleToPrint.subtotal,
        discount: saleToPrint.discount,
        taxRate: settings?.tax_rate ?? 0,
        tax: saleToPrint.tax,
        total: saleToPrint.grand_total,
        // Kode mentah (CASH/CARD/…) tidak pernah dicetak: struk memakai label
        // yang sama dengan web, dan jatuh ke "Dibayar" bila labelnya tak dikenal.
        paymentMethod:
          detailToPrint.payments[0]?.payment_method === 'CASH'
            ? t('pay.methodCash')
            : undefined,
        paid: detailToPrint.amount_paid,
        change: detailToPrint.change,
        cashierName: saleToPrint.cashier_name ?? undefined,
        customerName: saleToPrint.customer_name ?? undefined,
        storeName: storeInfo?.name,
        storeAddress: storeInfo?.address,
        storePhone: storeInfo?.phone,
        header: settings?.receipt_header ?? undefined,
        footer: settings?.receipt_footer ?? undefined,
        settings,
      }),
    );

    if (ok) setAction(null);
  }

  function formatDate(value: string): string {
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

  const sale = detail?.sale;
  const canRefund = can(user, 'sales.refund');
  const canCancel = can(user, 'sales.cancel');
  const canAct = sale?.status === 'PAID' && !offline;
  const denied = error?.code === 'PERMISSION_DENIED';
  const offlineRef =
    sale?.notes?.startsWith('OFFLINE:') ? sale.notes.slice('OFFLINE:'.length) : null;

  return (
    <Screen>
      <PageHeader
        title={t('sales.detailTitle')}
        subtitle={sale?.invoice_number}
        right={
          <Button icon="arrow-left" variant="outline" size="sm" onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/sales');
          }}>
            {t('common.back')}
          </Button>
        }
      />

      {loading && !detail ? (
        <View className="items-center py-8">
          <ActivityIndicator />
        </View>
      ) : null}

      {!loading && !detail ? (
        <EmptyState
          title={denied ? t('sales.readDenied') : t('sales.detailError')}
          body={
            denied
              ? t('sales.readDeniedBody')
              : error?.code === 'UNAVAILABLE'
                ? t('pay.errorNetwork')
                : t('pay.errorGeneric')
          }
          action={
            denied ? undefined : (
              <Button icon="refresh-cw" size="sm" onPress={() => void load()}>
                {t('common.retry')}
              </Button>
            )
          }
        />
      ) : null}

      {sale && detail ? (
        <>
          <Card>
            <CardContent>
              <View className="flex-row items-start justify-between gap-2">
                <View className="flex-1 gap-1">
                  <Text className="font-semibold">{sale.invoice_number}</Text>
                  <Text variant="muted">{formatDate(sale.created_at)}</Text>
                </View>
                <Badge
                  variant={
                    sale.status === 'PAID'
                      ? 'secondary'
                      : sale.status === 'CANCELLED'
                        ? 'destructive'
                        : 'outline'
                  }
                >
                  {sale.status === 'PAID'
                    ? t('sales.status.PAID')
                    : sale.status === 'REFUNDED'
                      ? t('sales.status.REFUNDED')
                      : sale.status === 'CANCELLED'
                        ? t('sales.status.CANCELLED')
                        : sale.status}
                </Badge>
              </View>
              <Separator />
              <View className="flex-row justify-between gap-3">
                <Text variant="muted">{t('sales.cashier')}</Text>
                <Text className="shrink text-right">
                  {sale.cashier_name || t('sales.walkIn')}
                </Text>
              </View>
              <View className="flex-row justify-between gap-3">
                <Text variant="muted">{t('sales.customer')}</Text>
                <Text className="shrink text-right">
                  {sale.customer_name || t('sales.walkIn')}
                </Text>
              </View>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Text variant="subtitle">{t('sales.items')}</Text>
              {detail.items.map((item) => (
                <View
                  key={item.id}
                  className="gap-0.5 border-b border-border pb-2"
                >
                  <View className="flex-row justify-between gap-2">
                    <Text className="flex-1 text-sm">
                      {item.product_name || item.product_id}
                    </Text>
                    <Text className="text-sm">{formatIDR(item.subtotal)}</Text>
                  </View>
                  <Text variant="muted">
                    {item.sku_code ? `${item.sku_code} · ` : ''}
                    {item.quantity} × {formatIDR(item.unit_price)}
                  </Text>
                </View>
              ))}
              <Separator />
              <View className="flex-row justify-between">
                <Text variant="muted">{t('receipt.subtotal')}</Text>
                <Text>{formatIDR(sale.subtotal)}</Text>
              </View>
              {sale.discount > 0 ? (
                <View className="flex-row justify-between">
                  <Text variant="muted">{t('receipt.discount')}</Text>
                  <Text>−{formatIDR(sale.discount)}</Text>
                </View>
              ) : null}
              <View className="flex-row justify-between">
                <Text variant="muted">{t('receipt.tax')}</Text>
                <Text>{formatIDR(sale.tax)}</Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="font-semibold">{t('receipt.total')}</Text>
                <Text className="font-semibold">{formatIDR(sale.grand_total)}</Text>
              </View>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Text variant="subtitle">{t('sales.payment')}</Text>
              <View className="flex-row justify-between">
                <Text variant="muted">{t('sales.paid')}</Text>
                <Text>{formatIDR(detail.amount_paid)}</Text>
              </View>
              <View className="flex-row justify-between">
                <Text variant="muted">{t('sales.change')}</Text>
                <Text>{formatIDR(detail.change)}</Text>
              </View>
              {detail.payments.map((payment) => (
                <View key={payment.id} className="flex-row justify-between">
                  <Text variant="muted">{payment.payment_method}</Text>
                  <Text>{formatIDR(payment.amount)}</Text>
                </View>
              ))}
            </CardContent>
          </Card>

          {sale.notes ? (
            <Card>
              <CardContent>
                <Text variant="muted">
                  {offlineRef ? t('sales.offlineRef') : t('sales.notes')}
                </Text>
                <Text className={offlineRef ? 'font-mono text-sm' : undefined}>
                  {offlineRef ?? sale.notes}
                </Text>
              </CardContent>
            </Card>
          ) : null}

          {notice ? <Text className="text-sm">{notice}</Text> : null}
          {actionError ? (
            <Text className="text-sm text-destructive">{actionError}</Text>
          ) : null}
          {offline && sale.status === 'PAID' && (canRefund || canCancel) ? (
            <Text className="text-sm text-destructive">{t('sales.offlineAction')}</Text>
          ) : null}

          {sale.status === 'PAID' && (canRefund || canCancel) ? (
            <View className="flex-row gap-2">
              {canRefund ? (
                <Button
                  icon="corner-up-left"
                  variant="destructive"
                  size="sm"
                  className="flex-1"
                  disabled={!canAct || actionBusy}
                  onPress={() => setAction('refund')}
                >
                  {t('sales.refund')}
                </Button>
              ) : null}
              {canCancel ? (
                <Button
                  icon="x-circle"
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  disabled={!canAct || actionBusy}
                  onPress={() => setAction('cancel')}
                >
                  {t('sales.cancel')}
                </Button>
              ) : null}
            </View>
          ) : null}

          {sale?.status === 'PAID' ? (
            <Button
              icon="printer"
              variant="outline"
              size="sm"
              className="flex-1"
              disabled={actionBusy}
              onPress={() => setAction('print')}
            >
              {t('sales.print')}
            </Button>
          ) : null}
        </>
      ) : null}

      <AlertDialog
        open={action !== null}
        onOpenChange={(open) => {
          if (!open) setAction(null);
        }}
        title={
          action === 'refund'
            ? t('sales.refundTitle')
            : action === 'cancel'
              ? t('sales.cancelTitle')
              : t('sales.printTitle')
        }
        description={
          action === 'refund'
            ? t('sales.refundBody')
            : action === 'cancel'
              ? t('sales.cancelBody')
              : t('sales.printBody')
        }
        confirmLabel={
          action === 'refund'
            ? t('sales.refund')
            : action === 'cancel'
              ? t('sales.cancel')
              : t('sales.print')
        }
        cancelLabel={t('common.cancel')}
        destructive={action === 'refund'}
        onConfirm={() => {
          if (action === 'print') void runPrint();
          else void runAction();
        }}
      />
    </Screen>
  );
}
