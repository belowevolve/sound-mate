import type { ThemeId } from "./session"

// Exact solution of a critically damped spring. Each particle uses these
// coordinates to travel between its three positions, retaining velocity on retarget.
export class StageMotion {
  readonly weights = new Float32Array(3)
  private velocity = new Float64Array(3)

  constructor(scene: ThemeId) {
    this.weights[scene] = 1
  }

  advance(scene: ThemeId, delta: number, reduced: boolean) {
    const rate = 5.3
    const decay = Math.exp(-rate * delta)
    for (let i = 0; i < 3; i++) {
      const target = Number(i === scene)
      const error = this.weights[i] - target
      const speed = this.velocity[i]
      const slope = speed + rate * error
      this.weights[i] = target + (error + slope * delta) * decay
      this.velocity[i] = (speed - rate * slope * delta) * decay
    }
    if (reduced || this.weights[scene] > 0.99995) {
      this.weights.fill(0)
      this.weights[scene] = 1
      this.velocity.fill(0)
    }
  }
}

// A low-discrepancy sequence visits the pool without clustering consecutive hits.
export function landing(index: number, width: number, height: number, center: number) {
  const x = ((0.29 + index * 0.61803398875) % 1) - 0.5
  const y = ((0.63 + index * 0.41421356237) % 1) - 0.5
  const unit = Math.min(height, width * 1.35)
  return [width / 2 + x * Math.min(width * 0.68, unit * 0.94), center + y * unit * 0.18]
}
