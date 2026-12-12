import { useEffect, useRef, type RefObject } from "react"
import type { SoundscapeAudio } from "./audio"
import { layerKeys, type Layer } from "./mix"
import type { ThemeId } from "./session"
import { StageMotion, landing } from "./stage-motion"
import { createFields, type Frame } from "./stage-fields"

const channels: Layer[][] = [
  ["kick", "bass", "snare"],
  ["bowls", "forestAmbience", "handpan"],
  ["sleepPiano", "shore", "sleepRoom"],
]
const indices = channels.map((row) => row.map((key) => layerKeys.indexOf(key)))

export function StageArt({
  immersive,
  scene,
  audio,
  volume,
}: {
  immersive: boolean
  scene: ThemeId
  audio: RefObject<SoundscapeAudio | null>
  volume: number
}) {
  const element = useRef<HTMLCanvasElement>(null)
  const controls = useRef({ scene, volume, immersive })
  const refresh = useRef<() => void>(() => {})
  useEffect(() => {
    controls.current = { scene, volume, immersive }
    refresh.current()
  }, [scene, volume, immersive])

  useEffect(() => {
    const canvas = element.current
    if (!canvas) return
    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    let fields = createFields(canvas)
    const movement = new StageMotion(controls.current.scene)
    const frame: Frame = {
      mix: movement.weights,
      time: 0,
      signal: new Float32Array(9),
      pointer: new Float32Array(3),
      drops: new Float32Array(16),
      center: 0,
    }
    let previous = performance.now(),
      request = 0
    let nextDrop = 0,
      dropIndex = 0,
      landingIndex = 0
    let width = 0,
      height = 0
    let lastStrike: SoundscapeAudio["meditationStrike"] = null
    const cursor = { x: 0, y: 0, strength: 0 }

    function drop(x: number, y: number, age: number, strength: number) {
      const offset = 4 * (dropIndex++ % 4)
      frame.drops.set([x, y, age, strength], offset)
    }
    function updateWater(delta: number, now: number, active: boolean) {
      for (let i = 2; i < frame.drops.length; i += 4) {
        frame.drops[i] += delta
        if (frame.drops[i] > 4.4) frame.drops[i + 1] = 0
      }
      if (!active || motion.matches) return
      const strike = audio.current?.meditationStrike
      if (strike && strike !== lastStrike) {
        lastStrike = strike
        if (now - strike.time < 350) {
          const [x, y] = landing(landingIndex++, width, height, frame.center)
          drop(x, y, (now - strike.time) / 1000, Math.min(0.7, Math.sqrt(strike.strength)))
          nextDrop = frame.time + 3.6
        }
      }
      if (frame.time >= nextDrop) {
        const [x, y] = landing(landingIndex++, width, height, frame.center)
        drop(x, y, -0.98, 0.56)
        nextDrop = frame.time + 4.2 + 0.72 * Math.sin(landingIndex * 2.35)
      }
    }
    function baseline() {
      return height * (width < 736 && width < height ? 0.435 : 0.403)
    }
    function draw(delta: number, now: number) {
      const { scene, volume, immersive } = controls.current
      frame.time += delta
      const target = immersive ? height / 2 : baseline()
      const shift = (target - frame.center) * (motion.matches ? 1 : 1 - Math.exp(-delta * 5))
      frame.center += shift
      for (let i = 1; i < frame.drops.length; i += 4) frame.drops[i] += shift
      movement.advance(scene, delta, motion.matches)
      const levels = audio.current?.levels
      for (let mode = 0; mode < 3; mode++) {
        for (let i = 0; i < 3; i++) {
          const index = mode * 3 + i
          const energy = Math.min(
            1,
            Math.sqrt(((levels?.[indices[mode][i]] ?? 0) * volume) / 100) * 4.5,
          )
          const speed = energy > frame.signal[index] ? 6 : 2.3
          frame.signal[index] += (energy - frame.signal[index]) * (1 - Math.exp(-delta * speed))
        }
      }
      const follow = 1 - Math.exp(-delta * 9)
      frame.pointer[0] += (cursor.x - frame.pointer[0]) * follow
      frame.pointer[1] += (cursor.y - frame.pointer[1]) * follow
      frame.pointer[2] += (cursor.strength - frame.pointer[2]) * follow
      cursor.strength *= Math.exp(-delta * 1.9)
      updateWater(delta, now, scene === 1)
      fields?.draw(frame)
    }
    function tick(now: number) {
      request = requestAnimationFrame(tick)
      draw(Math.max(0, Math.min(0.05, (now - previous) / 1000)), now)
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
      width = w
      height = h
      frame.center = controls.current.immersive ? h / 2 : baseline()
      fields.resize(w, h)
      sync()
    }
    function interact(event: PointerEvent) {
      if (!canvas || motion.matches) return
      const bounds = canvas.getBoundingClientRect()
      const x = event.clientX - bounds.left,
        y = event.clientY - bounds.top
      if (frame.pointer[2] < 0.01) {
        frame.pointer[0] = x
        frame.pointer[1] = y
      }
      cursor.x = x
      cursor.y = y
      cursor.strength = event.type === "pointerdown" ? 1 : 0.7
      if (event.type === "pointerdown" && controls.current.scene === 1) drop(x, y, 0, 0.72)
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
