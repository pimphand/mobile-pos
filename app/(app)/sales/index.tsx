import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Text } from '@/components/ui/text';
import { EmptyState, PageHeader } from '@/components/layout/screen';
import { listLowStock, listSales } from '@/api/sales';
import { toApiError, type ApiError } from '@/api/errors';
import { useI18n } from '@/i18n';
import { can } from '@/lib/rbac';
import { salesDateRange, type SalesRange } from '@/lib/sales-range';
import { formatIDR, formatShortDateTime } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth';
import type { LowStockProduct, Sale } from '@/types';

type StatusFilter = 'ALL' | 'PENDING' | 'PAID' | 'REFUNDED' | 'CANCELLED';

function statusVariant(status: string): 'secondary' | 'outline' | 'destructive' {
  if (status === 'PAID') return 'secondary';
  if (status === 'CANCELLED') return 'destructive';
  return 'outline';
}

export default function SalesScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const storeId = user?.store_id;
  const canReadLowStock = can(user, 'inventory.read');
  const requestSeq = useRef(0);

  const [sales, setSales] = useState<Sale[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [range, setRange] = useState<SalesRange>('today');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [lowStock, setLowStock] = useState<LowStockProduct[]>([]);

  const loadLowStock = useCallback(async () => {
    if (!storeId || !canReadLowStock) {
      setLowStock([]);
      return;
    }
    try {
      setLowStock(await listLowStock(storeId));
    } catch {
      setLowStock([]);
    }
  }, [storeId, canReadLowStock]);

  const loadSales = useCallback(
    async (targetPage = 1, append = false) => {
      if (!storeId) return;
      const requestId = ++requestSeq.current;
      setLoading(true);
      setError(null);

      try {
        const result = await listSales({
          store_id: storeId,
          status: status === 'ALL' ? undefined : status,
          ...salesDateRange(range),
          page: targetPage,
          per_page: 20,
        });

        if (requestId !== requestSeq.current) return;
        setSales((previous) => (append ? [...previous, ...result.sales] : result.sales));
        setTotal(result.total_count);
        setPage(result.page);
      } catch (cause) {
        if (requestId !== requestSeq.current) return;
        setError(toApiError(cause));
      } finally {
        if (requestId === requestSeq.current) setLoading(false);
      }
    },
    [storeId, status, range],
  );

  useFocusEffect(
    useCallback(() => {
      void loadSales(1, false);
      void loadLowStock();
      return () => {
        // Abaikan respons lama saat filter berubah atau layar ditinggalkan.
        requestSeq.current += 1;
      };
    }, [loadSales, loadLowStock]),
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return sales;
    return sales.filter(
      (sale) =>
        sale.invoice_number.toLowerCase().includes(needle) ||
        (sale.customer_name ?? '').toLowerCase().includes(needle),
    );
  }, [sales, query]);

  const denied = error?.code === 'PERMISSION_DENIED';

  const statusOptions = [
    { value: 'ALL' as const, label: t('sales.statusAll') },
    { value: 'PENDING' as const, label: t('sales.status.PENDING') },
    { value: 'PAID' as const, label: t('sales.status.PAID') },
    { value: 'REFUNDED' as const, label: t('sales.status.REFUNDED') },
    { value: 'CANCELLED' as const, label: t('sales.status.CANCELLED') },
  ];

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-background">
      <ScrollView
        contentContainerClassName="gap-4 p-4 pb-8"
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={loading && sales.length > 0}
            onRefresh={() => {
              void loadSales(1, false);
              void loadLowStock();
            }}
          />
        }
      >
        <PageHeader
          title={t('sales.title')}
          subtitle={t('sales.subtitle')}
        />

        <View className="flex-row gap-3">
          <Select<StatusFilter>
            label={t('sales.filterStatus')}
            value={status}
            options={statusOptions}
            onChange={setStatus}
            className="flex-1"
          />
          <Select<SalesRange>
            label={t('sales.filterRange')}
            value={range}
            options={[
              { value: 'today', label: t('sales.rangeToday') },
              { value: 'week', label: t('sales.rangeWeek') },
              { value: 'all', label: t('sales.rangeAll') },
            ]}
            onChange={(value) => setRange(value)}
            className="flex-1"
          />
        </View>

        <Input
          value={query}
          onChangeText={setQuery}
          accessibilityLabel={t('sales.searchPlaceholder')}
          placeholder={t('sales.searchPlaceholder')}
          returnKeyType="search"
          autoCapitalize="none"
        />

        {lowStock.length > 0 ? (
          <Card>
            <CardContent>
              <Text variant="subtitle">{t('sales.lowStockTitle')}</Text>
              {lowStock.slice(0, 5).map((product) => (
                <View
                  key={product.product_id}
                  className="flex-row items-center justify-between gap-2 border-b border-border pb-2"
                >
                  <View className="flex-1">
                    <Text className="text-sm">{product.product_name}</Text>
                    <Text variant="muted">
                      {t('sales.lowStockLine', {
                        stock: product.total_stock,
                        minimum: product.minimum_stock,
                      })}
                    </Text>
                  </View>
                  <Badge variant="destructive">{product.total_stock}</Badge>
                </View>
              ))}
            </CardContent>
          </Card>
        ) : null}

        {!denied ? (
          <Text variant="muted">{t('sales.totalCount', { count: total })}</Text>
        ) : null}

        {error && !denied ? (
          <EmptyState
            title={t('sales.detailError')}
            body={error.code === 'UNAVAILABLE' ? t('pay.errorNetwork') : t('pay.errorGeneric')}
            action={
              <Button icon="refresh-cw" size="sm" variant="outline" disabled={loading} onPress={() => void loadSales(1, false)}>
                {t('common.retry')}
              </Button>
            }
          />
        ) : null}

        {denied ? (
          <EmptyState title={t('sales.readDenied')} body={t('sales.readDeniedBody')} />
        ) : null}

        {loading && sales.length === 0 ? (
          <View className="items-center py-8">
            <ActivityIndicator />
          </View>
        ) : null}

        {!loading && !error && filtered.length === 0 ? (
          <EmptyState
            title={t('sales.emptyTitle')}
            body={t('sales.emptyFiltered')}
            action={query.trim() ? (
              <Button icon="x" size="sm" variant="outline" onPress={() => setQuery('')}>
                {t('common.clearSearch')}
              </Button>
            ) : undefined}
          />
        ) : null}

        {filtered.map((sale) => (
          <Pressable
            key={sale.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/sales/[id]', params: { id: sale.id } })}
            className="gap-2 rounded-xl border border-border bg-card p-4"
          >
            <View className="flex-row items-start justify-between gap-2">
              <Text className="font-medium">{sale.invoice_number}</Text>
              <Badge variant={statusVariant(sale.status)}>
                {sale.status === 'PAID'
                  ? t('sales.status.PAID')
                  : sale.status === 'REFUNDED'
                    ? t('sales.status.REFUNDED')
                    : sale.status === 'CANCELLED'
                      ? t('sales.status.CANCELLED')
                      : sale.status}
              </Badge>
            </View>
            <Text variant="muted">
              {formatShortDateTime(sale.created_at, locale)} ·{' '}
              {sale.customer_name || t('sales.walkIn')}
            </Text>
            <View className="flex-row items-center justify-between">
              <Text variant="muted">
                {t('pos.itemCount', { count: sale.item_count ?? 0 })}
              </Text>
              <Text className="font-semibold">{formatIDR(sale.grand_total)}</Text>
            </View>
            {sale.invoice_number.startsWith('OFFLINE-') ? (
              <Text className="text-xs text-destructive">{t('sales.offlineInvoice')}</Text>
            ) : null}
          </Pressable>
        ))}

        {!denied && sales.length < total ? (
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onPress={() => void loadSales(page + 1, true)}
          >
            {loading ? t('common.loading') : t('sales.loadMore')}
          </Button>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
