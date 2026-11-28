import { useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { InfoRow, PageHeader, Screen } from '@/components/layout/screen';
import { PrinterSettings } from '@/components/pos/printer-settings';
import { changePassword } from '@/api/auth';
import { toApiError } from '@/api/errors';
import { useI18n, type Locale } from '@/i18n';
import { usePreferences } from '@/stores/preferences';
import { themeNames, type ThemeName } from '@/theme';
import { useAuthStore } from '@/stores/auth';

export default function SettingsScreen() {
  const { t, locale, setLocale } = useI18n();
  const theme = usePreferences((state) => state.theme);
  const setTheme = usePreferences((state) => state.setTheme);
  const user = useAuthStore((state) => state.user);
  const offline = useAuthStore((state) => state.offline);
  const logout = useAuthStore((state) => state.logout);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);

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
          <Select<ThemeName>
            label={t('settings.theme')}
            value={theme}
            options={themeNames.map((name) => ({ value: name, label: t(`settings.theme.${name}`) }))}
            onChange={setTheme}
          />
        </CardContent>
      </Card>

      <PrinterSettings />

      <Button icon="key" variant="outline" onPress={() => setPasswordOpen(true)}>
        {t('settings.passwordTitle')}
      </Button>
      <Button icon="log-out" variant="destructive" onPress={() => setConfirmOpen(true)}>
        {t('settings.logout')}
      </Button>

      <Sheet dismissDisabled={passwordBusy} open={passwordOpen} onOpenChange={setPasswordOpen} title={t('settings.passwordTitle')}>
        <ScrollView contentContainerClassName="gap-3" keyboardShouldPersistTaps="handled">
          {passwordError ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="text-destructive">{passwordError}</Text> : null}
          <Text variant="label">{t('settings.passwordCurrent')}</Text>
          <Input
            accessibilityLabel={t('settings.passwordCurrent')}
            autoComplete="current-password"
            editable={!passwordBusy}
            secureTextEntry
            autoCapitalize="none"
            value={currentPassword}
            onChangeText={setCurrentPassword}
          />
          <Text variant="label">{t('settings.passwordNew')}</Text>
          <Input
            accessibilityLabel={t('settings.passwordNew')}
            autoComplete="new-password"
            editable={!passwordBusy}
            secureTextEntry
            autoCapitalize="none"
            value={newPassword}
            onChangeText={setNewPassword}
          />
          <Text variant="label">{t('settings.passwordConfirm')}</Text>
          <Input
            accessibilityLabel={t('settings.passwordConfirm')}
            autoComplete="new-password"
            editable={!passwordBusy}
            secureTextEntry
            autoCapitalize="none"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />
          <Button icon="save" disabled={passwordBusy} onPress={() => void handleChangePassword()}>
            {passwordBusy ? t('common.loading') : t('settings.passwordSave')}
          </Button>
        </ScrollView>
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
