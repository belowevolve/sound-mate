import { useEffect, useRef, type RefObject } from "react"
import type { SoundscapeAudio } from "./audio"
import { layerKeys, type Layer } from "./mix"
import type { ThemeId } from "./session"
import { createFields, type Frame } from "./stage-fields"

const channels: Layer[][] = [
  ["kick", "bass", "snare"],
  ["bowls", "forestAmbience", "handpan"],
  ["sleepPiano", "shore", "sleepRoom"],
]
const indices = channels.map((row) => row.map((key) => layerKeys.indexOf(key)))

export function StageArt({
  scene,
  audio,
  volume,
}: {
  scene: ThemeId
  audio: RefObject<SoundscapeAudio | null>
  volume: number
}) {
  const element = useRef<HTMLCanvasElement>(null)
  const controls = useRef({ scene, volume })
  const refresh = useRef<() => void>(() => {})
  useEffect(() => {
    controls.current = { scene, volume }
    refresh.current()
  }, [scene, volume])

  useEffect(() => {
    const canvas = element.current
    if (!canvas) return
    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    let fields = createFields(canvas)
    const frame: Frame = {
      mix: new Float32Array(3),
      time: 0,
      signal: new Float32Array(3),
      pointer: new Float32Array(3),
      drops: new Float32Array(16),
      center: 0,
    }
    let previous = performance.now(),
      request = 0
    let nextDrop = 0,
      dropIndex = 0,
      destination = controls.current.scene
    let lastStrike: SoundscapeAudio["meditationStrike"] = null
    frame.mix[destination] = 1

    function drop(x: number, y: number, age: number, strength: number) {
      const offset = 4 * (dropIndex++ % 4)
      frame.drops.set([x, y, age, strength], offset)
    }
    function draw(delta: number, now: number) {
      const { scene, volume } = controls.current
      if (scene !== destination) {
        destination = scene
        nextDrop = 0
        frame.drops.fill(0)
        frame.signal.fill(0)
      }
      frame.time += delta
      const levels = audio.current?.levels
      for (let i = 0; i < 3; i++) {
        frame.mix[i] +=
          (Number(i === scene) - frame.mix[i]) * (motion.matches ? 1 : 1 - Math.exp(-7 * delta))
        const energy = Math.min(
          1,
          Math.sqrt(((levels?.[indices[scene][i]] ?? 0) * volume) / 100) * 4.5,
        )
        frame.signal[i] +=
          (energy - frame.signal[i]) * (1 - Math.exp(-delta * (energy > frame.signal[i] ? 18 : 3)))
      }
      frame.pointer[2] *= Math.exp(-delta * 2.35)
      if (scene === 1) {
        for (let i = 2; i < frame.drops.length; i += 4) {
          frame.drops[i] += delta
          if (frame.drops[i] > 4.4) frame.drops[i + 1] = 0
        }
        const strike = audio.current?.meditationStrike
        if (strike && strike !== lastStrike) {
          lastStrike = strike
          if (now - strike.time < 500) {
            drop(
              (canvas?.clientWidth ?? 0) / 2,
              frame.center,
              (now - strike.time) / 1000,
              Math.sqrt(strike.strength) * 1.8,
            )
            nextDrop = frame.time + 3.6
          }
        }
        if (frame.time >= nextDrop) {
          drop((canvas?.clientWidth ?? 0) / 2, frame.center, -0.85, 0.82)
          nextDrop = frame.time + 4.8
        }
      }
      fields?.draw(frame)
    }
    function tick(now: number) {
      request = requestAnimationFrame(tick)
      if (now - previous < 15) return
      draw(Math.min(0.06, (now - previous) / 1000), now)
      previous = now
    }
    function sync() {
      cancelAnimationFrame(request)
      if (document.hidden || !fields) return
      previous = performance.now()
      draw(0, previous)
      if (!motion.matches) request = requestAnimationFrame(tick)
    }
    function resize() {
      if (!canvas) return
      canvas.hidden = !fields
      canvas.parentElement?.toggleAttribute("data-no-gpu", !fields)
      if (!fields) return
      const { clientWidth: w, clientHeight: h } = canvas
      if (!w || !h) return
      frame.center = h * (w < 736 && w < h ? 0.435 : 0.403)
      fields.resize(w, h)
      sync()
    }
    function interact(event: PointerEvent) {
      if (!canvas || motion.matches) return
      const bounds = canvas.getBoundingClientRect()
      const x = event.clientX - bounds.left,
        y = event.clientY - bounds.top
      frame.pointer.set([x, y, event.type === "pointerdown" ? 1.5 : 0.85])
      if (event.type === "pointerdown" && controls.current.scene === 1) drop(x, y, 0, 1.3)
    }
    function lost(event: Event) {
      event.preventDefault()
      fields = undefined
      cancelAnimationFrame(request)
      canvas?.parentElement?.toggleAttribute("data-no-gpu", true)
    }
    function restored() {
      if (!canvas) return
      fields = createFields(canvas)
      resize()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    canvas.addEventListener("webglcontextlost", lost)
    canvas.addEventListener("webglcontextrestored", restored)
    canvas.addEventListener("pointermove", interact)
    canvas.addEventListener("pointerdown", interact)
    motion.addEventListener("change", sync)
    document.addEventListener("visibilitychange", sync)
    refresh.current = () => {
      if (motion.matches) sync()
    }
    resize()
    return () => {
      cancelAnimationFrame(request)
      observer.disconnect()
      fields?.dispose()
      canvas.removeEventListener("webglcontextlost", lost)
      canvas.removeEventListener("webglcontextrestored", restored)
      canvas.removeEventListener("pointermove", interact)
      canvas.removeEventListener("pointerdown", interact)
      motion.removeEventListener("change", sync)
      document.removeEventListener("visibilitychange", sync)
    }
  }, [audio])
  return <canvas ref={element} data-studio="field-art" aria-hidden="true" />
}
