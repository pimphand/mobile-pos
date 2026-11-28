import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Button } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

const tabIcons: Partial<Record<string, IconName>> = { pos: 'grid', sales: 'file-text', sync: 'refresh-cw', settings: 'settings' };

export function AdaptiveTabBar({ state, descriptors, navigateToTab, emitter, insets }: BottomTabBarProps) {
  const { useSideLayout } = useBreakpoint();
  const { t } = useI18n();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const items = state.routes.map((route, index) => {
    const options = descriptors[route.key]?.options ?? {};
    const focused = state.index === index;

    return {
      key: route.key,
      label: options.title ?? route.name,
      accessibilityLabel: options.tabBarAccessibilityLabel ?? options.title ?? route.name,
      testID: options.tabBarButtonTestID,
      icon: tabIcons[route.name] ?? 'circle',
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

  const tabs = items.map((item) => (
    <Pressable
      key={item.key}
      accessibilityRole="tab"
      accessibilityState={{ selected: item.focused }}
      aria-selected={item.focused}
      accessibilityLabel={item.accessibilityLabel}
      testID={item.testID}
      onPress={item.onPress}
      onLongPress={item.onLongPress}
      className={cn(
        'min-h-14 min-w-0 items-center justify-center gap-1 rounded-lg px-1 py-1.5 active:bg-muted',
        !useSideLayout && 'flex-1',
        item.focused && 'bg-secondary',
      )}
    >
      <Icon name={item.icon} size={20} className={item.focused ? 'text-primary' : 'text-muted-foreground'} />
      <Text
        className={cn(
          'text-center text-xs',
          item.focused ? 'font-semibold text-primary' : 'text-muted-foreground',
        )}
        numberOfLines={2}
      >
        {item.label}
      </Text>
    </Pressable>
  ));

  if (useSideLayout) {
    return (
      <ScrollView
        className="grow-0 shrink-0 border-r border-border bg-card"
        style={{ width: (sidebarOpen ? 104 : 61) + insets.left }}
        contentContainerStyle={{
          gap: 4,
          paddingTop: Math.max(insets.top, 8),
          paddingBottom: Math.max(insets.bottom, 8),
          paddingLeft: insets.left + 8,
          paddingRight: 8,
        }}
      >
        <Button
          icon={sidebarOpen ? 'chevrons-left' : 'chevrons-right'}
          variant="ghost"
          size="sm"
          className="w-[44px] self-center px-0"
          accessibilityLabel={t(sidebarOpen ? 'nav.closeSidebar' : 'nav.openSidebar')}
          accessibilityState={{ expanded: sidebarOpen }}
          aria-expanded={sidebarOpen}
          onPress={() => setSidebarOpen((open) => !open)}
        />
        {sidebarOpen ? <View accessibilityRole="tablist" className="gap-1">{tabs}</View> : null}
      </ScrollView>
    );
  }

  return (
    <View
      className="shrink-0 border-t border-border bg-card pt-2"
      style={{
        paddingBottom: Math.max(insets.bottom, 8),
        paddingLeft: Math.max(insets.left, 8),
        paddingRight: Math.max(insets.right, 8),
      }}
    >
      <View accessibilityRole="tablist" className="w-full max-w-xl flex-row gap-1 self-center">
        {tabs}
      </View>
    </View>
  );
}
