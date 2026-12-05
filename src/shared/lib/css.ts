import { cn } from "cn"
import { defineConfig } from "cva/config"

// Merge Tailwind classes after resolving component variants.
export const { cva } = defineConfig({ cx: cn })

export type { VariantProps } from "cva/config"
