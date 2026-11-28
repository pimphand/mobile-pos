import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, FlatList, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, useFocusEffect } from 'expo-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { EmptyState, PageHeader } from '@/components/layout/screen';
import { CartSheet } from '@/components/pos/cart-sheet';
import { CustomerSheet } from '@/components/pos/customer-sheet';
import { HoldSheet } from '@/components/pos/hold-sheet';
import { PaymentSheet, type PaymentResult } from '@/components/pos/payment-sheet';
import { ProductCard } from '@/components/pos/product-card';
import { ReceiptDialog, type ReceiptData } from '@/components/pos/receipt-dialog';
import { ShiftStatusBar } from '@/components/pos/shift-status-bar';
import { clearProductCache, listProductsCached } from '@/api/products';
import { getSettings } from '@/api/settings';
import { toApiError, type ApiError } from '@/api/errors';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { useI18n } from '@/i18n';
import { availableStock, calculateTotals } from '@/lib/cart';
import { formatIDR } from '@/lib/utils';
import {
  loadCatalog,
  loadSettingsSnapshot,
  saveCatalog,
  saveSettingsSnapshot,
} from '@/storage/cache';
import { useAuthStore } from '@/stores/auth';
import { useCartStore } from '@/stores/cart';
import { useConnectivityStore } from '@/stores/connectivity';
import { useHoldsStore } from '@/stores/holds';
import { useShiftStore } from '@/stores/shift';
import { useSyncStore } from '@/stores/sync';
import type { Product, ProductSKU, StoreInfo, StoreSettings } from '@/types';

