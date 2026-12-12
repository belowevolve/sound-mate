import { SessionTimer } from "./timer"
import { layerKeys } from "./mix"
import {
  previewSlots,
  sampleSlots,
  type AudioCommand,
  type AudioEvent,
  type BankSlot,
} from "./protocol"
import type { SceneId } from "./session"

declare const AudioWorkletProcessor: abstract new () => { port: MessagePort }
declare const sampleRate: number
declare const currentTime: number

declare function registerProcessor(name: string, processor: typeof SoundscapeProcessor): void

// These signatures describe the WASM exports from engine/src/wasm.rs.
type AudioExports = {
  memory: WebAssembly.Memory
  audio_init: (rate: number, seed: number) => number
  audio_capacity: () => number
  audio_visual_onset_frame: () => number
  audio_visual_onset_strength: () => number
  audio_levels: () => number
  audio_render: (frames: number) => void
  audio_play: (playing: number) => void
  audio_mix: (...values: number[]) => void
  audio_upload: (frames: number, stereo: number) => number
  audio_replace: (slot: number, rate: number, root: number, stereo: number) => void
  audio_remove_sample: (slot: number) => void
  audio_source_weights: (
    slot: number,
    original: number,
    alternate: number,
    imported: number,
  ) => void
  audio_sample_root: (slot: number, root: number) => void
  audio_preview: (slot: number, source: number, take: number) => number
  audio_arrangement: (
    opening: number,
    direction: number,
    transitionBars: number,
    extraBars: number,
    varyPiano: number,
    firstBranch: number,
    avoidRepeats: number,
    mood: number,
    motifs: number,
    seed: number,
  ) => void
  audio_section: () => number
  audio_theme: (theme: number) => void
}

class SoundscapeProcessor extends AudioWorkletProcessor {
  private uploads: {
    slot: BankSlot
    mid: number
    side: number
    planes: Float32Array
    offset: number
    last: boolean
  }[] = []
  private timer = new SessionTimer(sampleRate)
  private revision = 0
  private playing = false
  private releaseFrames = 0
  private engine: AudioExports
  private capacity: number
  private samplePointer: number
  private levelPointer: number
  private samples: Float32Array
  private levels: Float32Array
  private peaks = Array.from(layerKeys, () => 0)
  private framesSinceMeter = 0
  private theme: SceneId = 0

  constructor({
    processorOptions,
  }: {
    processorOptions: { module: WebAssembly.Module; seed: number }
  }) {
    super()
    const { module } = processorOptions
    this.engine = new WebAssembly.Instance(module).exports as unknown as AudioExports
    this.samplePointer = this.engine.audio_init(sampleRate, processorOptions.seed)
    this.capacity = this.engine.audio_capacity()
    this.levelPointer = this.engine.audio_levels()
    this.samples = new Float32Array(
      this.engine.memory.buffer,
      this.samplePointer,
      this.capacity * 2,
    )
    this.levels = new Float32Array(this.engine.memory.buffer, this.levelPointer, layerKeys.length)

    this.port.onmessage = ({ data }: MessageEvent<AudioCommand>) => this.command(data)
    this.post({ type: "ready" })
  }

  private post(event: AudioEvent) {
    this.port.postMessage(event)
  }

