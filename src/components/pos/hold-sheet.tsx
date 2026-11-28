import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useI18n } from '@/i18n';
import { calculateTotals } from '@/lib/cart';
import type { HeldOrder } from '@/lib/holds';
import { formatIDR } from '@/lib/utils';
import { useCartStore } from '@/stores/cart';
import { useHoldsStore } from '@/stores/holds';

interface HoldSheetProps {
  open: boolean;
  onOpenChange(open: boolean): void;
}

type Mode = 'list' | 'replace' | 'delete';

export function HoldSheet({ open, onOpenChange }: HoldSheetProps) {
  const { t, locale } = useI18n();
  const holds = useHoldsStore((state) => state.holds);
  const busy = useHoldsStore((state) => state.busy);
  const restore = useHoldsStore((state) => state.restore);
  const remove = useHoldsStore((state) => state.remove);
  const holdCurrent = useHoldsStore((state) => state.holdCurrent);
  const items = useCartStore((state) => state.items);

  const [mode, setMode] = useState<Mode>('list');
  const [target, setTarget] = useState<HeldOrder | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reset saat sheet ditutup, bukan lewat effect, agar tidak ada render ganda.
  function handleOpenChange(next: boolean) {
    if (!next) {
      setMode('list');
      setTarget(null);
      setNotice(null);
      setError(null);
    }
    onOpenChange(next);
  }

  async function doRestore(id: string) {
    setError(null);
    setNotice(null);
    try {
      const result = await restore(id);

      const messages: string[] = [];
      if (result.adjusted > 0) {
        messages.push(t('hold.adjusted', { count: result.adjusted }));
      }
      if (result.unavailable > 0) {
        messages.push(t('hold.unavailable', { count: result.unavailable }));
      }
      setNotice(messages.join(' ') || t('hold.restored'));

      setMode('list');
      setTarget(null);
    } catch {
      setError(t('hold.error'));
    }
  }

  async function holdAndRestore() {
    if (!target) return;
    const targetId = target.id;
    setError(null);
    try {
      await holdCurrent();
      await doRestore(targetId);
    } catch {
      setError(t('hold.error'));
    }
  }

  const itemCount = items.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <Sheet open={open} onOpenChange={handleOpenChange} title={t('hold.title')}>
      <View className="gap-3">
        <Text variant="muted">{t('hold.description')}</Text>

        {notice ? <Text className="text-sm">{notice}</Text> : null}
        {error ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="text-sm text-destructive">{error}</Text> : null}

        {mode === 'replace' && target ? (
          <View className="gap-2 rounded-lg border border-border p-3">
            <Text className="font-medium">{t('hold.replaceTitle')}</Text>
            <Text variant="muted">{t('hold.replaceBody', { count: itemCount })}</Text>
            <Button icon="repeat" size="sm" disabled={busy} onPress={() => void holdAndRestore()}>
              {t('hold.holdAndRestore')}
            </Button>
            <Button
              icon="repeat"
              size="sm"
              variant="destructive"
              disabled={busy}
              onPress={() => void doRestore(target.id)}
            >
              {t('hold.replace')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onPress={() => {
                setMode('list');
                setTarget(null);
              }}
            >
              {t('common.cancel')}
            </Button>
          </View>
        ) : mode === 'delete' && target ? (
          <View className="gap-2 rounded-lg border border-border p-3">
            <Text className="font-medium">{t('hold.deleteTitle')}</Text>
            <Text variant="muted">
              {t('hold.deleteBody', { label: target.customerName || t('customer.walkIn') })}
            </Text>
            <Button
              size="sm"
              variant="destructive"
              disabled={busy}
              onPress={() => {
                void remove(target.id);
                setMode('list');
                setTarget(null);
              }}
            >
              {t('hold.delete')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onPress={() => {
                setMode('list');
                setTarget(null);
              }}
            >
              {t('common.cancel')}
            </Button>
          </View>
        ) : (
          <ScrollView className="max-h-[52vh]" contentContainerClassName="gap-2">
            {holds.length === 0 ? <Text variant="muted">{t('hold.empty')}</Text> : null}

            {holds.map((order, index) => {
              const orderTotals = calculateTotals(
                order.items,
                order.taxRate,
                order.discount,
              );
              const time = new Date(order.createdAt).toLocaleTimeString(
                locale === 'id' ? 'id-ID' : 'en-US',
                { hour: '2-digit', minute: '2-digit' },
              );

              return (
                <View key={order.id} className="gap-2 rounded-lg border border-border p-3">
                  <View className="flex-row items-start justify-between gap-2">
                    <View className="flex-1 gap-0.5">
                      <Text className="font-medium">
                        {t('hold.label', { n: index + 1 })}
                        {order.customerName ? ` · ${order.customerName}` : ''}
                      </Text>
                      <Text variant="muted">
                        {t('hold.itemCount', { count: orderTotals.itemCount })} ·{' '}
                        {t('hold.time', { time })}
                      </Text>
                    </View>
                    <Text className="font-semibold">{formatIDR(orderTotals.total)}</Text>
                  </View>

                  <View className="flex-row gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onPress={() => {
                        if (items.length > 0) {
                          setTarget(order);
                          setMode('replace');
                          return;
                        }
                        void doRestore(order.id);
                      }}
                    >
                      {t('hold.restore')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onPress={() => {
                        setTarget(order);
                        setMode('delete');
                      }}
                    >
                      {t('hold.delete')}
                    </Button>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}

        <Button icon="x" variant="outline" size="sm" onPress={() => handleOpenChange(false)}>
          {t('hold.close')}
        </Button>
      </View>
    </Sheet>
  );
}
