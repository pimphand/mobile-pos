import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useI18n } from '@/i18n';
import type { CashierShift } from '@/types';

interface ShiftStatusBarProps {
  shift: CashierShift;
}

export function ShiftStatusBar({ shift }: ShiftStatusBarProps) {
  const { t } = useI18n();
  const openedAt = new Date(shift.opened_at).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <View className="flex-row items-center justify-between rounded-lg border border-border bg-card px-3 py-2">
      <View className="flex-row items-center gap-2">
        <View className="h-2 w-2 rounded-full bg-emerald-500" />
        <Text className="text-sm font-medium">{t('pos.shiftOpen')}</Text>
      </View>
      <Text variant="muted">{t('pos.since', { time: openedAt })}</Text>
    </View>
  );
}
