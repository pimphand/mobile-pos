import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import { usePreferences } from '@/stores/preferences';
import { themes } from '@/theme';
import { Text } from './text';

interface DialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
}

export function Dialog({ open, onOpenChange, title, description, children, footer }: DialogProps) {
  const themeStyle = usePreferences((state) => themes[state.theme].style);

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={() => onOpenChange(false)}
    >
      <KeyboardAvoidingView
        className="flex-1 bg-black/50" style={themeStyle}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerClassName="grow items-center justify-center p-4" keyboardShouldPersistTaps="handled">
          <View
            accessibilityViewIsModal
            className="w-full max-w-[480px] gap-4 rounded-xl border border-border bg-background p-5"
          >
            <View className="gap-1">
              <Text accessibilityRole="header" variant="subtitle">{title}</Text>
              {description ? <Text variant="muted">{description}</Text> : null}
            </View>
            {children}
            {footer ? <View className="flex-row flex-wrap justify-end gap-2">{footer}</View> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
