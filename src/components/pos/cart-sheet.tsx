import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useI18n } from '@/i18n';
import { calculateTotals } from '@/lib/cart';
import { formatIDR } from '@/lib/utils';
import { useCartStore } from '@/stores/cart';
import { useHoldsStore } from '@/stores/holds';

interface CartSheetProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  onCheckout(): void;
  onOpenCustomer(): void;
  onOpenHolds(): void;
  shiftOpen: boolean;
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-center justify-between">
      <Text variant={strong ? 'default' : 'muted'} className={strong ? 'font-semibold' : undefined}>
        {label}
      </Text>
      <Text className={strong ? 'text-base font-semibold' : 'text-sm'}>{value}</Text>
    </View>
  );
}

export function CartSheet({
  open,
  onOpenChange,
  onCheckout,
  onOpenCustomer,
  onOpenHolds,
  shiftOpen,
}: CartSheetProps) {
  const { t } = useI18n();
  const items = useCartStore((state) => state.items);
  const taxRate = useCartStore((state) => state.taxRate);
  const discount = useCartStore((state) => state.discount);
  const customer = useCartStore((state) => state.customer);
  const setDiscount = useCartStore((state) => state.setDiscount);
  const setTaxRate = useCartStore((state) => state.setTaxRate);
  const increment = useCartStore((state) => state.increment);
  const decrement = useCartStore((state) => state.decrement);
  const clear = useCartStore((state) => state.clear);
  const holds = useHoldsStore((state) => state.holds);
  const holdCurrent = useHoldsStore((state) => state.holdCurrent);

  const [clearOpen, setClearOpen] = useState(false);
  const [holding, setHolding] = useState(false);
  const [holdError, setHoldError] = useState<string | null>(null);

  const totals = calculateTotals(items, taxRate, discount);
  const blocked = items.some((line) => line.unavailable);
  const checkoutDisabled = !shiftOpen || items.length === 0 || blocked;

  async function hold() {
    setHolding(true);
    setHoldError(null);
    try {
      await holdCurrent();
      onOpenChange(false);
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : '';
      setHoldError(
        code === 'HOLD_LIMIT'
          ? t('pos.holdLimit')
          : code === 'EMPTY_CART'
            ? t('pos.holdEmpty')
            : t('pos.holdError'),
      );
    } finally {
      setHolding(false);
    }
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange} title={t('pos.cart')}>
        <ScrollView
          className="max-h-[62vh]"
          contentContainerClassName="gap-3"
          keyboardShouldPersistTaps="handled"
        >
          {items.length === 0 ? <Text variant="muted">{t('pos.emptyTitle')}</Text> : null}

          {items.map((line) => (
            <View key={line.key} className="gap-1 border-b border-border pb-2">
              <View className="flex-row items-start justify-between gap-2">
                <Text className="flex-1 text-sm font-medium" numberOfLines={2}>
                  {line.name}
                </Text>
                <Text className="text-sm">{formatIDR(line.unitPrice * line.quantity)}</Text>
              </View>
              {line.unavailable ? (
                <Text className="text-xs text-destructive">{t('pos.unavailable')}</Text>
              ) : null}
              <View className="flex-row items-center justify-between">
                <Text variant="muted" className="shrink pr-2">
                  {formatIDR(line.unitPrice)}
                  {line.barcode ? ` · ${line.barcode}` : ''}
                </Text>
                <View className="flex-row items-center gap-2">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t('pos.decrease')}: ${line.name}`}
                    onPress={() => decrement(line.key)}
                    className="min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-input active:bg-secondary"
                  >
                    <Text>−</Text>
                  </Pressable>
                  <Text className="min-w-6 text-center">{line.quantity}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t('pos.increase')}: ${line.name}`}
                    accessibilityState={{ disabled: line.unavailable || line.quantity >= line.stock }}
                    onPress={() => increment(line.key)}
                    disabled={line.unavailable || line.quantity >= line.stock}
                    className="min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-input active:bg-secondary disabled:opacity-50"
                  >
                    <Text>+</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ))}

          <Pressable
            accessibilityRole="button"
            onPress={onOpenCustomer}
            className="flex-row items-center justify-between rounded-md border border-border p-3"
          >
            <View className="flex-1 gap-0.5 pr-2">
              <Text variant="muted">{t('pos.customer')}</Text>
              <Text>{customer?.name ?? t('customer.walkIn')}</Text>
            </View>
            <Text className="text-sm">{t('pos.changeCustomer')}</Text>
          </Pressable>

          <View className="flex-row items-center justify-between gap-2">
            <Text variant="muted">{t('pos.discount')}</Text>
            <Input
              accessibilityLabel={t('pos.discount')}
              value={discount > 0 ? String(discount) : ''}
              onChangeText={(value) => {
                const digits = value.replace(/[^0-9]/g, '');
                setDiscount(digits ? Number(digits) : 0);
              }}
              keyboardType="number-pad"
              placeholder="0"
              underlineColorAndroid="transparent"
              className="h-12 w-28 shrink-0 py-0 text-right"
            />
          </View>

          <View className="flex-row items-center justify-between gap-2">
            <Text variant="muted">{t('pos.taxRate')}</Text>
            <Input
              accessibilityLabel={t('pos.taxRate')}
              value={String(taxRate)}
              onChangeText={(value) => {
                const digits = value.replace(/[^0-9]/g, '');
                setTaxRate(digits ? Number(digits) : 0);
              }}
              keyboardType="number-pad"
              underlineColorAndroid="transparent"
              className="h-12 w-28 shrink-0 py-0 text-right"
            />
          </View>

          <View className="gap-1">
            <TotalRow label={t('pos.subtotal')} value={formatIDR(totals.subtotal)} />
            {totals.discount > 0 ? (
              <TotalRow
                label={t('pos.discount')}
                value={`−${formatIDR(totals.discount)}`}
              />
            ) : null}
            <TotalRow
              label={`${t('pos.tax')} (${taxRate}%)`}
              value={formatIDR(totals.taxAmount)}
            />
          </View>

          {blocked ? (
            <Text className="text-sm text-destructive">{t('pos.unavailableBlocked')}</Text>
          ) : null}
          {holdError ? (
            <Text className="text-sm text-destructive">{holdError}</Text>
          ) : null}

          <View className="mt-1 flex-row gap-2">
            <Button
              icon="pause-circle"
              variant="secondary"
              size="sm"
              className="flex-1"
              disabled={items.length === 0 || blocked || holding || !shiftOpen}
              onPress={() => void hold()}
            >
              {holding ? t('common.loading') : t('pos.hold')}
            </Button>
            <Button
              icon="list"
              variant="outline"
              size="sm"
              className="flex-1"
              disabled={holds.length === 0}
              onPress={onOpenHolds}
            >
              {t('pos.restoreHolds', { count: holds.length })}
            </Button>
          </View>
        </ScrollView>

        <View className="mt-2 border-t border-border pt-2">
          <TotalRow label={t('pos.total')} value={formatIDR(totals.total)} strong />
        </View>
        <Button
          icon="arrow-right"
          className="mt-2"
          disabled={checkoutDisabled}
          onPress={onCheckout}
        >
          {t('pos.checkout')}
        </Button>
        <Button
          icon="trash-2"
          variant="ghost"
          size="sm"
          disabled={items.length === 0}
          onPress={() => setClearOpen(true)}
        >
          {t('pos.clear')}
        </Button>
      </Sheet>

      <AlertDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        title={t('pos.clearTitle')}
        description={t('pos.clearBody')}
        confirmLabel={t('pos.clearConfirm')}
        cancelLabel={t('common.cancel')}
        destructive
        onConfirm={clear}
      />
    </>
  );
}
