import { Pressable, View } from 'react-native';
import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { useI18n } from '@/i18n';
import { cn, formatIDR } from '@/lib/utils';
import type { Product } from '@/types';

interface ProductCardProps {
  product: Product;
  width: number;
  onPress(product: Product): void;
}

export function ProductCard({ product, width, onPress }: ProductCardProps) {
  const { t } = useI18n();
  const activeSkus = (product.skus ?? []).filter((sku) => sku.is_active);
  const stock = activeSkus.length > 0
    ? activeSkus.reduce((sum, sku) => sum + sku.stock, 0)
    : product.stock;
  const price = activeSkus.length > 0
    ? activeSkus.reduce((min, sku) => Math.min(min, sku.selling_price), activeSkus[0].selling_price)
    : product.selling_price;
  const disabled = stock <= 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={product.name}
      disabled={disabled}
      onPress={() => onPress(product)}
      style={{ width }}
      className={cn(
        'gap-1 rounded-xl border border-border bg-card p-3',
        disabled && 'opacity-50',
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
      <Text className="text-sm font-semibold">{formatIDR(price)}</Text>
      <View className="mt-1">
        <Badge variant={disabled ? 'destructive' : 'secondary'}>
          {disabled ? t('pos.outOfStock') : t('pos.stock', { count: stock })}
        </Badge>
      </View>
    </Pressable>
  );
}
