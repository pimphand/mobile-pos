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
        'h-12 rounded-md border border-input bg-background px-3 text-base text-foreground',
        className,
      )}
      {...props}
    />
  );
});
