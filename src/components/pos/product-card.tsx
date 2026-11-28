import { memo, useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { useI18n } from '@/i18n';
import { cn, formatIDR } from '@/lib/utils';
import type { Product } from '@/types';

interface ProductCardProps {
  product: Product;
  width: number;
  availableStock: number;
  added?: boolean;
  onPress(product: Product): void;
}

const SPRING = { stiffness: 340, damping: 22, mass: 0.9 };

function ProductCardImpl({
  product,
  width,
  availableStock: stock,
  added,
  onPress,
}: ProductCardProps) {
  const { t } = useI18n();
  const activeSkus = (product.skus ?? []).filter((sku) => sku.is_active);
  const price = activeSkus.length > 0
    ? activeSkus.reduce((min, sku) => Math.min(min, sku.selling_price), activeSkus[0].selling_price)
    : product.selling_price;
  const disabled = stock <= 0;

  const [scale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!added) return;
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.04, useNativeDriver: true, ...SPRING }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, ...SPRING }),
    ]).start();
  }, [added, scale]);

  return (
    <Animated.View style={{ width, transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => onPress(product)}
        onPressIn={() => {
          if (disabled) return;
          Animated.spring(scale, { toValue: 0.95, useNativeDriver: true, ...SPRING }).start();
        }}
        onPressOut={() => {
          Animated.spring(scale, { toValue: 1, useNativeDriver: true, ...SPRING }).start();
        }}
        className={cn(
          'w-full gap-1 rounded-xl border border-border bg-card p-3',
          disabled && 'bg-muted',
        )}
      >
      <Text numberOfLines={2} className="text-sm font-medium">
        {product.name}
      </Text>
      {product.category_name ? (
        <Text variant="muted" numberOfLines={1} className="text-xs">
          {product.category_name}
        </Text>
      ) : null}
      <Text className="text-base font-semibold tabular-nums">{formatIDR(price)}</Text>
      <View className="mt-1">
        <Badge variant={disabled ? 'destructive' : 'secondary'}>
          {disabled ? t('pos.outOfStock') : t('pos.stock', { count: stock })}
        </Badge>
      </View>
      </Pressable>
    </Animated.View>
  );
}

export const ProductCard = memo(ProductCardImpl);
