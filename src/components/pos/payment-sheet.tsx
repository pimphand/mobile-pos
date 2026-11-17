import { randomUUID } from 'expo-crypto';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { createSale } from '@/api/sales';
import { toApiError, type ApiError } from '@/api/errors';
import { useI18n } from '@/i18n';
import type { CartLine, CartTotals } from '@/lib/cart';
import {
  buildOfflinePayload,
  offlineInvoice,
  snapshotOfflineItems,
  type OfflineSaleRecord,
} from '@/lib/offline';
import { formatIDR } from '@/lib/utils';
import { loadCatalog, reduceCachedStock } from '@/storage/cache';
import { enqueueSaleRecord } from '@/storage/db';
import { useAuthStore } from '@/stores/auth';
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

  async function queueOffline(payload: CreateSaleRequest): Promise<boolean> {
    if (!user?.store_id || !user.id) {
      setOfflineError(t('pay.offlineError'));
      return false;
    }

    const shift = useShiftStore.getState().shift;
    if (
      !shift ||
      shift.status !== 'OPEN' ||
      shift.user_id !== user.id ||
      shift.store_id !== user.store_id
    ) {
      setOfflineError(t('pay.offlineNoShift'));
      return false;
    }

    const cachedProducts = await loadCatalog(user.store_id).catch(() => null);
    if (!cachedProducts) {
      setOfflineError(t('pay.offlineError'));
      return false;
    }

    if (cachedProducts.length === 0) {
      setOfflineError(t('pay.offlineNoCache'));
      return false;
    }

    const localId = randomUUID();
    const createdAt = new Date().toISOString();
    const record: OfflineSaleRecord = {
      id: localId,
      store_id: user.store_id,
      user_id: user.id,
      username: user.username,
      created_at: createdAt,
      payload: buildOfflinePayload(payload, localId),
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
      status: 'pending',
      attempts: 0,
    };

    try {
      await enqueueSaleRecord(record);
    } catch (cause) {
      setOfflineError(
        cause instanceof Error && cause.message === 'QUEUE_LIMIT'
          ? t('pay.offlineQueueFull')
          : t('pay.offlineError'),
      );
      return false;
    }

    await reduceCachedStock(user.store_id, lines).catch(() => undefined);
    void useSyncStore.getState().load();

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

    onSuccess({ sale, cashReceived: received, change });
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
    if (!canSubmit || !storeId) return;
    setSubmitting(true);
    setError(null);
    setOfflineError(null);

    const payload: CreateSaleRequest = {
      store_id: storeId,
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
      const sale = await createSale(payload);

      onSuccess({ sale, cashReceived: received, change });
      handleOpenChange(false);
    } catch (cause) {
      const apiError = toApiError(cause);

      if (apiError.code === 'UNAVAILABLE') {
        const queued = await queueOffline(payload);
        if (queued) {
          handleOpenChange(false);
          return;
        }

        // Alasan spesifik offline sudah ditampilkan oleh queueOffline.
        setError(null);
        return;
      }

      if (apiError.code === 'FAILED_PRECONDITION') {
        void refreshShift();
      }
      setError(apiError);
    } finally {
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
    <Sheet open={open} onOpenChange={handleOpenChange} title={t('pay.title')}>
      <View className="gap-3">
        <View className="flex-row items-center justify-between">
          <Text variant="muted">{t('pay.total')}</Text>
          <Text className="text-xl font-semibold">{formatIDR(totals.total)}</Text>
        </View>
        <Text variant="muted">{t('pay.methodCash')}</Text>

        <View className="flex-row items-center justify-between">
          <Text variant="muted">{t('pay.customer')}</Text>
          <Text className="text-sm">{customer?.name ?? t('pay.walkIn')}</Text>
        </View>

        <View className="gap-1">
          <Text variant="label">{t('pay.received')}</Text>
          <Input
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
            <Pressable
              key={value}
              accessibilityRole="button"
              onPress={() => setDraft({ total: totals.total, text: String(value) })}
              className="rounded-md border border-border px-3 py-1.5"
            >
              <Text className="text-sm">
                {value === totals.total ? t('pay.exact') : formatIDR(value)}
              </Text>
            </Pressable>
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
        {errorMessage ? <Text className="text-sm text-destructive">{errorMessage}</Text> : null}

        <Button disabled={!canSubmit} onPress={() => void submit()}>
          {submitting ? t('pay.processing') : t('pay.action')}
        </Button>
      </View>
    </Sheet>
  );
}
