import { useEffect, useRef, type RefObject } from "react"
import type { SoundscapeAudio } from "./audio"
import { layerKeys } from "./mix"
import type { ThemeId } from "./session"
import { createFields } from "./stage-fields"
import { waterline } from "./stage-forms"

const kick = layerKeys.indexOf("kick")
const snare = layerKeys.indexOf("snare")
const bass = layerKeys.indexOf("bass")
const keys = layerKeys.indexOf("keys")
const pad = layerKeys.indexOf("pad")
const hats = layerKeys.indexOf("hats")
const sleepRoom = layerKeys.indexOf("sleepRoom")
const meditationAir = layerKeys.indexOf("meditationAir")
const forestAmbience = layerKeys.indexOf("forestAmbience")
const ambienceLayers = [sleepRoom, meditationAir, forestAmbience]
const handpan = layerKeys.indexOf("handpan")
const strings = layerKeys.indexOf("handpanStrings")
const bowls = layerKeys.indexOf("bowls")
const piano = layerKeys.indexOf("sleepPiano")
const transitionSeconds = 0.85
const dropCount = 3

type WaterStrike = { x: number; y: number; strength: number; time: number }

export function StageArt({
  scene,
  audio,
  volume,
}: {
  scene: ThemeId
  audio: RefObject<SoundscapeAudio | null>
  volume: number
}) {
  const fieldsCanvas = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef(scene)
  const volumeRef = useRef(volume)
  const repaint = useRef<(() => void) | null>(null)

  useEffect(() => {
    sceneRef.current = scene
    volumeRef.current = volume
    repaint.current?.()
  }, [scene, volume])

  useEffect(() => {
    const field = fieldsCanvas.current
    const stage = field?.parentElement
    if (!field || !stage) return
    const title = stage.querySelector<HTMLElement>('[data-studio="stage-content"]')

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
    let frame = 0
    let last = 0
    let seconds = 0
    let width = 0
    let height = 0
    let fields = createFields(field)
    let destination = sceneRef.current
    const shape = new Float32Array(3)
    shape[destination] = 1
    let from = shape.slice()
    let transition = transitionSeconds
    let lastLevels: readonly number[] | undefined
    const peaks = new Float32Array(layerKeys.length)
    const previous = new Float32Array(layerKeys.length)
    const accents = new Float32Array(layerKeys.length)
    const attacks = new Float32Array(layerKeys.length)
    const strikes: WaterStrike[] = []
    let lastStrike: SoundscapeAudio["meditationStrike"] = null
    const drops = new Float32Array(dropCount * 4)
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, stir: 0, strength: 0, inside: false }
    let typeGlow = ""
    let fieldOpacity = ""

    function addStrike(strike: WaterStrike) {
      if (strikes.length >= dropCount) strikes.shift()
      strikes.push(strike)
    }

    function update(delta: number, now: number) {
      const current = sceneRef.current
      if (motion.matches) {
        destination = current
        shape.fill(0)
        shape[current] = 1
        transition = transitionSeconds
        peaks.fill(0)
        previous.fill(0)
        attacks.fill(0)
        accents.fill(0)
        strikes.length = 0
        pointer.strength = 0
        title?.style.removeProperty("--title-energy")
        typeGlow = ""
        return
      }

      seconds += delta
      if (current !== destination) {
        destination = current
        from = shape.slice()
        transition = 0
      }
      if (transition < transitionSeconds) {
        transition = Math.min(transitionSeconds, transition + delta)
        const progress = transition / transitionSeconds
        const ease = progress * progress * (3 - 2 * progress)
        for (let index = 0; index < shape.length; index++) {
          shape[index] = from[index] + (Number(current === index) - from[index]) * ease
        }
      }

      pointer.x += (pointer.targetX - pointer.x) * Math.min(1, delta * 6)
      pointer.y += (pointer.targetY - pointer.y) * Math.min(1, delta * 6)
      pointer.strength +=
        ((pointer.inside ? pointer.stir : 0) - pointer.strength) * Math.min(1, delta * 4)
      pointer.stir *= Math.exp(-delta * 1.7)

      const levels = audio.current?.levels
      const fresh = levels !== lastLevels
      const gain = Math.sqrt(volumeRef.current / 100)
      for (let index = 0; index < peaks.length; index++) {
        const level = Math.min(1, Math.sqrt(Math.max(0, levels?.[index] ?? 0)) * 4.0 * gain)
        const rate = level > peaks[index] ? 12 : ambienceLayers.includes(index) ? 2 : 4
        peaks[index] += (level - peaks[index]) * (1 - Math.exp(-delta * rate))
        attacks[index] *= Math.exp(-delta * 4.7)
        if (fresh) {
          const edge = Math.max(0, level - previous[index] * 1.1 - 0.027)
          attacks[index] = Math.max(attacks[index], Math.min(1, edge * 2.1))
          previous[index] = level
        }
        accents[index] += (attacks[index] - accents[index]) * (1 - Math.exp(-delta * 9))
      }
      const strike = audio.current?.meditationStrike ?? null
      if (strike !== lastStrike) {
        lastStrike = strike
        if (current === 1 && strike && now - strike.time < 180) {
          const strength = Math.min(1, Math.sqrt(strike.strength) * 1.65)
          addStrike({ x: 0, y: waterline, strength, time: strike.time })
        }
      }
      lastLevels = levels
      while (strikes[0] && now - strikes[0].time > 3000) strikes.shift()

      const energy =
        shape[0] * Math.max(peaks[bass] * 0.65, peaks[keys], accents[kick]) +
        shape[1] * Math.max(peaks[bowls], peaks[handpan]) +
        shape[2] * peaks[piano]
      const glow = (Math.round(energy * 36) / 36).toFixed(3)
      if (glow !== typeGlow) {
        typeGlow = glow
        title?.style.setProperty("--title-energy", glow)
      }
    }

    function draw(delta: number, now = performance.now()) {
      if (!width || !height) return
      update(delta, now)
      const fieldValue = fields ? "1" : "0"
      if (field && fieldValue !== fieldOpacity) {
        fieldOpacity = fieldValue
        field.style.opacity = fieldValue
        stage?.toggleAttribute("data-visual-fallback", !fields)
      }
      if (!fields) return
      drops.fill(0)
      for (let index = 0; index < strikes.length; index++) {
        const { x, y, time, strength } = strikes[index]
        drops[index * 4] = x
        drops[index * 4 + 1] = y
        drops[index * 4 + 2] = (now - time) / 1000
        drops[index * 4 + 3] = strength
      }
      fields.draw(
        motion.matches ? 0 : seconds,
        shape,
        pointer,
        {
          kick: Math.min(1, accents[kick] * 1.65),
          snare: Math.min(1, accents[snare] * 1.8 + accents[hats] * 0.32),
          bass: peaks[bass],
          keys: Math.max(peaks[keys], peaks[pad] * 0.55),
          piano: peaks[piano],
          room: peaks[sleepRoom],
          water: Math.max(peaks[meditationAir], peaks[forestAmbience], peaks[strings]),
        },
        drops,
      )
    }

    function tick(now: number) {
      frame = requestAnimationFrame(tick)
      const elapsed = now - last
      last = now
      draw(Math.min(0.1, elapsed / 1000), now)
    }

    function sync() {
      cancelAnimationFrame(frame)
      if (document.hidden) return
      last = performance.now()
      draw(0)
      if (!motion.matches) frame = requestAnimationFrame(tick)
    }

    function resize() {
      if (!field) return
      width = field.clientWidth
      height = field.clientHeight
      if (!width || !height) return
      fields?.resize(width, height)
      if (!document.hidden) draw(0)
    }

    function position(event: PointerEvent) {
      if (!field || motion.matches) return
      const { left, top } = field.getBoundingClientRect()
      if (!height) return
      const x = (event.clientX - left - width / 2) / height
      const y = -(event.clientY - top - height / 2) / height
      return { x, y }
    }

    function move(event: PointerEvent) {
      if (event.pointerType === "touch" && event.buttons === 0) return
      const point = position(event)
      if (!point) return
      if (!pointer.inside) {
        pointer.x = pointer.targetX = point.x
        pointer.y = pointer.targetY = point.y
        pointer.stir = 0.24
      }
      pointer.stir = Math.min(
        1,
        pointer.stir + Math.hypot(point.x - pointer.targetX, point.y - pointer.targetY) * 4,
      )
      pointer.targetX = point.x
      pointer.targetY = point.y
      pointer.inside = true
    }

    function tap(event: PointerEvent) {
      if (
        sceneRef.current !== 1 ||
        (event.target instanceof Element && event.target.closest('[data-studio="dock"]'))
      )
        return
      const point = position(event)
      if (point) addStrike({ ...point, strength: -0.74, time: performance.now() })
    }

    function leave() {
      pointer.inside = false
    }

    function release(event: PointerEvent) {
      if (event.pointerType === "touch") leave()
    }

    function loseFields(event: Event) {
      event.preventDefault()
      fields = undefined
      draw(0)
    }

    function restoreFields() {
      if (!field) return
      fields = createFields(field)
      resize()
    }

    const size = new ResizeObserver(resize)
    size.observe(field)
    field.addEventListener("webglcontextlost", loseFields)
    field.addEventListener("webglcontextrestored", restoreFields)
    stage.addEventListener("pointermove", move)
    stage.addEventListener("pointerdown", tap)
    stage.addEventListener("pointerup", release)
    stage.addEventListener("pointerleave", leave)
    stage.addEventListener("pointercancel", leave)
    document.addEventListener("visibilitychange", sync)
    motion.addEventListener("change", sync)
    repaint.current = () => {
      if (motion.matches && !document.hidden) draw(0)
    }
    resize()
    sync()
    return () => {
      repaint.current = null
      cancelAnimationFrame(frame)
      size.disconnect()
      field.removeEventListener("webglcontextlost", loseFields)
      field.removeEventListener("webglcontextrestored", restoreFields)
      stage.removeEventListener("pointermove", move)
      stage.removeEventListener("pointerdown", tap)
      stage.removeEventListener("pointerup", release)
      stage.removeEventListener("pointerleave", leave)
      stage.removeEventListener("pointercancel", leave)
      document.removeEventListener("visibilitychange", sync)
      motion.removeEventListener("change", sync)
      title?.style.removeProperty("--title-energy")
      stage.removeAttribute("data-visual-fallback")
      fields?.dispose()
    }
  }, [audio])

  return <canvas ref={fieldsCanvas} data-studio="field-art" aria-hidden="true" />
}
