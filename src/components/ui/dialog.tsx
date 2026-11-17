import type { ReactNode } from 'react';
import { Modal, View } from 'react-native';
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
  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => onOpenChange(false)}
    >
      <View className="flex-1 items-center justify-center bg-black/50 p-4">
        <View
          accessibilityViewIsModal
          className="w-full max-w-[480px] gap-4 rounded-xl border border-border bg-background p-5"
        >
          <View className="gap-1">
            <Text variant="subtitle">{title}</Text>
            {description ? <Text variant="muted">{description}</Text> : null}
          </View>
          {children}
          {footer ? <View className="flex-row justify-end gap-2">{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}
