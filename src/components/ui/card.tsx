import { View, type ViewProps } from 'react-native';
import { cn } from '@/lib/utils';
import { Text, type TextProps } from './text';

type ViewWithClass = ViewProps & { className?: string };

export function Card({ className, ...props }: ViewWithClass) {
  return <View className={cn('rounded-xl border border-border bg-card p-4', className)} {...props} />;
}

export function CardHeader({ className, ...props }: ViewWithClass) {
  return <View className={cn('gap-1', className)} {...props} />;
}

export function CardTitle({ className, ...props }: TextProps) {
  return <Text variant="subtitle" className={cn(className)} {...props} />;
}

export function CardDescription({ className, ...props }: TextProps) {
  return <Text variant="muted" className={cn(className)} {...props} />;
}

export function CardContent({ className, ...props }: ViewWithClass) {
  return <View className={cn('gap-3', className)} {...props} />;
}

export function CardFooter({ className, ...props }: ViewWithClass) {
  return <View className={cn('flex-row items-center gap-2', className)} {...props} />;
}
