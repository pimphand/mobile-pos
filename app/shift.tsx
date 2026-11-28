import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Link, Redirect } from 'expo-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { InfoRow, PageHeader, Screen } from '@/components/layout/screen';
import { useI18n } from '@/i18n';
import { formatDigitsGrouped, formatIDR } from '@/lib/utils';
import { getShiftSummary } from '@/api/cashier';
import type { ShiftSummary } from '@/types';
import { useAuthStore } from '@/stores/auth';
import { useShiftStore } from '@/stores/shift';

export default function ShiftScreen() {
  const { t } = useI18n();
  // Layar ini berada di Stack root (di luar shell bertab), jadi guard sesi
  // dari (app)/_layout.tsx tidak berlaku di sini dan harus diulang.
  const authStatus = useAuthStore((state) => state.status);
  const shift = useShiftStore((state) => state.shift);
  const status = useShiftStore((state) => state.status);
  const saving = useShiftStore((state) => state.saving);
  const error = useShiftStore((state) => state.error);
  const refresh = useShiftStore((state) => state.refresh);
  const open = useShiftStore((state) => state.open);
  const close = useShiftStore((state) => state.close);
  const closedShift = useShiftStore((state) => state.closedShift);
  const closedSummary = useShiftStore((state) => state.closedSummary);

  const [openingCash, setOpeningCash] = useState('0');
  const [invalid, setInvalid] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [actualCash, setActualCash] = useState('0');
  const [closeError, setCloseError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  // Ringkasan shift yang masih berjalan, dimuat saat dialog tutup dibuka agar
  // kasir bisa mencocokkan laci dengan angka sistem sebelum mengisi kas aktual.
  const [preSummary, setPreSummary] = useState<ShiftSummary | null>(null);
  const [preSummaryLoading, setPreSummaryLoading] = useState(false);

  useEffect(() => {
    if (status === 'idle') void refresh();
  }, [status, refresh]);

  if (authStatus !== 'authenticated') {
    return <Redirect href="/login" />;
  }

  async function submit() {
    const amount = Number(openingCash);
    if (!Number.isFinite(amount) || amount < 0) {
      setInvalid(true);
      return;
    }
    setInvalid(false);

    try {
      await open(amount);
      setClosed(false);
    } catch {
      // Error sudah disimpan di store untuk ditampilkan.
    }
  }

  async function openCloseDialog() {
    if (!shift) return;
    setCloseOpen(true);
    setPreSummary(null);
    setPreSummaryLoading(true);
    try {
      setPreSummary(await getShiftSummary(shift.id));
    } catch {
      setPreSummary(null);
    } finally {
      setPreSummaryLoading(false);
    }
  }

  async function submitClose() {
    const amount = Number(actualCash || '0');
    if (!Number.isFinite(amount) || amount < 0) {
      setCloseError(t('shift.closeInvalid'));
      return;
    }
    setCloseError(null);

    try {
      await close(amount);
      setCloseOpen(false);
      setActualCash('0');
      setClosed(true);
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? (error as { code?: string }).code
          : undefined;
      setCloseError(
        code === 'UNAVAILABLE'
          ? t('shift.closeNetwork')
          : code === 'PERMISSION_DENIED'
            ? t('shift.closePermission')
            : code === 'SHIFT_PENDING_SALES'
              ? t('shift.closePendingSales')
              : code === 'SHIFT_CHECKOUT_IN_PROGRESS'
                ? t('shift.closeCheckoutInProgress')
                : t('shift.closeError'),
      );
    }
  }

  const openedAt = shift
    ? new Date(shift.opened_at).toLocaleString([], {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const errorMessage = error
    ? error.code === 'UNAVAILABLE'
      ? t('shift.errorNetwork')
      : t('shift.errorGeneric')
    : null;

  return (
    <Screen>
      <PageHeader
        title={t('shift.title')}
        subtitle={t('shift.subtitle')}
        right={
          <Link href="/pos" asChild>
            <Button icon="arrow-left" variant="outline" size="sm">
              {t('common.back')}
            </Button>
          </Link>
        }
      />

      {status !== 'ready' ? (
        <View className="items-center py-8">
          <ActivityIndicator />
        </View>
      ) : shift?.status === 'OPEN' ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('shift.statusOpen')}</CardTitle>
            <CardDescription>{t('shift.openBody')}</CardDescription>
          </CardHeader>
          <CardContent className="mt-3">
            <InfoRow label={t('shift.openingLabel')} value={formatIDR(shift.opening_cash)} />
            <InfoRow label={t('shift.openedAt')} value={openedAt} />
            <Link href="/pos" asChild>
              <Button icon="arrow-left">{t('shift.backToPos')}</Button>
            </Link>
            <Button icon="lock" variant="destructive" disabled={saving} onPress={() => void openCloseDialog()}>
              {t('shift.closeAction')}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t('shift.openTitle')}</CardTitle>
            <CardDescription>{t('shift.openBody')}</CardDescription>
          </CardHeader>
          <CardContent className="mt-3">
            {closed ? (
              <View className="gap-2">
                <Text className="text-sm text-primary">{t('shift.closeSuccess')}</Text>
                {closedShift ? (
                  <Card>
                    <CardHeader>
                      <CardTitle>{t('shift.summaryTitle')}</CardTitle>
                    </CardHeader>
                    <CardContent className="mt-3 gap-1">
                      <InfoRow label={t('shift.openingLabel')} value={formatIDR(closedShift.opening_cash)} />
                      {closedSummary ? (
                        <>
                          <InfoRow label={t('shift.summaryTransactions')} value={String(closedSummary.total_transactions)} />
                          <InfoRow label={t('shift.summaryCashSales')} value={formatIDR(closedSummary.cash_sales)} />
                          {Object.entries(closedSummary.revenue_by_method)
                            .filter(([method]) => method !== '' && method !== 'CASH')
                            .map(([method, amount]) => (
                              <InfoRow key={method} label={method} value={formatIDR(amount)} />
                            ))}
                          <InfoRow label={t('shift.summaryTotalSales')} value={formatIDR(closedSummary.total_sales_amount)} />
                          <InfoRow
                            label={t('shift.summaryCashIn')}
                            value={formatIDR(closedShift.opening_cash + closedSummary.total_sales_amount)}
                          />
                          <InfoRow label={t('shift.summaryCashRefund')} value={formatIDR(closedSummary.cash_refund)} />
                          <InfoRow label={t('shift.summaryExpected')} value={formatIDR(closedSummary.expected_cash)} />
                          <InfoRow label={t('shift.summaryActual')} value={formatIDR(closedSummary.actual_cash)} />
                          <InfoRow label={t('shift.summaryDifference')} value={formatIDR(closedSummary.cash_difference)} />
                        </>
                      ) : (
                        <Text variant="muted">{t('shift.summaryUnavailable')}</Text>
                      )}
                    </CardContent>
                  </Card>
                ) : null}
              </View>
            ) : null}
            <Text variant="label">{t('shift.openingCash')}</Text>
            <Input
              accessibilityLabel={t('shift.openingCash')}
              value={formatDigitsGrouped(openingCash)}
              onChangeText={(value) => setOpeningCash(value.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              placeholder="0"
            />
            {invalid ? (
              <Text className="text-sm text-destructive">{t('shift.invalidAmount')}</Text>
            ) : null}
            {errorMessage ? (
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="text-sm text-destructive">{errorMessage}</Text>
            ) : null}
            <Button icon="unlock" disabled={saving} onPress={() => void submit()}>
              {saving ? t('common.loading') : t('shift.openAction')}
            </Button>
          </CardContent>
        </Card>
      )}

      <Dialog
        open={closeOpen}
        onOpenChange={(next) => {
          setCloseOpen(next);
          if (!next) setCloseError(null);
        }}
        title={t('shift.closeTitle')}
        description={t('shift.closeBody')}
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onPress={() => {
                setCloseOpen(false);
                setCloseError(null);
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button
              icon="lock"
              variant="destructive"
              size="sm"
              disabled={saving}
              onPress={() => void submitClose()}
            >
              {saving ? t('common.loading') : t('shift.closeConfirm')}
            </Button>
          </>
        }
      >
        <ScrollView style={{ maxHeight: 420 }} contentContainerClassName="gap-2" keyboardShouldPersistTaps="handled">
          <Text variant="label">{t('shift.actualCash')}</Text>
          <Input
            accessibilityLabel={t('shift.actualCash')}
            value={formatDigitsGrouped(actualCash)}
            onChangeText={(value) => setActualCash(value.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            placeholder="0"
          />
          {preSummaryLoading ? (
            <ActivityIndicator />
          ) : preSummary ? (
            <Card>
              <CardHeader>
                <CardTitle>{t('shift.summaryTitle')}</CardTitle>
              </CardHeader>
              <CardContent className="mt-3 gap-1">
                <InfoRow label={t('shift.openingLabel')} value={formatIDR(preSummary.opening_cash)} />
                <InfoRow label={t('shift.summaryTransactions')} value={String(preSummary.total_transactions)} />
                <InfoRow label={t('shift.summaryCashSales')} value={formatIDR(preSummary.cash_sales)} />
                {Object.entries(preSummary.revenue_by_method)
                  .filter(([method]) => method !== '' && method !== 'CASH')
                  .map(([method, amount]) => (
                    <InfoRow key={method} label={method} value={formatIDR(amount)} />
                  ))}
                <InfoRow label={t('shift.summaryTotalSales')} value={formatIDR(preSummary.total_sales_amount)} />
                <InfoRow label={t('shift.summaryCashRefund')} value={formatIDR(preSummary.cash_refund)} />
                <InfoRow label={t('shift.summaryExpected')} value={formatIDR(preSummary.expected_cash)} />
              </CardContent>
            </Card>
          ) : (
            <Text variant="muted">{t('shift.summaryUnavailable')}</Text>
          )}
          {closeError ? <Text className="text-sm text-destructive">{closeError}</Text> : null}
        </ScrollView>
      </Dialog>

      <Text variant="muted">{t('shift.footnote')}</Text>
    </Screen>
  );
}
