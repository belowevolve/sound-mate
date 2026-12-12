import { useSheetDismiss } from "./use-sheet-dismiss"
import { useId, useState } from "react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select"

type Option = { value: string; label: string }

export function SettingSelect({
  label,
  description,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string
  description?: string
  value: string
  options: Option[]
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const dismiss = useSheetDismiss(() => setOpen(false))
  const labelId = useId()
  const descriptionId = useId()
  return (
    <div className="grid min-w-0 gap-1 text-xs">
      <span id={labelId}>{label}</span>
      <Select
        presentation="auto"
        open={open}
        onOpenChange={setOpen}
        items={options}
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          if (typeof next === "string") onChange(next)
        }}
      >
        <SelectTrigger
          aria-labelledby={labelId}
          aria-describedby={description ? descriptionId : undefined}
          className="w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent {...dismiss} data-studio="select-popup" alignItemWithTrigger={false}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {description && (
        <p id={descriptionId} className="text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  )
}
