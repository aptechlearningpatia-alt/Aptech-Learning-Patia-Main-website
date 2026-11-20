import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * Pill buttons. The main action is solid ink (it turns light in the dark
 * theme and on black bands); `accent` is the yellow pill that marks the page's
 * single main action as the boards show it (never two in view); secondary
 * actions are outlined. They lift slightly on hover and press in a little
 * when clicked (an arrow nudges forward), where motion is allowed. Focus shows the global ring instantly; disabled buttons fade, show a
 * not-allowed cursor and keep the native attribute.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-[background-color,border-color,color,translate,scale] duration-150 motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.97] [&_svg.lucide-arrow-right]:transition-transform [&_svg.lucide-arrow-right]:duration-200 motion-safe:hover:[&_svg.lucide-arrow-right]:translate-x-0.5 motion-safe:disabled:translate-y-0 motion-safe:aria-disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-55 aria-disabled:cursor-not-allowed aria-disabled:opacity-55 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'border border-transparent bg-primary text-primary-foreground hover:bg-ink-raised',
        accent: 'border border-transparent bg-yellow text-black hover:bg-yellow-hover',
        outline:
          'border-[1.5px] border-rule-strong bg-transparent text-foreground hover:border-foreground',
        destructive:
          'border border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/90',
        secondary: 'border border-transparent bg-secondary text-secondary-foreground hover:bg-rule',
        ghost: 'text-foreground underline-offset-4 hover:underline motion-safe:hover:translate-y-0',
        link: 'text-foreground underline decoration-tone decoration-2 underline-offset-4 hover:decoration-foreground motion-safe:hover:translate-y-0',
      },
      size: {
        default: 'h-11 px-5 text-[0.9375rem]',
        sm: 'h-9 px-4 text-sm',
        lg: 'h-[3.25rem] px-7 text-base',
        icon: 'size-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

/** Button, or any element via `asChild` (e.g. a link styled as a button). */
function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : 'button'

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
