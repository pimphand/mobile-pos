import Feather from '@expo/vector-icons/Feather';
import type { ComponentProps } from 'react';
import { Text } from './text';

export type IconName = ComponentProps<typeof Feather>['name'];

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <Text accessible={false} aria-hidden className={className}>
      <Feather name={name} size={size} />
    </Text>
  );
}
