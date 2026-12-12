import { useState, type ReactElement, type ReactNode } from "react"
import { matchesSheet } from "@ui-sdk/core"
import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerClose,
  DrawerTitle,
  DrawerTrigger,
} from "@ui-sdk/react/drawer"
import { X } from "lucide-react"
import { Button } from "@/shared/ui/button"
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/shared/ui/dialog"
import type { ThemeId } from "./session"

type PanelProps = {
  title: string
  closeLabel: string
  trigger: ReactElement
  open: boolean
  onOpenChange: (open: boolean) => void
  scene?: ThemeId
  children: ReactNode
}

export function SoundPanel({
  title,
  closeLabel,
  trigger,
  open,
  onOpenChange,
  scene,
  children,
}: PanelProps) {
  // Keep the same driver across rotation, including landscape phones.
  const [touch] = useState(
    () => matchesSheet() || matchMedia("(pointer: coarse) and (max-height: 640px)").matches,
  )
  const Title = touch ? DrawerTitle : DialogTitle
  const Close = touch ? DrawerClose : DialogClose
  const body = (
    <>
      <header data-studio="drawer-header">
        <Title>{title}</Title>
        <Close
          render={
            <Button
              variant="ghost"
              size="icon"
              data-studio="drawer-close"
              aria-label={closeLabel}
            />
          }
        >
          <X aria-hidden="true" />
        </Close>
      </header>
      {children}
    </>
  )
  const props = { open, onOpenChange, closeOnOutsidePress: true }
  const content = {
    "data-studio": "drawer",
    "data-scene": scene,
    "data-stage": scene === undefined ? "times" : undefined,
    initialFocus: "content",
  } as const
  if (touch)
    return (
      <Drawer
        {...props}
        driver="pointer"
        physics={{ response: 0.31, dampingRatio: 1, velocityHorizon: 220, minFlingVelocity: 0.12 }}
      >
        <DrawerTrigger render={trigger} />
        <DrawerBackdrop data-studio="drawer-backdrop" className="fixed inset-0" />
        <DrawerContent {...content}>{body}</DrawerContent>
      </Drawer>
    )
  return (
    <Dialog {...props} presentation="dialog">
      <DialogTrigger render={trigger} />
      <DialogContent {...content} showCloseButton={false} flush>
        {body}
      </DialogContent>
    </Dialog>
  )
}
