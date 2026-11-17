import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { cn } from '@/lib/utils';

/**
 * Props yang benar-benar dikirim Expo Router ke `tabBar`: cukup `state`,
 * `descriptors`, dan `navigateToTab`. Tidak bergantung pada tipe internal
 * @react-navigation agar tidak menambah dependensi hanya untuk tipe.
 */
interface TabRoute {
  key: string;
  name: string;
}

interface TabDescriptor {
  options: { title?: string };
}

interface AdaptiveTabBarProps {
  state: { index: number; routes: TabRoute[] };
  descriptors: Record<string, TabDescriptor | undefined>;
  navigateToTab(routeKey: string): void;
}

export function AdaptiveTabBar({ state, descriptors, navigateToTab }: AdaptiveTabBarProps) {
  const { isExpanded } = useBreakpoint();
  const insets = useSafeAreaInsets();

  const items = state.routes.map((route, index) => {
    const options = descriptors[route.key]?.options ?? {};
    const focused = state.index === index;

    return {
      key: route.key,
      label: options.title ?? route.name,
      focused,
      onPress: () => {
        if (!focused) {
          navigateToTab(route.key);
        }
      },
    };
  });

  if (isExpanded) {
    return (
      <View
        className="w-[88px] border-r border-border bg-background px-2 py-4"
        style={{
          paddingTop: Math.max(insets.top, 16),
          paddingBottom: Math.max(insets.bottom, 16),
        }}
      >
        <Text className="mb-4 text-center text-[10px] font-semibold text-muted-foreground">
          POS
        </Text>
        {items.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: item.focused }}
            onPress={item.onPress}
            className={cn(
              'mb-1 min-h-14 items-center justify-center rounded-lg px-1',
              item.focused && 'bg-secondary',
            )}
          >
            <Text
              className={cn(
                'text-center text-[11px]',
                item.focused ? 'font-medium text-foreground' : 'text-muted-foreground',
              )}
              numberOfLines={2}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
    );
  }

  return (
    <View
      className="flex-row border-t border-border bg-background"
      style={{ paddingBottom: insets.bottom }}
    >
      {items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: item.focused }}
          onPress={item.onPress}
          className="min-h-14 flex-1 items-center justify-center gap-1 py-2"
        >
          <View
            className={cn('h-1 w-8 rounded-full', item.focused ? 'bg-primary' : 'bg-transparent')}
          />
          <Text
            className={cn(
              'text-xs',
              item.focused ? 'font-medium text-foreground' : 'text-muted-foreground',
            )}
            numberOfLines={1}
          >
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
