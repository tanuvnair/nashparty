"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Toggle as TogglePrimitive } from "radix-ui"

const toggleVariants = cva(
  "group/toggle inline-flex items-center justify-center gap-1 rounded-lg text-sm font-medium whitespace-nowrap transition-all outline-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-pressed:bg-muted data-[state=on]:bg-muted dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        outline: "border border-input bg-transparent hover:bg-muted",
        crimson:
          "border border-crimson/40 bg-crimson/10 text-crimson-soft hover:bg-crimson/20 hover:text-crimson-soft aria-pressed:bg-crimson aria-pressed:text-crimson-foreground data-[state=on]:bg-crimson data-[state=on]:text-crimson-foreground data-[state=on]:shadow-glow-crimson",
        cobalt:
          "border border-cobalt/40 bg-cobalt/10 text-cobalt-soft hover:bg-cobalt/20 hover:text-cobalt-soft aria-pressed:bg-cobalt aria-pressed:text-cobalt-foreground data-[state=on]:bg-cobalt data-[state=on]:text-cobalt-foreground data-[state=on]:shadow-glow-cobalt",
        gold:
          "border border-gold/40 bg-gold/10 text-gold-soft hover:bg-gold/20 hover:text-gold-soft aria-pressed:bg-gold aria-pressed:text-gold-foreground data-[state=on]:bg-gold data-[state=on]:text-gold-foreground data-[state=on]:shadow-glow-gold",
      },
      size: {
        default:
          "h-10 min-w-10 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        sm: "h-9 min-w-9 rounded-[min(var(--radius-md),12px)] px-3 text-sm has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 min-w-12 px-4 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xl: "h-auto min-h-20 min-w-0 flex-1 whitespace-normal px-3 py-3 text-center text-base font-semibold sm:px-4 sm:text-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Toggle({
  className,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> &
  VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Toggle, toggleVariants }
