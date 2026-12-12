import { useRef, type TouchEvent } from "react"

// The SDK sheet tracks the finger with scroll snap. A short intentional swipe
// can otherwise snap back. Also handle touch in the landscape dialog layout.
export function useSheetDismiss(close: () => void) {
  const origin = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStartCapture(event: TouchEvent<HTMLElement>) {
      origin.current = null
      const sheet = event.currentTarget
      const target = event.target as HTMLElement
      if (
        event.touches.length !== 1 ||
        target.closest('[data-studio="drawer"], [data-studio="select-popup"]') !== sheet ||
        target.closest('input, [role="slider"], [data-slot="slider"]')
      )
        return
      for (let node: HTMLElement | null = target; node; node = node.parentElement) {
        if (node.scrollTop > 0) return
        if (node === sheet) break
      }
      const touch = event.touches[0]
      origin.current = { x: touch.clientX, y: touch.clientY }
    },
    onTouchEndCapture(event: TouchEvent<HTMLElement>) {
      const start = origin.current
      origin.current = null
      if (!start) return
      const touch = event.changedTouches[0]
      const distance = touch.clientY - start.y
      if (distance > 56 && distance > Math.abs(touch.clientX - start.x) * 1.5) close()
    },
    onTouchCancelCapture() {
      origin.current = null
    },
  }
}
