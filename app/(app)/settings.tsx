import Constants from 'expo-constants';
import { useState } from 'react';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { InfoRow, PageHeader, Screen } from '@/components/layout/screen';
import { useI18n, type Locale } from '@/i18n';
import { useAuthStore } from '@/stores/auth';

export default function SettingsScreen() {
  const { t, locale, setLocale } = useI18n();
  const user = useAuthStore((state) => state.user);
  const offline = useAuthStore((state) => state.offline);
  const logout = useAuthStore((state) => state.logout);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const apiBaseUrl = (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ?? '—';
  const version = Constants.expoConfig?.version ?? '—';

  return (
    <Screen>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />

      {offline ? <Text className="text-destructive">{t('settings.offline')}</Text> : null}

      <Card>
        <CardContent>
          <InfoRow
            label={t('settings.account')}
            value={user?.full_name || user?.username || '—'}
          />
          <InfoRow label={t('settings.role')} value={user?.role_name ?? '—'} />
          <Separator />
          <Select<Locale>
            label={t('settings.language')}
            value={locale}
            options={[
              { value: 'id', label: t('settings.languageId') },
              { value: 'en', label: t('settings.languageEn') },
            ]}
            onChange={setLocale}
          />
          <Text variant="muted">{t('settings.languageHint')}</Text>
          <Separator />
          <InfoRow label={t('common.server')} value={apiBaseUrl} />
          <InfoRow label={t('common.version')} value={version} />
        </CardContent>
      </Card>

      <Button variant="destructive" onPress={() => setConfirmOpen(true)}>
        {t('settings.logout')}
      </Button>

      <Text variant="muted">{t('settings.pending')}</Text>

      <AlertDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('settings.logoutTitle')}
        description={t('settings.logoutBody')}
        confirmLabel={t('settings.logoutConfirm')}
        cancelLabel={t('common.cancel')}
        destructive
        onConfirm={() => {
          void logout();
        }}
      />
    </Screen>
  );
}
