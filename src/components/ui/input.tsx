import { forwardRef, type ComponentRef } from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { cn } from '@/lib/utils';

export type InputProps = TextInputProps & {
  className?: string;
};

export const Input = forwardRef<ComponentRef<typeof TextInput>, InputProps>(function Input(
  { className, ...props },
  ref,
) {
  return (
    <TextInput
      ref={ref}
      className={cn(
        'min-h-12 rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground focus:border-ring',
        className,
      )}
      {...props}
    />
  );
});
