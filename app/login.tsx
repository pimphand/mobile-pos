import { Redirect } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { useI18n } from '@/i18n';
import { useAuthStore } from '@/stores/auth';

export default function LoginScreen() {
  const passwordInput = useRef<React.ComponentRef<typeof Input>>(null);
  const { t } = useI18n();
  const status = useAuthStore((state) => state.status);
  const submitting = useAuthStore((state) => state.submitting);
  const error = useAuthStore((state) => state.error);
  const login = useAuthStore((state) => state.login);
  const clearError = useAuthStore((state) => state.clearError);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const canSubmit = username.trim().length > 0 && password.length > 0;

  if (status === 'authenticated') {
    return <Redirect href="/pos" />;
  }

  const errorText = error
    ? t(
        error.code === 'UNAVAILABLE'
          ? 'login.errorNetwork'
          : error.code === 'UNAUTHENTICATED' || error.code === 'INVALID_ARGUMENT'
            ? 'login.errorInvalid'
            : 'login.errorGeneric',
      )
    : null;

  const changeUsername = (value: string) => {
    if (error) clearError();
    setUsername(value);
  };

  const changePassword = (value: string) => {
    if (error) clearError();
    setPassword(value);
  };

  const submit = () => {
    if (!canSubmit || submitting) return;
    void login(username, password).catch(() => {
      // Error sudah disimpan di store dan ditampilkan di bawah form.
    });
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerClassName="flex-grow justify-center p-4"
          keyboardShouldPersistTaps="handled"
        >
          <View className="w-full max-w-md self-center gap-4">
            <View className="gap-1">
              <Text accessibilityRole="header" variant="title">{t('login.title')}</Text>
              <Text variant="muted">{t('login.subtitle')}</Text>
            </View>

            <Card>
              <CardContent>
                <View className="gap-2">
                  <Label>{t('login.username')}</Label>
                  <Input
                    value={username}
                    onChangeText={changeUsername}
                    autoCapitalize="none"
                    autoCorrect={false}
                    accessibilityLabel={t('login.username')}
                    autoComplete="username"
                    onSubmitEditing={() => passwordInput.current?.focus()}
                    returnKeyType="next"
                    editable={!submitting}
                  />
                </View>

                <View className="gap-2">
                  <Label>{t('login.password')}</Label>
                  <Input
                    value={password}
                    onChangeText={changePassword}
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    ref={passwordInput}
                    accessibilityLabel={t('login.password')}
                    autoComplete="current-password"
                    returnKeyType="done"
                    editable={!submitting}
                    onSubmitEditing={submit}
                  />
                </View>

                {errorText ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="text-destructive">{errorText}</Text> : null}

                <Button
                  icon="log-in"
                  disabled={!canSubmit || submitting}
                  className="mt-2"
                  onPress={submit}
                >
                  {submitting ? t('login.submitting') : t('login.submit')}
                </Button>
              </CardContent>
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
