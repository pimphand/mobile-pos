import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Link } from 'expo-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { InfoRow, PageHeader, Screen } from '@/components/layout/screen';
import { useI18n } from '@/i18n';
import { formatIDR } from '@/lib/utils';
import { useShiftStore } from '@/stores/shift';

export default function ShiftScreen() {
  const { t } = useI18n();
  const shift = useShiftStore((state) => state.shift);
  const status = useShiftStore((state) => state.status);
  const saving = useShiftStore((state) => state.saving);
  const error = useShiftStore((state) => state.error);
  const refresh = useShiftStore((state) => state.refresh);
  const open = useShiftStore((state) => state.open);

  const [openingCash, setOpeningCash] = useState('0');
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    if (status === 'idle') void refresh();
  }, [status, refresh]);

  async function submit() {
    const amount = Number(openingCash);
    if (!Number.isFinite(amount) || amount < 0) {
      setInvalid(true);
      return;
    }
    setInvalid(false);

    try {
      await open(amount);
    } catch {
      // Error sudah disimpan di store untuk ditampilkan.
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
      <PageHeader title={t('shift.title')} subtitle={t('shift.subtitle')} />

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
              <Button>{t('shift.backToPos')}</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t('shift.openTitle')}</CardTitle>
            <CardDescription>{t('shift.openBody')}</CardDescription>
          </CardHeader>
          <CardContent className="mt-3">
            <Text variant="label">{t('shift.openingCash')}</Text>
            <Input
              value={openingCash}
              onChangeText={(value) => setOpeningCash(value.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              placeholder="0"
            />
            {invalid ? (
              <Text className="text-sm text-destructive">{t('shift.invalidAmount')}</Text>
            ) : null}
            {errorMessage ? (
              <Text className="text-sm text-destructive">{errorMessage}</Text>
            ) : null}
            <Button disabled={saving} onPress={() => void submit()}>
              {saving ? t('common.loading') : t('shift.openAction')}
            </Button>
          </CardContent>
        </Card>
      )}

      <Text variant="muted">{t('shift.footnote')}</Text>
    </Screen>
  );
}