export default function PosScreen() {
  const { t } = useI18n();
  const { width, useSideLayout } = useBreakpoint();

  const shift = useShiftStore((state) => state.shift);
  const shiftStatus = useShiftStore((state) => state.status);
  const refreshShift = useShiftStore((state) => state.refresh);
  const shiftOpen = shift?.status === 'OPEN';

  const items = useCartStore((state) => state.items);
  const taxRate = useCartStore((state) => state.taxRate);
  const discount = useCartStore((state) => state.discount);
  const customer = useCartStore((state) => state.customer);
  const setDefaultTaxRate = useCartStore((state) => state.setDefaultTaxRate);
  const addItem = useCartStore((state) => state.addItem);
  const clearCart = useCartStore((state) => state.clear);
  const loadHolds = useHoldsStore((state) => state.load);
  const holds = useHoldsStore((state) => state.holds);
  const offline = useConnectivityStore((state) => state.offline);
  const queuedCount = useSyncStore((state) => state.entries.length);
  const loadQueue = useSyncStore((state) => state.load);

  const [catalogWidth, setCatalogWidth] = useState(0);
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<ApiError | null>(null);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [storeInfo, setStoreInfo] = useState<StoreInfo | null>(null);

  const [cartOpen, setCartOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [skuTarget, setSkuTarget] = useState<Product | null>(null);
  const [addedProductId, setAddedProductId] = useState<string | null>(null);
  const addedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [cartPulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    return () => {
      if (addedTimer.current) clearTimeout(addedTimer.current);
    };
  }, []);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [holdsOpen, setHoldsOpen] = useState(false);

  const totals = calculateTotals(items, taxRate, discount);

  const loadProducts = useCallback(async (term?: string) => {
    setLoading(true);
    setCatalogError(null);
    const storeId = useAuthStore.getState().user?.store_id;

    try {
      const next = await listProductsCached(term);
      setProducts(next);
      // Cache penuh hanya dari katalog tanpa filter; hasil pencarian tidak boleh
      // menimpa snapshot offline dengan sebagian produk.
      if (storeId && !term?.trim()) {
        // Cache adalah best-effort: kegagalan SQLite tidak boleh menggagalkan katalog.
        await saveCatalog(storeId, next).catch(() => undefined);
      }
    } catch (cause) {
      const apiError = toApiError(cause);

      if (apiError.code === 'UNAVAILABLE' && storeId) {
        const cached = await loadCatalog(storeId).catch(() => []);
        if (cached.length > 0) {
          const needle = term?.trim().toLowerCase();
          setProducts(
            needle
              ? cached.filter((product) => product.name.toLowerCase().includes(needle))
              : cached,
          );
          setCatalogError(apiError);
          return;
        }
      }

      setCatalogError(apiError);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const storeId = useAuthStore.getState().user?.store_id;
      try {
        const result = await getSettings();
        setSettings(result.settings);
        setStoreInfo(result.storeInfo);
        if (storeId) {
          await saveSettingsSnapshot(storeId, result.settings, result.storeInfo).catch(
            () => undefined,
          );
        }
        if (useCartStore.getState().items.length === 0 && result.settings) {
          setDefaultTaxRate(result.settings.tax_rate);
        }
      } catch {
        if (storeId) {
          const cached = await loadSettingsSnapshot(storeId).catch(() => null);
          if (cached) {
            setSettings(cached.settings);
            setStoreInfo(cached.storeInfo);
            if (useCartStore.getState().items.length === 0 && cached.settings) {
              setDefaultTaxRate(cached.settings.tax_rate);
            }
          }
        }
        // Pajak tetap memakai default 11% bila cache juga tidak ada.
      }
    })();
  }, [loadProducts, setDefaultTaxRate]);

  useEffect(() => {
    void loadHolds();
    void loadQueue();
  }, [loadHolds, loadQueue]);

  // Pencarian realtime: jalankan 300 ms setelah pengetikan berhenti.
  useEffect(() => {
    const timer = setTimeout(() => void loadProducts(query), 300);
    return () => clearTimeout(timer);
  }, [query, loadProducts]);

  useFocusEffect(
    useCallback(() => {
      void refreshShift();
    }, [refreshShift]),
  );

  const gridWidth = catalogWidth || width;
  const gridPadding = 16;
  const gridGap = 12;
  const columns = Math.min(5, Math.max(2, Math.floor((gridWidth - 2 * gridPadding + gridGap) / (152 + gridGap))));
  const cardWidth = Math.max(0, Math.floor((gridWidth - 2 * gridPadding - gridGap * (columns - 1)) / columns));

  const skuOptions = (skuTarget?.skus ?? []).filter(
    (sku) => sku.is_active && sku.stock > 0,
  );

  const markAdded = useCallback((productId: string) => {
    setAddedProductId(productId);
    if (addedTimer.current) clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => {
      setAddedProductId((current) => (current === productId ? null : current));
    }, 450);

    Animated.sequence([
      Animated.spring(cartPulse, { toValue: 1.12, useNativeDriver: true, stiffness: 340, damping: 22, mass: 0.9 }),
      Animated.spring(cartPulse, { toValue: 1, useNativeDriver: true, stiffness: 340, damping: 22, mass: 0.9 }),
    ]).start();
  }, [cartPulse]);

  const addSku = useCallback((product: Product, sku: ProductSKU, barcode?: string) => {
    if (availableStock(sku.stock, sku.id, useCartStore.getState().items) <= 0) {
      return false;
    }
    addItem({
      key: sku.id,
      productId: product.id,
      skuId: sku.id,
      name: sku.variant ? `${product.name} · ${sku.variant}` : product.name,
      skuCode: sku.sku,
      unitPrice: sku.selling_price,
      stock: sku.stock,
      // Barcode SKU ikut disimpan agar struk bisa mencetaknya walau item
      // ditambahkan lewat ketuk, bukan pindai (show_item_barcode).
      barcode: barcode || sku.barcode || undefined,
    });
    markAdded(product.id);
    return true;
  }, [addItem, markAdded]);

  const addProduct = useCallback((product: Product) => {
    if (!shiftOpen) return;

    const activeSkus = (product.skus ?? []).filter(
      (sku) => sku.is_active && sku.stock > 0,
    );

    if (activeSkus.length > 1) {
      setSkuTarget(product);
      return;
    }

    const sku = activeSkus[0];
    if (sku) {
      addSku(product, sku);
      return;
    }

    // Produk dengan varian tidak boleh ditambahkan sebagai produk tanpa SKU.
    if (product.skus?.length) return;

    addItem({
      key: product.id,
      productId: product.id,
      name: product.name,
      unitPrice: product.selling_price,
      stock: product.stock,
    });
    markAdded(product.id);
  }, [shiftOpen, addItem, addSku, markAdded]);

  function handlePaid(result: PaymentResult) {
    clearProductCache();
    setReceipt({
      ...result,
      lines: items,
      taxRate,
      discount: totals.discount,
      customerName: customer?.name,
      storeName: storeInfo?.name,
      storeAddress: storeInfo?.address,
      storePhone: storeInfo?.phone,
      cashierName: result.sale.cashier_name,
      settings,
    });
    setReceiptOpen(true);
    clearCart();
    void loadProducts(query);
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-background">
      <View className="gap-3 px-4 pt-2" onLayout={(event) => setCatalogWidth(event.nativeEvent.layout.width)}>
        <PageHeader
          title={t('pos.title')}
          subtitle={useSideLayout ? undefined : t('pos.subtitle')}
          right={
            shiftOpen ? (
              <View className="flex-row items-center gap-2">
                <Link href="/shift" asChild>
                  <Button icon="lock" variant="outline" size="sm" textClassName="text-sm">
                    {t('shift.closeAction')}
                  </Button>
                </Link>
              </View>
            ) : undefined
          }
        />
        {shift && shift.status === 'OPEN' ? <ShiftStatusBar shift={shift} /> : null}

        {offline ? (
          <View className="flex-row items-center gap-3 rounded-lg border border-border bg-secondary p-3">
            <View className="flex-1 gap-0.5">
              <Text className="text-sm font-medium">{t('offline.banner')}</Text>
              <Text variant="muted">
                {t('offline.queueCount', { count: queuedCount })}
              </Text>
            </View>
            <Link href="/sync" asChild>
              <Button icon="refresh-cw" size="sm" variant="outline">
                {t('offline.openSync')}
              </Button>
            </Link>
          </View>
        ) : null}

        {shiftOpen ? (
          <View className="flex-row items-center gap-2">
            <Input
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
              accessibilityLabel={t('pos.searchPlaceholder')}
              placeholder={t('pos.searchPlaceholder')}
              className="min-w-0 flex-1"
            />
            <Button
              icon="list"
              size="sm"
              variant="outline"
              onPress={() => setHoldsOpen(true)}
            >
              {t('pos.restoreHolds', { count: holds.length })}
            </Button>
          </View>
        ) : null}
      </View>

      {!shiftOpen ? (
        shiftStatus === 'ready' ? (
          <View className="flex-1 justify-center p-4">
            <EmptyState
              title={t('pos.shiftClosedTitle')}
              body={t('pos.shiftClosedBody')}
              action={
                <Link href="/shift" asChild>
                  <Button icon="unlock">{t('pos.openShift')}</Button>
                </Link>
              }
            />
          </View>
        ) : (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator />
          </View>
        )
      ) : loading && products.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </View>
      ) : (
        <FlatList
          key={`catalog-${columns}`}
          data={products}
          extraData={items}
          keyExtractor={(product) => product.id}
          numColumns={columns}
          columnWrapperStyle={{ gap: gridGap }}
          contentContainerStyle={{ padding: gridPadding, gap: gridGap, paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              width={cardWidth}
              availableStock={
                item.skus?.length
                  ? item.skus.filter((sku) => sku.is_active).reduce(
                      (sum, sku) => sum + availableStock(sku.stock, sku.id, items),
                      0,
                    )
                  : availableStock(item.stock, item.id, items)
              }
              added={addedProductId === item.id}
              onPress={addProduct}
            />
          )}
          ListEmptyComponent={
            catalogError ? (
              <EmptyState
                title={t('pos.catalogError')}
                body={catalogError.code === 'UNAVAILABLE' ? t('pay.errorNetwork') : t('pay.errorGeneric')}
                action={<Button icon="refresh-cw" size="sm" onPress={() => void loadProducts(query)}>{t('common.retry')}</Button>}
              />
            ) : (
              <EmptyState
                title={t('pos.catalogEmptyTitle')}
                body={t('pos.catalogEmptyBody')}
                action={query.trim() ? (
                  <Button icon="x" size="sm" variant="outline" onPress={() => setQuery('')}>
                    {t('common.clearSearch')}
                  </Button>
                ) : undefined}
              />
            )
          }
        />
      )}

      {shiftOpen && items.length > 0 ? (
        <View className="border-t border-border bg-background px-4 py-3">
          <Animated.View style={{ transform: [{ scale: cartPulse }] }}>
            <Button icon="shopping-cart" onPress={() => setCartOpen(true)}>
              <View className="flex-1 flex-row flex-wrap items-center justify-between gap-x-3">
                <Text className="text-primary-foreground">
                  {t('pos.cart')} · {t('pos.itemCount', { count: totals.itemCount })}
                </Text>
                <Text className="font-semibold tabular-nums text-primary-foreground">
                  {formatIDR(totals.total)}
                </Text>
              </View>
            </Button>
          </Animated.View>
        </View>
      ) : null}

      <CartSheet
        open={cartOpen}
        onOpenChange={setCartOpen}
        onCheckout={() => {
          setCartOpen(false);
          setPayOpen(true);
        }}
        onOpenCustomer={() => {
          setCartOpen(false);
          setCustomerOpen(true);
        }}
        onOpenHolds={() => {
          setCartOpen(false);
          setHoldsOpen(true);
        }}
        shiftOpen={shiftOpen}
      />

      <PaymentSheet
        open={payOpen}
        onOpenChange={setPayOpen}
        lines={items}
        totals={totals}
        taxRate={taxRate}
        customer={customer}
        onSuccess={handlePaid}
      />

      <ReceiptDialog
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        receipt={receipt}
      />

      <CustomerSheet open={customerOpen} onOpenChange={setCustomerOpen} />
      <HoldSheet open={holdsOpen} onOpenChange={setHoldsOpen} />

      <Sheet
        open={Boolean(skuTarget)}
        onOpenChange={(open) => {
          if (!open) setSkuTarget(null);
        }}
        title={t('pos.skuTitle')}
      >
        <ScrollView contentContainerClassName="gap-2">
          {skuOptions.map((sku) => {
            const remaining = availableStock(sku.stock, sku.id, items);
            return (
              <Pressable
                key={sku.id}
                accessibilityRole="button"
                disabled={remaining <= 0}
                accessibilityState={{ disabled: remaining <= 0 }}
                onPress={() => {
                  if (skuTarget) addSku(skuTarget, sku);
                  setSkuTarget(null);
                }}
                className={`flex-row items-center justify-between rounded-md border border-border p-3 ${remaining <= 0 ? 'opacity-50' : ''}`}
              >
                <View className="flex-1 gap-1 pr-2">
                  <Text>{sku.variant || sku.sku}</Text>
                  <Text variant="muted">{t('pos.stock', { count: remaining })}</Text>
                </View>
                <Text>{formatIDR(sku.selling_price)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </Sheet>
    </SafeAreaView>
  );
}
