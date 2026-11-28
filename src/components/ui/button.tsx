import { Pressable, type PressableProps } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Icon, type IconName } from './icon';
import { Text } from './text';

const buttonVariants = cva('flex-row items-center justify-center rounded-lg active:opacity-80 focus-visible:ring-2 focus-visible:ring-ring', {
  variants: {
    variant: {
      default: 'bg-primary',
      secondary: 'bg-secondary',
      outline: 'border border-border bg-background',
      ghost: 'bg-transparent',
      destructive: 'bg-destructive',
    },
    size: {
      default: 'min-h-12 px-5 py-2',
      sm: 'min-h-[44px] px-3 py-2',
      lg: 'min-h-14 px-6 py-2',
    },
  },
  defaultVariants: {
    variant: 'default',
    size: 'default',
  },
});

const buttonTextVariants = cva('shrink text-center text-base font-semibold', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      secondary: 'text-secondary-foreground',
      outline: 'text-foreground',
      ghost: 'text-foreground',
      destructive: 'text-destructive-foreground',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

export type ButtonProps = PressableProps &
  VariantProps<typeof buttonVariants> & {
    className?: string;
    textClassName?: string;
    icon?: IconName;
  };

export function Button({ className, variant, size, disabled, children, textClassName, icon, ...props }: ButtonProps) {
  const glyph = icon ? (
    <Icon name={icon} size={size === 'sm' ? 16 : 18} className={buttonTextVariants({ variant })} />
  ) : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      className={cn(buttonVariants({ variant, size }), icon && 'gap-2', disabled && 'opacity-50', className)}
      {...props}
    >
      {(state) => (
        <>
          {glyph}
          {typeof children === 'string' ? (
            <Text className={cn(buttonTextVariants({ variant }), textClassName)}>{children}</Text>
          ) : (
            typeof children === 'function' ? children(state) : children
          )}
        </>
      )}
    </Pressable>
  );
}
