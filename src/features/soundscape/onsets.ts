import type { SceneId } from "./session"

type Onset = { time: number; strength: number; scene: SceneId }

// The worklet can be several hits ahead of Bluetooth output. Consume each
// onset once, on the frame nearest its presentation time at the speakers.
export class OnsetQueue {
  private pending: Onset[] = []

  push(event: Onset) {
    if (this.pending.length === 32) this.pending.shift()
    this.pending.push(event)
  }

  take(now: number) {
    while (this.pending.length && this.pending[0].time <= now) {
      const event = this.pending.shift()!
      if (now - event.time < 350) return event
    }
  }

  clear() {
    this.pending.length = 0
  }
}
