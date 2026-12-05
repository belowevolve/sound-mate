import "./signal.css"
import { useEffect, useRef, type RefObject } from "react"
import type { SoundscapeAudio } from "./audio"
import { layerKeys, type Layer } from "./mix"

export type LayerMeters = Partial<Record<Layer, HTMLMeterElement>>

const windowSize = 144
const floor = -60

function decibels(amplitude: number) {
  return Math.max(floor, 20 * Math.log10(Math.max(amplitude, 0.001)))
}

export function Signal({
  audio,
  meters,
}: {
  audio: RefObject<SoundscapeAudio | null>
  meters: RefObject<LayerMeters>
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const reading = useRef<HTMLOutputElement>(null)

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext("2d")
    if (!element || !context) return

    // Reuse buffers and update meters without rerendering the mixer.
    const history = new Float32Array(windowSize)
    const wave = new Float32Array(2048)
    const levels = new Float32Array(layerKeys.length)
    const interval = 1000 / 24
    let cursor = 0
    let last = 0
    let frame = 0

    function tick(now: number) {
      if (!context || !element) return
      frame = requestAnimationFrame(tick)
      if (now - last < interval) return
      last = now - ((now - last) % interval)

      let peak = 0
      const source = audio.current
      if (source) {
        source.analyser.getFloatTimeDomainData(wave)
        for (const sample of wave) peak = Math.max(peak, Math.abs(sample))
      }
      // The ring stores recent master peaks from oldest to newest on screen.
      history[cursor] = peak
      cursor = (cursor + 1) % history.length

      for (const [index, layer] of layerKeys.entries()) {
        const amplitude = source?.levels[index] ?? 0
        // Peaks rise immediately and fall gradually so short hits remain visible.
        levels[index] = Math.max(amplitude, levels[index] * 0.78)
        const meter = meters.current[layer]
        if (meter) meter.value = decibels(levels[index])
      }
      if (reading.current)
        reading.current.value = peak > 0.001 ? `${decibels(peak).toFixed(1)} dBFS` : "−∞ dBFS"

      // Match the backing canvas to the display pixel ratio.
      const scale = window.devicePixelRatio || 1
      const width = Math.round(element.clientWidth * scale)
      const height = Math.round(element.clientHeight * scale)
      if (element.width !== width || element.height !== height) {
        element.width = width
        element.height = height
      }
      if (width === 0 || height === 0) return

      const middle = height / 2
      const step = width / history.length
      context.clearRect(0, 0, width, height)
      context.fillStyle = getComputedStyle(element).color
      context.globalAlpha = 0.23
      context.fillRect(0, middle, width, scale)
      for (let index = 0; index < history.length; index++) {
        const value = history[(cursor + index) % history.length]
        const extent = Math.min(1, value * 2.0) * (middle - 3 * scale)
        context.globalAlpha = 0.28 + (0.68 * index) / history.length
        context.fillRect(index * step, middle - extent, Math.max(scale, step * 0.56), extent * 2)
      }
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [audio, meters])

  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5" aria-label="Master signal">
      <div className="flex items-center justify-between gap-3 text-xs">
        <h2 className="font-medium">Master signal</h2>
        <output ref={reading} className="text-muted-foreground tabular-nums">
          −∞ dBFS
        </output>
      </div>
      <canvas
        ref={canvas}
        className="h-28 w-full text-primary"
        role="img"
        aria-label="Recent peak envelope of the audio output"
      />
    </section>
  )
}
