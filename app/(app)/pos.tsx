import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, FlatList, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, useFocusEffect } from 'expo-router';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { EmptyState, PageHeader } from '@/components/layout/screen';
import { BarcodeScannerSheet } from '@/components/pos/barcode-scanner-sheet';
import { CartSheet } from '@/components/pos/cart-sheet';
import { CustomerSheet } from '@/components/pos/customer-sheet';
import { HoldSheet } from '@/components/pos/hold-sheet';
import { PaymentSheet, type PaymentResult } from '@/components/pos/payment-sheet';
import { ProductCard } from '@/components/pos/product-card';
import { ReceiptDialog, type ReceiptData } from '@/components/pos/receipt-dialog';
import { ShiftStatusBar } from '@/components/pos/shift-status-bar';
import { getProduct, getSkuByBarcode, listProducts } from '@/api/products';
import { getSettings } from '@/api/settings';
import { toApiError, type ApiError } from '@/api/errors';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { useI18n } from '@/i18n';
import { availableStock, calculateTotals } from '@/lib/cart';
import { normalizeBarcodeCandidates } from '@/lib/holds';
import { formatIDR } from '@/lib/utils';
import {
  findCachedSkuByBarcode,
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
  const { width, isMedium, isExpanded } = useBreakpoint();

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
  const offline = useConnectivityStore((state) => state.offline);
  const queuedCount = useSyncStore((state) => state.entries.length);
  const loadQueue = useSyncStore((state) => state.load);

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
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const totals = calculateTotals(items, taxRate, discount);

  const loadProducts = useCallback(async (term?: string) => {
    setLoading(true);
    setCatalogError(null);
    const storeId = useAuthStore.getState().user?.store_id;

    try {
      const next = await listProducts(term);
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
    void loadProducts();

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

  useFocusEffect(
    useCallback(() => {
      void refreshShift();
    }, [refreshShift]),
  );

  const columns = isExpanded ? 4 : isMedium ? 3 : 2;
  const cardWidth = useMemo(() => {
    const horizontalPadding = 16 * 2;
    const gap = 12 * (columns - 1);
    return Math.floor((width - horizontalPadding - gap) / columns);
  }, [width, columns]);

  const skuOptions = (skuTarget?.skus ?? []).filter(
    (sku) => sku.is_active && sku.stock > 0,
  );

  function markAdded(productId: string) {
    setAddedProductId(productId);
    if (addedTimer.current) clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => {
      setAddedProductId((current) => (current === productId ? null : current));
    }, 450);

    Animated.sequence([
      Animated.spring(cartPulse, { toValue: 1.12, useNativeDriver: true, stiffness: 340, damping: 22, mass: 0.9 }),
      Animated.spring(cartPulse, { toValue: 1, useNativeDriver: true, stiffness: 340, damping: 22, mass: 0.9 }),
    ]).start();
  }

  function addSku(product: Product, sku: ProductSKU, barcode?: string) {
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
      barcode,
    });
    markAdded(product.id);
    return true;
  }

  function addProduct(product: Product) {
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
  }

  function handlePaid(result: PaymentResult) {
    setReceipt({
      ...result,
      lines: items,
      taxRate,
      discount: totals.discount,
      customerName: customer?.name,
      storeName: storeInfo?.name,
      cashierName: result.sale.cashier_name,
      settings,
    });
    setReceiptOpen(true);
    clearCart();
    void loadProducts(query);
  }

  async function handleScan(raw: string) {
    setScanBusy(true);
    setScanError(null);

    try {
      let sku: ProductSKU | null = null;
      let lastError: unknown = null;

      for (const candidate of normalizeBarcodeCandidates(raw)) {
        try {
          sku = await getSkuByBarcode(candidate);
          break;
        } catch (cause) {
          lastError = cause;
          if (toApiError(cause).code !== 'NOT_FOUND') throw cause;
        }
      }

      if (!sku) throw lastError ?? new Error('BARCODE_NOT_FOUND');

      const product = await getProduct(sku.product_id);
      if (!product.is_active || !sku.is_active) {
        setScanError(t('scan.unavailable'));
        return;
      }
      if (availableStock(sku.stock, sku.id, useCartStore.getState().items) <= 0) {
        setScanError(t('scan.outOfStock'));
        return;
      }

      addSku(product, sku, raw.trim());
      setScannerOpen(false);
    } catch (cause) {
      const code = toApiError(cause).code;

      if (code === 'UNAVAILABLE') {
        const storeId = useAuthStore.getState().user?.store_id;
        if (storeId) {
          const hit = await findCachedSkuByBarcode(storeId, raw).catch(() => null);
          if (hit?.sku.is_active && hit.sku.stock > 0) {
            if (!addSku(hit.product, hit.sku, raw.trim())) {
              setScanError(t('scan.outOfStock'));
              return;
            }
            setScannerOpen(false);
            return;
          }
        }
      }

      setScanError(
        code === 'NOT_FOUND'
          ? t('scan.notFound')
          : code === 'UNAVAILABLE'
            ? t('scan.network')
            : t('scan.error'),
      );
    } finally {
      setScanBusy(false);
    }
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-background">
      <View className="gap-3 px-4 pt-2">
        <PageHeader
          title={t('pos.title')}
          subtitle={t('pos.subtitle')}
          right={
            shiftOpen ? (
              <View className="flex-row items-center gap-2">
                {/* <Badge variant="secondary">{t('pos.shiftOpen')}</Badge> */}
                <Link href="/shift" asChild>
                  <Button variant="destructive" size="sm" className="h-8 px-2.5" textClassName="text-xs">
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
              <Button size="sm" variant="outline">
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
              onSubmitEditing={() => void loadProducts(query)}
              returnKeyType="search"
              placeholder={t('pos.searchPlaceholder')}
              className="h-10 flex-1"
            />
            <Button
              size="sm"
              variant="secondary"
              onPress={() => void loadProducts(query)}
            >
              {t('pos.searchAction')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onPress={() => {
                setScanError(null);
                setScannerOpen(true);
              }}
            >
              {t('scan.button')}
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
                  <Button>{t('pos.openShift')}</Button>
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
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 24 }}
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
                action={<Button size="sm" onPress={() => void loadProducts(query)}>{t('common.retry')}</Button>}
              />
            ) : (
              <EmptyState
                title={t('pos.catalogEmptyTitle')}
                body={t('pos.catalogEmptyBody')}
              />
            )
          }
        />
      )}

      {shiftOpen && items.length > 0 ? (
        <View className="border-t border-border bg-background px-4 py-3">
          <Animated.View style={{ transform: [{ scale: cartPulse }] }}>
            <Button onPress={() => setCartOpen(true)}>
              <View className="flex-1 flex-row items-center justify-between">
                <Text className="text-primary-foreground">
                  {t('pos.cart')} · {t('pos.itemCount', { count: totals.itemCount })}
                </Text>
                <Text className="font-semibold text-primary-foreground">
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
      <BarcodeScannerSheet
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onScan={(code) => void handleScan(code)}
        busy={scanBusy}
        error={scanError}
      />

      <Sheet
        open={Boolean(skuTarget)}
        onOpenChange={(open) => {
          if (!open) setSkuTarget(null);
        }}
        title={t('pos.skuTitle')}
      >
        <View className="gap-2">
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
                <View className="gap-1">
                  <Text>{sku.variant || sku.sku}</Text>
                  <Text variant="muted">{t('pos.stock', { count: remaining })}</Text>
                </View>
                <Text>{formatIDR(sku.selling_price)}</Text>
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </SafeAreaView>
  );
}
