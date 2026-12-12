// Count rendered frames so a background tab never depends on setInterval.
export class SessionTimer {
  private remaining = 0
  private gain = 1
  private ended = false
  private readonly rate: number
  private readonly recovery: number

  constructor(rate: number) {
    this.rate = rate
    this.recovery = 1 / (0.65 * rate)
  }

  get level() {
    return this.ended ? 0 : this.gain
  }

  get seconds() {
    return Math.ceil(this.remaining / this.rate)
  }

  set(seconds: number) {
    this.remaining = Math.round(seconds * this.rate)
  }

  resume() {
    this.ended = false
  }

  // Leave the transport ramp intact while the countdown is paused.
  next(playing: boolean) {
    if (this.ended) return 0
    if (!playing) return this.gain
    const target = this.remaining ? Math.min(1, this.remaining / (20 * this.rate)) : 1
    this.gain = Math.min(this.gain + this.recovery, target * target * (3 - 2 * target))
    if (this.remaining && --this.remaining === 0) this.ended = true
    return this.gain
  }
}
