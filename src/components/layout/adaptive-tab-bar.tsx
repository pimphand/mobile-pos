import { Pressable, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Text } from '@/components/ui/text';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { cn } from '@/lib/utils';

const tabIcons: Record<string, string> = { pos: '▦', sales: '▤', sync: '↻', settings: '⚙' };

export function AdaptiveTabBar({ state, descriptors, navigateToTab, emitter, insets }: BottomTabBarProps) {
  const { isExpanded } = useBreakpoint();

  const items = state.routes.map((route, index) => {
    const options = descriptors[route.key]?.options ?? {};
    const focused = state.index === index;

    return {
      key: route.key,
      label: options.title ?? route.name,
      accessibilityLabel: options.tabBarAccessibilityLabel ?? options.title ?? route.name,
      testID: options.tabBarButtonTestID,
      icon: tabIcons[route.name] ?? '•',
      focused,
      onPress: () => {
        const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (!focused && !event.defaultPrevented) {
          navigateToTab(route.key);
        }
      },
      onLongPress: () => emitter.emit({ type: 'tabLongPress', target: route.key }),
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
            accessibilityLabel={item.accessibilityLabel}
            testID={item.testID}
            onPress={item.onPress}
            onLongPress={item.onLongPress}
            className={cn(
              'mb-1 min-h-14 items-center justify-center rounded-lg px-1',
              item.focused && 'bg-secondary',
            )}
          >
            <Text accessible={false} className="text-xl">{item.icon}</Text>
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
      className="shrink-0 flex-row border-t border-border bg-background pt-2"
      style={{
        paddingBottom: Math.max(insets.bottom, 8),
        paddingLeft: Math.max(insets.left, 8),
        paddingRight: Math.max(insets.right, 8),
      }}
    >
      {items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: item.focused }}
          accessibilityLabel={item.accessibilityLabel}
          testID={item.testID}
          onPress={item.onPress}
          onLongPress={item.onLongPress}
          className="min-h-14 min-w-0 flex-1 items-center justify-center gap-1 px-1"
        >
          <View
            className={cn('h-8 w-14 items-center justify-center rounded-full', item.focused && 'bg-secondary')}
          >
            <Text accessible={false} className={cn('text-2xl leading-7', item.focused ? 'text-primary' : 'text-muted-foreground')}>
              {item.icon}
            </Text>
          </View>
          <Text
            className={cn(
              'text-center text-xs',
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
