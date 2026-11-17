import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { cn } from '@/lib/utils';
import { Sheet } from './sheet';
import { Text } from './text';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> {
  value: T | null;
  options: ReadonlyArray<SelectOption<T>>;
  onChange(value: T): void;
  label?: string;
  placeholder?: string;
  className?: string;
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  placeholder,
  className,
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value);

  return (
    <View className={cn('gap-2', className)}>
      {label ? <Text variant="label">{label}</Text> : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        className="h-12 flex-row items-center justify-between rounded-md border border-input bg-background px-3"
      >
        <Text className={current ? 'text-foreground' : 'text-muted-foreground'} numberOfLines={1}>
          {current?.label ?? placeholder ?? ''}
        </Text>
        <Text variant="muted">▾</Text>
      </Pressable>

      <Sheet open={open} onOpenChange={setOpen} title={label}>
        <View className="gap-1">
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={cn(
                  'min-h-12 flex-row items-center justify-between rounded-md px-3',
                  selected && 'bg-secondary',
                )}
              >
                <Text className={selected ? 'font-medium' : undefined}>{option.label}</Text>
                {selected ? <Text variant="muted">✓</Text> : null}
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </View>
  );
}
