import { randomUUID } from 'expo-crypto';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { InfoRow } from '@/components/layout/screen';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { createSale } from '@/api/sales';
import { toApiError, type ApiError } from '@/api/errors';
import { useI18n } from '@/i18n';
import type { CartLine, CartTotals } from '@/lib/cart';
import {
  offlineInvoice,
  snapshotOfflineItems,
  type OfflineSaleRecord,
} from '@/lib/offline';
import { formatIDR } from '@/lib/utils';
import { loadCatalog, reduceCachedStock } from '@/storage/cache';
import {
  enqueueSaleRecord,
  hasUnresolvedCheckout,
  markQueueFailed,
  markQueuePending,
  removeQueueEntry,
} from '@/storage/db';
import { useAuthStore } from '@/stores/auth';
import { useCartStore } from '@/stores/cart';
import { useShiftStore } from '@/stores/shift';
import { useSyncStore } from '@/stores/sync';
import type { CreateSaleRequest, Customer, Sale } from '@/types';

export interface PaymentResult {
  sale: Sale;
  cashReceived: number;
  change: number;
}

interface PaymentSheetProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  lines: CartLine[];
  totals: CartTotals;
  taxRate: number;
  customer: Customer | null;
  onSuccess(result: PaymentResult): void;
}