  private command(message: AudioCommand) {
    const engine = this.engine
    switch (message.type) {
      case "bank": {
        // The reserved clips use the same planar buffers as isolated previews.
        const pending = message.takes.map(({ take, source, planes }, index) => {
          const ptr = engine.audio_preview(sampleSlots[message.slot], source, take)
          const [mid, frames, , side] = new Uint32Array(engine.memory.buffer, ptr, 4)
          if (!ptr || !side || planes.length !== frames * 2) return null
          return {
            slot: message.slot,
            mid,
            side,
            planes,
            offset: 0,
            last: index === message.takes.length - 1,
          }
        })
        if (!pending.length || pending.some((item) => !item)) {
          this.post({ type: "bank-ready", slot: message.slot, ok: false })
        } else {
          for (const item of pending) if (item) this.uploads.push(item)
        }
        break
      }
      case "timer":
        this.revision = message.revision
        this.timer.set(message.seconds)
        break
      case "play":
        this.playing = message.playing
        if (this.playing) this.timer.resume()
        else this.releaseFrames = sampleRate * 0.35
        engine.audio_play(Number(message.playing))
        break
      case "arrangement": {
        const { session } = message
        engine.audio_arrangement(
          session.opening,
          session.direction,
          session.transitionBars,
          session.extraBars,
          Number(session.varyPiano),
          session.firstBranch,
          Number(session.avoidRepeats),
          session.mood,
          session.motifs,
          session.seed,
        )
        break
      }
      case "theme":
        this.theme = message.theme
        engine.audio_theme(this.theme)
        break
      case "mix": {
        const {
          tempo,
          volume,
          movement,
          kick,
          snare,
          snareTone,
          hats,
          bass,
          pad,
          keys,
          brightness,
          texture,
          air,
          hatDecay,
          bassTone,
          bassSustain,
          space,
          drift,
          width,
          meditationAir,
          handpan,
          sleepPiano,
          handpanSpacing,
          sleepPhraseSpacing,
          bowls,
          handpanHarmony,
          handpanSoftness,
          handpanStrings,
          sleepFixedMelody,
          sleepSteadyBed,
          sleepRoom,
          forestAmbience,
          forestBirds,
          bowlResonance,
          forestBirdSpacing,
          shore,
        } = message.mix
        // Pass tempo and timing in their own units. Convert percentages to gains.
        engine.audio_mix(
          tempo,
          volume / 100,
          movement / 100,
          kick / 100,
          snare / 100,
          snareTone / 100,
          hats / 100,
          bass / 100,
          pad / 100,
          keys / 100,
          brightness / 100,
          texture / 100,
          air / 100,
          hatDecay / 100,
          bassTone / 100,
          bassSustain / 100,
          space / 100,
          drift / 100,
          width / 100,
          meditationAir / 100,
          handpan / 100,
          sleepPiano / 100,
          handpanSpacing,
          sleepPhraseSpacing,
          bowls / 100,
          handpanHarmony,
          handpanSoftness / 100,
          handpanStrings / 100,
          sleepFixedMelody,
          sleepSteadyBed,
          sleepRoom / 100,
          forestAmbience / 100,
          forestBirds / 100,
          bowlResonance / 100,
          forestBirdSpacing,
          shore / 100,
        )
        break
      }
      case "sample": {
        const { samples, rate, side } = message.sample
        const stereo = Number(Boolean(side))
        const pointer = engine.audio_upload(samples.length, stereo)
        if (pointer === 0) break
        const upload = new Float32Array(
          engine.memory.buffer,
          pointer,
          samples.length * (1 + stereo),
        )
        upload.set(samples)
        if (side) upload.set(side, samples.length)
        engine.audio_replace(sampleSlots[message.slot], rate, message.root, stereo)
        this.refreshViews()
        break
      }
      case "source-weights":
        engine.audio_source_weights(sampleSlots[message.slot], ...message.weights)
        break
      case "remove-sample":
        engine.audio_remove_sample(sampleSlots[message.slot])
        break
      case "sample-root":
        engine.audio_sample_root(sampleSlots[message.slot], message.root)
        break
      case "preview": {
        const { slot, source, take, request } = message
        const pointer = engine.audio_preview(previewSlots[slot], source, take)
        if (pointer === 0) {
          this.post({ type: "preview", request, audio: null })
          break
        }
        // Copy a short audition before another command can change WASM memory.
        const memory = engine.memory.buffer
        const [start, frames, rate, sidePointer] = new Uint32Array(memory, pointer, 4)
        const length = Math.min(frames, rate * 5)
        const samples = new Float32Array(memory, start, length).slice()
        const side = sidePointer ? new Float32Array(memory, sidePointer, length).slice() : undefined
        const transfer = side ? [samples.buffer, side.buffer] : [samples.buffer]
        this.port.postMessage(
          { type: "preview", request, audio: { samples, side, rate } } satisfies AudioEvent,
          transfer,
        )
        break
      }
    }
  }

  // An import can grow WASM memory and invalidate the existing typed arrays.
  private refreshViews() {
    this.samples = new Float32Array(
      this.engine.memory.buffer,
      this.samplePointer,
      this.capacity * 2,
    )
    this.levels = new Float32Array(this.engine.memory.buffer, this.levelPointer, layerKeys.length)
  }

  // Bound work per quantum. A full stereo bed can contain two million frames.
  private upload() {
    const job = this.uploads[0]
    const { planes, offset } = job
    const length = planes.length / 2
    const frames = Math.min(this.playing ? 16384 : 65536, length - offset)
    const memory = new Float32Array(this.engine.memory.buffer)
    memory.set(planes.subarray(offset, offset + frames), job.mid / 4 + offset)
    memory.set(planes.subarray(length + offset, length + offset + frames), job.side / 4 + offset)
    job.offset += frames
    if (job.offset === length) {
      this.uploads.shift()
      if (job.last) this.post({ type: "bank-ready", slot: job.slot, ok: true })
    }
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    if (this.uploads.length) this.upload()
    const [left, right] = outputs[0]
    // Web Audio zeroes the outputs. Park the engine after its pause ramp
    // and a final silent meter report, while still allowing bank uploads.
    if (!this.playing) {
      if (this.releaseFrames <= 0) return true
      this.releaseFrames -= left.length
    }
    // Rust outputs interleaved stereo; Web Audio provides one buffer per channel.
    for (let offset = 0; offset < left.length; offset += this.capacity) {
      const frames = Math.min(this.capacity, left.length - offset)
      const seconds = this.timer.seconds
      this.engine.audio_render(frames)
      const onset = this.engine.audio_visual_onset_frame()
      let onsetGain = 0
      for (let index = 0; index < frames; index++) {
        const gain = this.timer.next(this.playing)
        if (index === onset) onsetGain = gain
        left[offset + index] = this.samples[index * 2] * gain
        right[offset + index] = this.samples[index * 2 + 1] * gain
      }
      if (onsetGain > 0) {
        this.post({
          type: "visual-onset",
          time: currentTime + (offset + onset) / sampleRate,
          strength: this.engine.audio_visual_onset_strength() * onsetGain,
          theme: this.theme,
        })
      }
      if (seconds !== this.timer.seconds) {
        if (!this.timer.seconds) {
          this.playing = false
          this.releaseFrames = sampleRate * 0.35
          this.engine.audio_play(0)
        }
        this.post({ type: "countdown", seconds: this.timer.seconds, revision: this.revision })
      }
      for (let index = 0; index < this.peaks.length; index++) {
        this.peaks[index] = Math.max(this.peaks[index], this.levels[index] * this.timer.level)
      }
    }

    // Send peak telemetry at display rate, not for every audio block.
    this.framesSinceMeter += left.length
    if (this.framesSinceMeter >= sampleRate / 24) {
      this.post({
        type: "levels",
        values: this.peaks,
        section: this.engine.audio_section(),
        theme: this.theme,
      })
      this.framesSinceMeter = 0
      this.peaks.fill(0)
    }
    return true
  }
}

registerProcessor("belowevolve-soundscape", SoundscapeProcessor)
