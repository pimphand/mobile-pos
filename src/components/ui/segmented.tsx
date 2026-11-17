import { Pressable, View } from 'react-native';
import { cn } from '@/lib/utils';
import { Text } from './text';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  value: T;
  options: ReadonlyArray<SegmentedOption<T>>;
  onChange(value: T): void;
  className?: string;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: SegmentedProps<T>) {
  return (
    <View className={cn('flex-row flex-wrap gap-1 rounded-md bg-muted p-1', className)}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.value)}
            className={cn(
              'min-h-11 flex-1 items-center justify-center rounded-sm px-3 py-2',
              selected ? 'bg-background' : 'bg-transparent',
            )}
          >
            <Text
              className={cn(
                'text-sm',
                selected ? 'font-medium text-foreground' : 'text-muted-foreground',
              )}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
