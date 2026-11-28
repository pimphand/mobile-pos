import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import { AdaptiveTabBar } from '@/components/layout/adaptive-tab-bar';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { useI18n } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { useConnectivityStore } from '@/stores/connectivity';
import { useShiftStore } from '@/stores/shift';
import { useSyncStore } from '@/stores/sync';

/** Guard sesi. Guard shift ditambahkan pada F3. */
export default function AppTabsLayout() {
  const { useSideLayout } = useBreakpoint();
  const { t } = useI18n();
  const status = useAuthStore((state) => state.status);
  const loadQueue = useSyncStore((state) => state.load);
  const syncAll = useSyncStore((state) => state.syncAll);
  const refreshShift = useShiftStore((state) => state.refresh);

  const runSync = useCallback(
    async (force = false) => {
      await loadQueue();
      await syncAll(force);
    },
    [loadQueue, syncAll],
  );

  useEffect(() => {
    const timerRef: { current: ReturnType<typeof setInterval> | null } = { current: null };

    const startForegroundSync = () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        void syncAll();
      }, 60_000);
    };

    const stopForegroundSync = () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };

    void runSync();
    startForegroundSync();

    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        // Request ringan ini juga menyegarkan status online/offline dan gate shift
        // ketika app kembali dari background tanpa antrean offline.
        void refreshShift();
        void runSync();
        startForegroundSync();
      } else {
        stopForegroundSync();
      }
    });

    return () => {
      subscription.remove();
      stopForegroundSync();
    };
  }, [runSync, syncAll, refreshShift]);

  // Begitu ada respons server setelah offline, jangan tunggu timer 60 detik.
  useEffect(() => {
    let wasOffline = useConnectivityStore.getState().offline;
    return useConnectivityStore.subscribe((state) => {
      if (wasOffline && !state.offline) void runSync(true);
      wasOffline = state.offline;
    });
  }, [runSync]);

  if (status !== 'authenticated') {
    return <Redirect href="/login" />;
  }

  return (
    <Tabs
      tabBar={(props) => <AdaptiveTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: useSideLayout ? 'left' : 'bottom',
      }}
    >
      <Tabs.Screen name="pos" options={{ title: t('nav.pos') }} />
      <Tabs.Screen name="sales" options={{ title: t('nav.sales') }} />
      <Tabs.Screen name="sync" options={{ title: t('nav.sync') }} />
      <Tabs.Screen name="settings" options={{ title: t('nav.settings') }} />
    </Tabs>
  );
}
