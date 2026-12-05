import engineUrl from "./engine.wasm?url&no-inline"
import processorUrl from "./processor.ts?worker&url"
import { layerKeys, type Mix } from "./mix"
import type { AudioCommand, AudioEvent, Sample, SampleSlot } from "./protocol"

const limits: Record<SampleSlot, number> = { hats: 1, bass: 4, texture: 25, snare: 1 }

export class SoundscapeAudio {
  private context = new AudioContext()
  private node?: AudioWorkletNode
  private disposed = false
  private mix: Mix
  private seed: number
  private onError: (message: string) => void
  private samples = new Map<SampleSlot, Sample>()
  private bassRoot = 40
  readonly analyser = this.context.createAnalyser()
  levels = Array.from(layerKeys, () => 0)

  constructor(mix: Mix, seed: number, onError: (message: string) => void) {
    this.mix = mix
    this.seed = seed
    this.onError = onError
    this.analyser.fftSize = 2048
  }

  async play() {
    // Resume inside the user gesture before waiting on network requests.
    await this.context.resume()

    if (!this.node) {
      const [response] = await Promise.all([
        fetch(engineUrl),
        this.context.audioWorklet.addModule(processorUrl),
      ])
      if (!response.ok) throw new Error("Could not load the audio engine.")
      const bytes = await response.arrayBuffer()
      if (this.disposed) return

      const node = new AudioWorkletNode(this.context, "belowevolve-soundscape", {
        numberOfInputs: 0,
        outputChannelCount: [2],
        processorOptions: { bytes, seed: this.seed },
      })
      this.node = node
      // Wait until Rust has initialized its buffers before sending controls.
      await new Promise<void>((resolve, reject) => {
        node.onprocessorerror = () => reject(new Error("Could not start the audio engine."))
        node.port.onmessage = ({ data }: MessageEvent<AudioEvent>) => {
          if (data.type === "ready") resolve()
        }
      })
      if (this.disposed) return

      node.onprocessorerror = () => this.onError("The audio engine stopped. Press play to restart.")
      node.port.onmessage = ({ data }: MessageEvent<AudioEvent>) => {
        if (data.type === "levels") this.levels = data.values
      }
      // The display reads the same master signal sent to the speakers.
      node.connect(this.analyser)
      this.analyser.connect(this.context.destination)
      this.setMix(this.mix)
      for (const [slot, sample] of this.samples) this.setSample(slot, sample)
    }

    this.post({ type: "play", playing: true })
  }

  private post(command: AudioCommand) {
    this.node?.port.postMessage(command)
  }

  pause() {
    this.post({ type: "play", playing: false })
  }

  setMix(mix: Mix) {
    this.mix = mix
    this.post({ type: "mix", mix })
  }

  async decodeSample(slot: SampleSlot, file: File): Promise<Sample> {
    if (file.size > 24 * 1024 * 1024) throw new Error("Choose an audio file under 24 MB.")
    const buffer = await this.context.decodeAudioData(await file.arrayBuffer()).catch(() => {
      throw new Error("Could not decode this file. Try WAV, MP3 or Ogg.")
    })
    const length = Math.min(buffer.length, Math.floor(buffer.sampleRate * limits[slot]))
    if (length < 2) throw new Error("The audio file is empty.")
    // Rust accepts mono PCM and uses the decoded rate for playback.
    const samples = new Float32Array(length)
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const source = buffer.getChannelData(channel)
      for (let index = 0; index < length; index++)
        samples[index] += source[index] / buffer.numberOfChannels
    }

    let peak = 0
    let power = 0
    for (const sample of samples) {
      peak = Math.max(peak, Math.abs(sample))
      power += sample * sample
    }
    // Level-match imports and taper truncated one-shots to prevent clicks.
    const rms = Math.sqrt(power / length)
    const gain = Math.min(
      7,
      0.82 / Math.max(peak, 0.001),
      slot === "texture" ? 0.045 / Math.max(rms, 0.001) : 7,
    )
    const tail = slot === "texture" ? 0 : Math.min(length, 0.02 * buffer.sampleRate)
    for (let index = 0; index < length; index++) {
      const fade = tail === 0 ? 1 : Math.min(1, (length - 1 - index) / tail)
      samples[index] *= gain * fade
    }
    return { samples, rate: buffer.sampleRate, name: file.name }
  }

  setSample(slot: SampleSlot, sample: Sample) {
    this.samples.set(slot, sample)
    this.post({ type: "sample", slot, sample, root: this.bassRoot })
  }

  restoreSample(slot: SampleSlot) {
    this.samples.delete(slot)
    if (slot === "bass") this.bassRoot = 40
    this.post({ type: "restore", slot })
  }

  setBassRoot(root: number) {
    this.bassRoot = root
    this.post({ type: "bass-root", root })
  }

  dispose() {
    this.disposed = true
    this.node?.port.close()
    this.node?.disconnect()
    this.analyser.disconnect()
    void this.context.close().catch(() => undefined)
  }
}
