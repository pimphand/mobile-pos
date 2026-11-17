import type { TextProps } from './text';
import { Text } from './text';
import { cn } from '@/lib/utils';

export function Label({ className, ...props }: TextProps) {
  return <Text variant="label" className={cn(className)} {...props} />;
}
