import '../global.css';

import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { I18nProvider } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { usePreferences } from '@/stores/preferences';
import { themes } from '@/theme';
import { usePrinterStore } from '@/stores/printer';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Splash mungkin sudah disembunyikan; abaikan.
});

function BrandedLoading() {
  return (
    <View className="flex-1 items-center justify-center bg-background">
      <Image
        source={require('../assets/splash-icon.png')}
        className="h-28 w-28"
        resizeMode="contain"
        accessibilityLabel="POS Kasir"
      />
      <Text className="mt-4 text-xl font-bold text-foreground">POS Kasir</Text>
      <ActivityIndicator className="mt-6" />
    </View>
  );
}

/**
 * Restore sesi sekali saat aplikasi dibuka. Selama proses, tampilkan layar
 * tunggu agar guard rute tidak sempat melempar pengguna ke /login.
 */
function AuthGate({ children }: { children: ReactNode }) {
  const status = useAuthStore((state) => state.status);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (status === 'idle') {
      void useAuthStore.getState().restore();
      return;
    }

    if (status !== 'restoring') {
      const timer = setTimeout(() => {
        SplashScreen.hideAsync().catch(() => undefined);
        setReady(true);
      }, 350);
      return () => clearTimeout(timer);
    }

    return undefined;
  }, [status]);

  if (status === 'idle' || status === 'restoring' || !ready) {
    return <BrandedLoading />;
  }

  return <>{children}</>;
}

export default function RootLayout() {
  const theme = usePreferences((state) => themes[state.theme]);

  useEffect(() => {
    void usePrinterStore.getState().load();
  }, []);

  return (
    <SafeAreaProvider>
      <I18nProvider>
        <ThemeProvider value={theme.navigation}>
          <View className="flex-1" style={[theme.style, { backgroundColor: theme.navigation.colors.background }]}>
            <StatusBar style={theme.navigation.dark ? 'light' : 'dark'} />
            <AuthGate>
              <Stack screenOptions={{ headerShown: false }} />
            </AuthGate>
          </View>
        </ThemeProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
