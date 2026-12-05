import { layerKeys } from "./mix"
import { sampleSlots, type AudioCommand, type AudioEvent } from "./protocol"

declare const AudioWorkletProcessor: abstract new () => { port: MessagePort }
declare const sampleRate: number
declare function registerProcessor(name: string, processor: typeof SoundscapeProcessor): void

// These signatures describe the WASM exports from engine/src/wasm.rs.
type AudioExports = {
  memory: WebAssembly.Memory
  audio_init: (rate: number, seed: number) => number
  audio_capacity: () => number
  audio_levels: () => number
  audio_render: (frames: number) => void
  audio_play: (playing: number) => void
  audio_mix: (...values: number[]) => void
  audio_upload: (frames: number) => number
  audio_replace: (slot: number, rate: number, root: number) => void
  audio_restore: (slot: number) => void
  audio_bass_root: (root: number) => void
}

class SoundscapeProcessor extends AudioWorkletProcessor {
  private engine: AudioExports
  private capacity: number
  private samplePointer: number
  private levelPointer: number
  private samples: Float32Array
  private levels: Float32Array
  private peaks = Array.from(layerKeys, () => 0)
  private framesSinceMeter = 0

  constructor({ processorOptions }: { processorOptions: { bytes: ArrayBuffer; seed: number } }) {
    super()
    const module = new WebAssembly.Module(processorOptions.bytes)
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
      case "play":
        engine.audio_play(Number(message.playing))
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
        } = message.mix
        // Keep BPM in beats per minute and convert UI percentages to gains.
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
        )
        break
      }
      case "sample": {
        const { samples, rate } = message.sample
        const pointer = engine.audio_upload(samples.length)
        if (pointer === 0) break
        new Float32Array(engine.memory.buffer, pointer, samples.length).set(samples)
        engine.audio_replace(sampleSlots[message.slot], rate, message.root)
        this.refreshViews()
        break
      }
      case "restore":
        engine.audio_restore(sampleSlots[message.slot])
        this.refreshViews()
        break
      case "bass-root":
        engine.audio_bass_root(message.root)
        break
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

  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    const [left, right] = outputs[0]
    // Rust outputs interleaved stereo; Web Audio provides one buffer per channel.
    for (let offset = 0; offset < left.length; offset += this.capacity) {
      const frames = Math.min(this.capacity, left.length - offset)
      this.engine.audio_render(frames)
      for (let index = 0; index < frames; index++) {
        left[offset + index] = this.samples[index * 2]
        right[offset + index] = this.samples[index * 2 + 1]
      }
      for (let index = 0; index < this.peaks.length; index++) {
        this.peaks[index] = Math.max(this.peaks[index], this.levels[index])
      }
    }

    // Send peak telemetry at display rate, not for every audio block.
    this.framesSinceMeter += left.length
    if (this.framesSinceMeter >= sampleRate / 24) {
      this.post({ type: "levels", values: this.peaks })
      this.framesSinceMeter = 0
      this.peaks.fill(0)
    }
    return true
  }
}

registerProcessor("belowevolve-soundscape", SoundscapeProcessor)
