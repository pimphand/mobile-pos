import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { cn } from '@/lib/utils';
import { Sheet } from './sheet';
import { Text } from './text';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> {
  value: T | null;
  options: readonly SelectOption<T>[];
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
        accessibilityLabel={[label, current?.label ?? placeholder].filter(Boolean).join(', ')}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        className="min-h-12 flex-row items-center justify-between gap-2 py-2 rounded-md border border-input bg-background px-3"
      >
        <Text className={cn('flex-1', current ? 'text-foreground' : 'text-muted-foreground')}>
          {current?.label ?? placeholder ?? ''}
        </Text>
        <Text variant="muted">▾</Text>
      </Pressable>

      <Sheet open={open} onOpenChange={setOpen} title={label}>
        <ScrollView contentContainerClassName="gap-1">
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                accessibilityState={{ selected }}
                aria-pressed={selected}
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
                {selected ? <Text aria-hidden variant="muted">✓</Text> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </Sheet>
    </View>
  );
}
