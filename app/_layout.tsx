import '../global.css';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { I18nProvider, useI18n } from '@/i18n';
import { useAuthStore } from '@/stores/auth';

/**
 * Restore sesi sekali saat aplikasi dibuka. Selama proses, tampilkan layar
 * tunggu agar guard rute tidak sempat melempar pengguna ke /login.
 */
function AuthGate({ children }: { children: ReactNode }) {
  const status = useAuthStore((state) => state.status);
  const { t } = useI18n();

  useEffect(() => {
    if (status === 'idle') {
      void useAuthStore.getState().restore();
    }
  }, [status]);

  if (status === 'idle' || status === 'restoring') {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background">
        <ActivityIndicator />
        <Text variant="muted">{t('common.loading')}</Text>
      </View>
    );
  }

  return <>{children}</>;
}

export default function RootLayout() {
  const scheme = useColorScheme();

  return (
    <SafeAreaProvider>
      <I18nProvider>
        <AuthGate>
          <View className="flex-1 bg-background">
            <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
            <Stack screenOptions={{ headerShown: false }} />
          </View>
        </AuthGate>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
