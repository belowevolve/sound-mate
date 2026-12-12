import { Checkbox as CheckboxRoot, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { Check } from "lucide-react"
import type { ComponentProps } from "react"

export function Checkbox(props: Omit<ComponentProps<typeof CheckboxRoot>, "children">) {
  return (
    <CheckboxRoot
      className="inline-grid size-4 shrink-0 place-items-center rounded-sm border border-input text-primary-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 data-checked:border-primary data-checked:bg-primary"
      {...props}
    >
      <CheckboxIndicator>
        <Check aria-hidden="true" className="size-3.5" />
      </CheckboxIndicator>
    </CheckboxRoot>
  )
}
