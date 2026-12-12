import { expect, test } from "bun:test"
import { OnsetQueue } from "../src/features/soundscape/onsets"
import { StageMotion, landing } from "../src/features/soundscape/stage-motion"

test("visual hits wait for speaker playback, fire once and skip stale events", () => {
  const queue = new OnsetQueue()
  const hit = { scene: 0, strength: 0.4, time: 500 } as const
  queue.push({ ...hit, time: 100 })
  queue.push(hit)
  expect(queue.take(499)).toBeUndefined()
  expect(queue.take(500)).toEqual(hit)
  expect(queue.take(516)).toBeUndefined()
  queue.push({ ...hit, time: 700 })
  queue.clear()
  expect(queue.take(700)).toBeUndefined()
})

test("motion is continuous when redirected and reaches the last scene", () => {
  const motion = new StageMotion(0)
  for (const scene of [1, 2, 1, 0, 2] as const) {
    for (let i = 0; i < 18; i++) {
      const previous = motion.weights.slice()
      motion.advance(scene, 1 / 60, false)
      expect(motion.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5)
      for (const [j, value] of motion.weights.entries()) {
        expect(value).toBeGreaterThanOrEqual(0)
        expect(Math.abs(value - previous[j])).toBeLessThan(0.034)
      }
    }
  }
  for (let i = 0; i < 180; i++) motion.advance(2, 1 / 60, false)
  expect([...motion.weights]).toEqual([0, 0, 1])
})

test("motion matches across refresh rates and respects reduced motion", () => {
  const results = [30, 60, 90, 120, 144].map((rate) => {
    const motion = new StageMotion(2)
    for (let i = 0; i < rate / 2; i++) motion.advance(0, 1 / rate, false)
    const result = motion.weights[0]
    motion.advance(1, 0, true)
    expect([...motion.weights]).toEqual([0, 1, 0])
    return result
  })
  for (const result of results) expect(result).toBeCloseTo(results[0], 5)
})

test("successive drops land apart and stay within the visible water", () => {
  for (const [w, h] of [
    [320, 568],
    [844, 390],
    [1440, 900],
    [2560, 1080],
  ]) {
    const center = h / 2
    let previous = 0
    for (let i = 0; i < 32; i++) {
      const [x, y] = landing(i, w, h, center)
      expect(Math.abs(x - w / 2)).toBeLessThan(w * 0.35)
      expect(Math.abs(y - center)).toBeLessThan(h * 0.1)
      if (i) expect(Math.abs(x - previous)).toBeGreaterThan(Math.min(w, h) * 0.24)
      previous = x
    }
  }
})
