import Constants from 'expo-constants';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { InfoRow, PageHeader, Screen } from '@/components/layout/screen';
import { changePassword } from '@/api/auth';
import { toApiError } from '@/api/errors';
import { useI18n, type Locale } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { usePrinterStore } from '@/stores/printer';

export default function SettingsScreen() {
  const { t, locale, setLocale } = useI18n();
  const user = useAuthStore((state) => state.user);
  const offline = useAuthStore((state) => state.offline);
  const logout = useAuthStore((state) => state.logout);
  const paperWidthMm = usePrinterStore((state) => state.paperWidthMm);
  const printerName = usePrinterStore((state) => state.deviceName);
  const updatePrinter = usePrinterStore((state) => state.update);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);

  const apiBaseUrl = (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ?? '—';
  const version = Constants.expoConfig?.version ?? '—';

  async function handleChangePassword(): Promise<void> {
    setPasswordError(null);
    if (!currentPassword || !newPassword) {
      setPasswordError(t('settings.passwordRequired'));
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError(t('settings.passwordMin'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(t('settings.passwordMismatch'));
      return;
    }
    setPasswordBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordOpen(false);
      Alert.alert(t('settings.passwordChanged'));
    } catch (error) {
      const apiError = toApiError(error);
      setPasswordError(apiError.message);
    } finally {
      setPasswordBusy(false);
    }
  }

  return (
    <Screen>
      <PageHeader title={t('settings.title')} />

      {offline ? <Text className="text-destructive">{t('settings.offline')}</Text> : null}

      <Card>
        <CardContent className="gap-3">
          <InfoRow label={t('settings.account')} value={user?.full_name || user?.username || '—'} />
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
        </CardContent>
      </Card>

      <Card>
        <CardContent className="gap-3">
          <Text className="text-base font-semibold">{t('settings.printerTitle')}</Text>
          <Select<'58' | '80'>
            label={t('settings.paperWidth')}
            value={String(paperWidthMm) as '58' | '80'}
            options={[
              { value: '58', label: '58mm' },
              { value: '80', label: '80mm' },
            ]}
            onChange={(value) => void updatePrinter({ paperWidthMm: value === '58' ? 58 : 80 })}
          />
          <InfoRow label={t('settings.printerDevice')} value={printerName || '—'} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="gap-2">
          <InfoRow label={t('common.server')} value={apiBaseUrl} />
          <InfoRow label={t('common.version')} value={version} />
        </CardContent>
      </Card>

      <Button variant="outline" onPress={() => setPasswordOpen(true)}>
        {t('settings.passwordTitle')}
      </Button>
      <Button variant="destructive" onPress={() => setConfirmOpen(true)}>
        {t('settings.logout')}
      </Button>

      <Sheet open={passwordOpen} onOpenChange={setPasswordOpen} title={t('settings.passwordTitle')}>
        <View className="gap-3">
          {passwordError ? <Text className="text-destructive">{passwordError}</Text> : null}
          <Input
            placeholder={t('settings.passwordCurrent')}
            secureTextEntry
            autoCapitalize="none"
            value={currentPassword}
            onChangeText={setCurrentPassword}
          />
          <Input
            placeholder={t('settings.passwordNew')}
            secureTextEntry
            autoCapitalize="none"
            value={newPassword}
            onChangeText={setNewPassword}
          />
          <Input
            placeholder={t('settings.passwordConfirm')}
            secureTextEntry
            autoCapitalize="none"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />
          <Button disabled={passwordBusy} onPress={() => void handleChangePassword()}>
            {t('settings.passwordSave')}
          </Button>
        </View>
      </Sheet>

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
