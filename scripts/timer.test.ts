import { expect, test } from "bun:test"
import { SessionTimer } from "../src/features/soundscape/timer"

test("countdown follows rendered frames and pauses with the transport", () => {
  for (const rate of [44100, 48000, 96000]) {
    const timer = new SessionTimer(rate)
    timer.set(25)
    for (let frame = 0; frame < rate * 5; frame++) {
      if (timer.next(true) !== 1) throw new Error("Early attenuation")
    }
    expect(timer.seconds).toBe(20)
    let last = 1
    for (let second = 20; second > 0; second--) {
      for (let frame = 0; frame < rate; frame++) {
        const gain = timer.next(true)
        if (gain > last || gain < 0 || last - gain > 0.00001) throw new Error("Discontinuous fade")
        last = gain
      }
      for (let frame = 0; frame < rate; frame++) timer.next(false)
      expect(timer.seconds).toBe(second - 1)
    }
    expect(timer.next(true)).toBe(0)
    timer.resume()
    expect(timer.next(true)).toBeLessThan(0.001)
    for (let i = 0; i < rate; i++) timer.next(true)
    expect(timer.next(true)).toBe(1)
  }
})

test("cancel or extend a fading session without a volume jump", () => {
  for (const seconds of [0, 1500]) {
    const timer = new SessionTimer(48000)
    timer.set(20)
    for (let i = 0; i < 480000; i++) timer.next(true)
    timer.set(seconds)
    expect(timer.next(true)).toBeCloseTo(0.5, 3)
    for (let i = 0; i < 48000; i++) timer.next(true)
    expect(timer.next(true)).toBe(1)
  }
})