export function PaymentSheet({
  open,
  onOpenChange,
  lines,
  totals,
  taxRate,
  customer,
  onSuccess,
}: PaymentSheetProps) {
  const { t } = useI18n();
  const user = useAuthStore((state) => state.user);
  const storeId = user?.store_id;
  const shift = useShiftStore((state) => state.shift);
  const refreshShift = useShiftStore((state) => state.refresh);
  const [draft, setDraft] = useState<{ total: number; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [offlineError, setOfflineError] = useState<string | null>(null);

  // Nilai awal selalu total terbaru; ketikan pengguna disimpan per total.
  const receivedText = draft && draft.total === totals.total ? draft.text : String(totals.total);
  const received = Number(receivedText) || 0;
  const change = received - totals.total;

  const suggestions = useMemo(() => {
    const values = [
      totals.total,
      50_000,
      100_000,
      Math.ceil(totals.total / 10_000) * 10_000,
    ].filter((value) => value >= totals.total && value > 0);

    return Array.from(new Set(values));
  }, [totals.total]);

  const hasUnavailable = lines.some((line) => line.unavailable);
  const shiftOpen = shift?.status === 'OPEN';
  const canSubmit =
    shiftOpen && received >= totals.total && totals.total > 0 && !submitting && !hasUnavailable;

  function createQueueRecord(
    payload: CreateSaleRequest,
    cashier: NonNullable<typeof user>,
    localId: string,
  ): OfflineSaleRecord {
    const createdAt = new Date().toISOString();
    return {
      id: localId,
      store_id: cashier.store_id,
      user_id: cashier.id,
      username: cashier.username,
      created_at: createdAt,
      payload: { ...payload, checkout_id: localId },
      items: snapshotOfflineItems(lines),
      totals: {
        subtotal: totals.subtotal,
        discount: totals.discount,
        tax: totals.taxAmount,
        total: totals.total,
        paid: received,
      },
      customer_name: customer?.name ?? '',
      payment_method: 'CASH',
      tax_rate: taxRate,
      status: 'syncing',
      attempts: 0,
    };

  }

  async function confirmOfflinePayment(record: OfflineSaleRecord): Promise<boolean> {
    const { id: localId, created_at: createdAt } = record;
    if (!user?.store_id || useAuthStore.getState().user !== user) return false;

    const cachedProducts = await loadCatalog(user.store_id).catch(() => null);
    if (!cachedProducts) {
      setOfflineError(t('pay.offlineError'));
      return false;
    }
    if (cachedProducts.length === 0) {
      setOfflineError(t('pay.offlineNoCache'));
      return false;
    }

    try {
      await markQueuePending(localId, 'Network unavailable');
    } catch {
      setOfflineError(t('pay.offlineError'));
      return false;
    }

    await reduceCachedStock(user.store_id, lines).catch(() => undefined);

    const sale: Sale = {
      id: localId,
      invoice_number: offlineInvoice(localId),
      store_id: user.store_id,
      cashier_id: user.id,
      cashier_name: user.full_name,
      customer_id: customer?.id,
      customer_name: customer?.name,
      subtotal: totals.subtotal,
      discount: totals.discount,
      tax: totals.taxAmount,
      grand_total: totals.total,
      status: 'PENDING',
      item_count: totals.itemCount,
      created_at: createdAt,
    };

    if (useAuthStore.getState().user === user) {
      onSuccess({ sale, cashReceived: received, change });
    }
    return true;
  }

  // Reset sesi bayar saat sheet ditutup, bukan lewat effect.
  function handleOpenChange(next: boolean) {
    if (!next) {
      setDraft(null);
      setError(null);
      setOfflineError(null);
    }
    onOpenChange(next);
  }

  async function submit() {
    if (!canSubmit || !storeId || !user || useAuthStore.getState().user !== user) return;
    const current = useShiftStore.getState();
    const activeShift = current.shift;
    if (
      current.saving || current.checkoutInProgress || activeShift?.status !== 'OPEN' ||
      activeShift.user_id !== user?.id || activeShift.store_id !== storeId
    ) return;

    useShiftStore.setState({ checkoutInProgress: true });
    setSubmitting(true);
    setError(null);
    setOfflineError(null);

    const payload: CreateSaleRequest = {
      store_id: storeId,
      shift_id: activeShift.id,
      items: lines.map((line) => ({
        product_id: line.productId,
        sku_id: line.skuId,
        quantity: line.quantity,
        unit_price: line.unitPrice,
      })),
      tax_rate: taxRate,
      discount: totals.discount,
      customer_id: customer?.id,
      customer_name: customer?.name,
      payment_method: 'CASH',
      // Q8: backend belum aman untuk amount_paid > total (jurnal tidak balance),
      // jadi kirim total; uang diterima & kembalian dihitung di klien untuk struk.
      amount_paid: totals.total,
    };

    try {
      const record = createQueueRecord(payload, user, randomUUID());
      try {
        if (await hasUnresolvedCheckout(storeId, user.id)) {
          setOfflineError(t('pay.checkSync'));
          return;
        }
        await enqueueSaleRecord(record);
      } catch (cause) {
        setOfflineError(
          cause instanceof Error && cause.message === 'QUEUE_LIMIT'
            ? t('pay.offlineQueueFull')
            : t('pay.offlineError'),
        );
        return;
      }

      if (useAuthStore.getState().user !== user) {
        await removeQueueEntry(record.id).catch(() => undefined);
        return;
      }

      let sale: Sale;
      try {
        sale = await createSale(record.payload);
      } catch (cause) {
        const apiError = toApiError(cause);
        if (apiError.code === 'UNAVAILABLE' && await confirmOfflinePayment(record)) {
          handleOpenChange(false);
          return;
        }

        if (apiError.code === 'UNAVAILABLE' || !apiError.status || apiError.status >= 500) {
          await markQueueFailed(record.id, 'SYNC_INTERRUPTED').catch(() => undefined);
          if (useAuthStore.getState().user === user) useCartStore.getState().clear();
          setOfflineError(t('pay.checkSync'));
          return;
        }
        await removeQueueEntry(record.id).catch(() => undefined);
        throw apiError;
      }

      await removeQueueEntry(record.id).catch(() => undefined);
      if (useAuthStore.getState().user === user) {
        onSuccess({ sale, cashReceived: received, change });
      }
      handleOpenChange(false);
    } catch (cause) {
      const apiError = toApiError(cause);
      if (apiError.code === 'FAILED_PRECONDITION') {
        void refreshShift();
      }
      setError(apiError);
    } finally {
      void useSyncStore.getState().load();
      useShiftStore.setState({ checkoutInProgress: false });
      setSubmitting(false);
    }
  }

  const errorMessage = error
    ? error.code === 'UNAVAILABLE'
      ? t('pay.errorNetwork')
      : error.code === 'FAILED_PRECONDITION'
        ? t('pay.shiftClosed')
        : t('pay.errorGeneric')
    : null;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!useShiftStore.getState().checkoutInProgress) handleOpenChange(next);
      }}
      title={t('pay.title')}
      dismissDisabled={submitting}
    >
      <ScrollView contentContainerClassName="gap-3 pb-2" keyboardShouldPersistTaps="handled">
        <View className="flex-row flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary p-3">
          <Text variant="muted">{t('pay.total')}</Text>
          <Text className="text-2xl font-semibold tabular-nums">{formatIDR(totals.total)}</Text>
        </View>
        <Text variant="muted">{t('pay.methodCash')}</Text>

        <InfoRow label={t('pay.customer')} value={customer?.name ?? t('pay.walkIn')} />

        <View className="gap-1">
          <Text variant="label">{t('pay.received')}</Text>
          <Input
            accessibilityLabel={t('pay.received')}
            editable={!submitting}
            value={receivedText}
            onChangeText={(value) =>
              setDraft({ total: totals.total, text: value.replace(/[^0-9]/g, '') })
            }
            keyboardType="number-pad"
            placeholder={String(totals.total)}
            autoFocus={false}
          />
        </View>

        <View className="flex-row flex-wrap gap-2">
          {suggestions.map((value) => (
            <Button
              key={value}
              size="sm"
              variant={value === received ? 'secondary' : 'outline'}
              accessibilityState={{ selected: value === received, disabled: submitting }}
              disabled={submitting}
              onPress={() => setDraft({ total: totals.total, text: String(value) })}
            >
              {value === totals.total ? t('pay.exact') : formatIDR(value)}
            </Button>
          ))}
        </View>

        <View className="flex-row items-center justify-between">
          <Text variant="muted">{t('pay.change')}</Text>
          <Text className={change < 0 ? 'text-destructive' : 'font-semibold'}>
            {formatIDR(Math.max(change, 0))}
          </Text>
        </View>

        {received < totals.total ? (
          <Text className="text-sm text-destructive">{t('pay.insufficient')}</Text>
        ) : null}
        {hasUnavailable ? (
          <Text className="text-sm text-destructive">{t('pay.unavailable')}</Text>
        ) : null}
        {offlineError ? (
          <Text className="text-sm text-destructive">{offlineError}</Text>
        ) : null}
        {errorMessage ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="text-sm text-destructive">{errorMessage}</Text> : null}

      </ScrollView>
      <Button icon="check-circle" className="mt-2" disabled={!canSubmit} onPress={() => void submit()}>
        {submitting ? t('pay.processing') : t('pay.action')}
      </Button>
    </Sheet>
  );
}
