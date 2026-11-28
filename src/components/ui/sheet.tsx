import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { useI18n } from '@/i18n';
import { Button } from './button';
import { cn } from '@/lib/utils';
import { usePreferences } from '@/stores/preferences';
import { themes } from '@/theme';
import { Text } from './text';

interface SheetProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  title?: string;
  children: ReactNode;
  className?: string;
  dismissDisabled?: boolean;
}

export function Sheet({ open, onOpenChange, title, children, className, dismissDisabled }: SheetProps) {
  const { t } = useI18n();
  const dismiss = () => {
    if (!dismissDisabled) onOpenChange(false);
  };
  const { useSideLayout } = useBreakpoint();
  const insets = useSafeAreaInsets();

  const themeStyle = usePreferences((state) => themes[state.theme].style);

  return (
    <Modal
      visible={open}
      transparent
      animationType={useSideLayout ? 'fade' : 'slide'}
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={dismiss}
    >
      <KeyboardAvoidingView className="flex-1 bg-black/50" style={themeStyle} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View className="flex-1">
          <Pressable
            className="absolute inset-0"
            accessible={false}
            importantForAccessibility="no"
            disabled={dismissDisabled}
            onPress={dismiss}
          />
          <View
            accessibilityViewIsModal
            className={cn(
              'bg-background p-4',
              useSideLayout
                ? 'absolute right-0 top-0 h-full w-[58%] max-w-[420px] border-l border-border'
                : 'absolute bottom-0 left-0 right-0 max-h-[90%] rounded-t-2xl',
              className,
            )}
            style={
              useSideLayout
                ? { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, paddingRight: insets.right + 16 }
                : { paddingBottom: insets.bottom + 16 }
            }
          >
            <View className="mb-3 flex-row items-center justify-between gap-2 border-b border-border pb-2">
              {title ? <Text accessibilityRole="header" variant="subtitle" className="flex-1">{title}</Text> : <View className="flex-1" />}
              <Button icon="x" variant="ghost" size="sm" disabled={dismissDisabled} onPress={dismiss}>
                {t('common.close')}
              </Button>
            </View>
            {children}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
