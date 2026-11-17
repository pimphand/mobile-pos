import type { ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { cn } from '@/lib/utils';
import { Text } from './text';

interface SheetProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  title?: string;
  children: ReactNode;
  className?: string;
}

export function Sheet({ open, onOpenChange, title, children, className }: SheetProps) {
  const { isExpanded } = useBreakpoint();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={open}
      transparent
      animationType={isExpanded ? 'fade' : 'slide'}
      statusBarTranslucent
      onRequestClose={() => onOpenChange(false)}
    >
      <View className="flex-1 bg-black/50">
        <Pressable
          className="absolute inset-0"
          accessibilityRole="button"
          accessibilityLabel="Tutup"
          onPress={() => onOpenChange(false)}
        />
        <View
          accessibilityViewIsModal
          className={cn(
            'bg-background p-4',
            isExpanded
              ? 'absolute right-0 top-0 h-full w-[420px] border-l border-border'
              : 'absolute bottom-0 left-0 right-0 max-h-[90%] rounded-t-2xl',
            className,
          )}
          style={
            isExpanded
              ? { paddingTop: insets.top + 16 }
              : { paddingBottom: insets.bottom + 16 }
          }
        >
          {isExpanded ? null : (
            <View className="mb-3 h-1 w-10 self-center rounded-full bg-border" />
          )}
          {title ? (
            <Text variant="subtitle" className="mb-3">
              {title}
            </Text>
          ) : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}
