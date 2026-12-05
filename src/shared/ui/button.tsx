import { Button as ButtonPrimitive } from "@ui-sdk/react/button"
import type { ComponentProps } from "react"
import { cva, type VariantProps } from "@/shared/lib/css"

// Share one set of variants across buttons and composed triggers.
const buttonVariants = cva({
  base: [
    "button group/button inline-flex shrink-0 items-center justify-center border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none",
    "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
  ],
  variants: {
    variant: {
      default: "bg-primary text-primary-foreground hover:bg-primary/80",
      outline:
        "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
      secondary:
        "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
      ghost:
        "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
      destructive:
        "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
      link: "text-primary underline-offset-4 hover:underline",
    },
    size: {
      default: "button-text h-8 gap-1.5",
      xs: "button-text button-xs h-6 gap-1 text-xs",
      sm: "button-text button-sm h-7 gap-1 text-[0.8rem]",
      lg: "button-text h-9 gap-1.5",
      icon: "size-8",
      "icon-xs": "button-xs size-6",
      "icon-sm": "button-sm size-7",
      "icon-lg": "size-9",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
})

type ButtonProps = Omit<ComponentProps<typeof ButtonPrimitive>, "className"> &
  VariantProps<typeof buttonVariants> & { className?: string }

function Button({ variant, size, className, ...props }: ButtonProps) {
  return <ButtonPrimitive {...props} className={buttonVariants({ variant, size, className })} />
}

export { Button, buttonVariants }
