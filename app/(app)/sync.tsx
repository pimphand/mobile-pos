import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { EmptyState, PageHeader, Screen } from '@/components/layout/screen';
import { useI18n } from '@/i18n';
import type { OfflineSaleRecord } from '@/lib/offline';
import { formatIDR } from '@/lib/utils';
import { useConnectivityStore } from '@/stores/connectivity';
import { useSyncStore } from '@/stores/sync';

function statusVariant(status: OfflineSaleRecord['status']): 'secondary' | 'outline' | 'destructive' {
  if (status === 'failed') return 'destructive';
  if (status === 'syncing') return 'secondary';
  return 'outline';
}

export default function SyncScreen() {
  const { t, locale } = useI18n();
  const entries = useSyncStore((state) => state.entries);
  const loading = useSyncStore((state) => state.loading);
  const syncing = useSyncStore((state) => state.syncing);
  const error = useSyncStore((state) => state.error);
  const lastInvoice = useSyncStore((state) => state.lastInvoice);
  const load = useSyncStore((state) => state.load);
  const syncAll = useSyncStore((state) => state.syncAll);
  const retry = useSyncStore((state) => state.retry);
  const remove = useSyncStore((state) => state.remove);
  const offline = useConnectivityStore((state) => state.offline);

  const [deleteTarget, setDeleteTarget] = useState<OfflineSaleRecord | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const pending = entries.filter((entry) => entry.status !== 'failed').length;
  const failed = entries.filter((entry) => entry.status === 'failed').length;

  async function runSyncAll() {
    setNotice(null);
    const result = await syncAll(true);
    if (result.synced > 0) {
      setNotice(t('sync.syncedCount', { count: result.synced }));
    } else if (result.failed > 0) {
      setNotice(t('sync.failedCount', { count: result.failed }));
    }
  }

  async function runRetry(id: string) {
    setNotice(null);
    const success = await retry(id);
    if (success) setNotice(t('sync.syncedCount', { count: 1 }));
  }

  function formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString(locale === 'id' ? 'id-ID' : 'en-US', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  return (
    <Screen>
      <PageHeader
        title={t('sync.title')}
        subtitle={t('sync.subtitle')}
        right={
          <Button
            size="sm"
            disabled={syncing || pending === 0 || offline}
            onPress={() => void runSyncAll()}
          >
            {syncing ? t('sync.syncing') : t('sync.syncAll')}
          </Button>
        }
      />

      <Text variant="muted">{t('sync.description')}</Text>

      {offline ? (
        <Text className="rounded-lg border border-border bg-secondary p-3 text-sm">
          {t('sync.offlineBanner')}
        </Text>
      ) : null}

      <View className="flex-row gap-2">
        <Card className="flex-1 p-3">
          <Text variant="muted">{t('sync.pending')}</Text>
          <Text className="text-xl font-semibold">{pending}</Text>
        </Card>
        <Card className="flex-1 p-3">
          <Text variant="muted">{t('sync.failed')}</Text>
          <Text className="text-xl font-semibold">{failed}</Text>
        </Card>
        <Card className="flex-1 p-3">
          <Text variant="muted">{t('sync.total')}</Text>
          <Text className="text-xl font-semibold">{entries.length}</Text>
        </Card>
      </View>

      {lastInvoice ? (
        <Text className="text-sm">{t('sync.lastSynced', { invoice: lastInvoice })}</Text>
      ) : null}
      {notice ? <Text className="text-sm">{notice}</Text> : null}
      {error ? (
        <Text className="text-sm text-destructive">
          {error.code === 'UNAVAILABLE'
            ? t('pay.errorNetwork')
            : error.code === 'PERMISSION_DENIED'
              ? t('sales.permissionDenied')
              : error.message}
        </Text>
      ) : null}

      {loading && entries.length === 0 ? (
        <View className="items-center py-8">
          <ActivityIndicator />
        </View>
      ) : null}

      {!loading && entries.length === 0 ? (
        <EmptyState title={t('sync.emptyTitle')} body={t('sync.emptyBody')} />
      ) : null}

      {entries.map((entry) => (
        <Card key={entry.id}>
          <CardContent>
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1 gap-0.5">
                <Text className="font-medium">{entry.id.slice(0, 8).toUpperCase()}</Text>
                <Text variant="muted">{formatDate(entry.created_at)}</Text>
              </View>
              <Badge variant={statusVariant(entry.status)}>
                {entry.status === 'failed'
                  ? t('sync.status.failed')
                  : entry.status === 'syncing'
                    ? t('sync.status.syncing')
                    : t('sync.status.pending')}
              </Badge>
            </View>

            <View className="flex-row justify-between gap-2">
              <Text variant="muted">{t('sync.customer')}</Text>
              <Text className="shrink text-right">
                {entry.customer_name || t('sales.walkIn')}
              </Text>
            </View>
            <View className="flex-row justify-between gap-2">
              <Text variant="muted">{t('sync.attempts', { count: entry.attempts })}</Text>
              <Text className="font-semibold">{formatIDR(entry.totals.total)}</Text>
            </View>

            {entry.items.length > 0 ? (
              <Text variant="muted" numberOfLines={2}>
                {entry.items
                  .map((item) => `${item.quantity}× ${item.name}`)
                  .join(', ')}
              </Text>
            ) : null}

            {entry.error ? (
              <Text className="text-sm text-destructive">
                {t('sync.lastError', {
                  message:
                    entry.error === 'SYNC_INTERRUPTED'
                      ? t('sync.interrupted')
                      : entry.error,
                })}
              </Text>
            ) : null}
            {entry.last_attempt_at ? (
              <Text variant="muted">
                {t('sync.lastAttempt', { time: formatDate(entry.last_attempt_at) })}
              </Text>
            ) : null}

            <View className="flex-row gap-2">
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                disabled={syncing || offline}
                onPress={() => void runRetry(entry.id)}
              >
                {t('sync.retry')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={syncing}
                onPress={() => setDeleteTarget(entry)}
              >
                {t('sync.delete')}
              </Button>
            </View>
          </CardContent>
        </Card>
      ))}

      <Text variant="muted">{t('sync.autoHint')}</Text>
      <Text variant="muted">{t('sync.duplicateHint')}</Text>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t('sync.deleteTitle')}
        description={t('sync.deleteBody')}
        confirmLabel={t('sync.delete')}
        cancelLabel={t('common.cancel')}
        destructive
        onConfirm={() => {
          if (deleteTarget) void remove(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </Screen>
  );
}
