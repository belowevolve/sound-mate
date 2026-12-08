import "./signal.css"
import { useEffect, type RefObject } from "react"
import type { SoundscapeAudio } from "./audio"
import { layerKeys, type Layer } from "./mix"

export type LayerMeters = Partial<Record<Layer, HTMLMeterElement>>

export function useLayerMeters(
  audio: RefObject<SoundscapeAudio | null>,
  meters: RefObject<LayerMeters>,
  open: boolean,
) {
  useEffect(() => {
    if (!open) return

    const peaks = new Float32Array(layerKeys.length)
    let frame = 0
    let last = 0

    function tick(now: number) {
      frame = requestAnimationFrame(tick)
      if (now - last < 1000 / 24) return
      last = now
      const levels = audio.current?.levels
      for (const [index, layer] of layerKeys.entries()) {
        peaks[index] = Math.max(levels?.[index] ?? 0, peaks[index] * 0.78)
        const meter = meters.current[layer]
        if (meter) meter.value = 20 * Math.log10(Math.max(0.001, peaks[index]))
      }
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [audio, meters, open])
}
