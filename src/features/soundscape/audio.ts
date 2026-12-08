import engineUrl from "./engine.wasm?url&no-inline"
import processorUrl from "./processor.ts?worker&url"
import { layerKeys, type Mix } from "./mix"
import {
  isSampleSlot,
  sampleLimits,
  type AudioCommand,
  type AudioEvent,
  type PreviewSelection,
  type Sample,
  type SampleAudio,
  type SampleSlot,
  type SourceWeights,
} from "./protocol"
import { sceneFor, type SceneId, type SessionStart } from "./session"

type Preview = {
  request: number
  selection: PreviewSelection
  playback?: { source: AudioBufferSourceNode; fade: AudioParam }
}

export class SoundscapeAudio {
  private context = new AudioContext()
  private node?: AudioWorkletNode
  private nodeLoading?: Promise<void>
  private arrangement?: SessionStart
  private hasSession = false
  private playing = false
  private disposed = false
  private mix: Mix
  private onError: (message: string) => void
  private onSection: (section: number) => void
  private onPreviewChange: (selection: PreviewSelection | null) => void
  private preview?: Preview
  private previewRequest = 0
  private samples = new Map<SampleSlot, { sample: Sample; root: number }>()
  private sourceWeights = new Map<SampleSlot, SourceWeights>()
  private section = 0
  private theme: SceneId = 0
  readonly analyser = this.context.createAnalyser()
  levels = Array.from(layerKeys, () => 0)
  meditationStrike: { time: number; strength: number } | null = null

  constructor(
    mix: Mix,
    onError: (message: string) => void,
    onSection: (section: number) => void,
    onPreviewChange: (selection: PreviewSelection | null) => void,
  ) {
    this.mix = mix
    this.onError = onError
    this.onSection = onSection
    this.onPreviewChange = onPreviewChange
    this.analyser.fftSize = 2048
  }

  async play(start?: SessionStart) {
    if (start) {
      this.configure(start)
      this.setTheme(sceneFor(start.theme, start.meditationVariant))
    }

    // Resume inside the user gesture before waiting on network requests.
    await this.context.resume()

    if (!this.arrangement) throw new Error("Missing sound settings.")
    await this.prepareNode(start?.seed ?? 1)
    if (this.disposed) return

    if (!this.hasSession) {
      this.hasSession = true
      // Auditioning can prepare the node before playback. Apply the latest choices here.
      this.post({ type: "arrangement", session: this.arrangement })
      this.post({ type: "theme", theme: this.theme })
      this.setMix(this.mix)
      for (const [slot, weights] of this.sourceWeights) {
        this.post({ type: "source-weights", slot, weights })
      }
      for (const [slot, { sample, root }] of this.samples) {
        this.post({ type: "sample", slot, sample, root })
      }
    }

    this.playing = true
    this.post({ type: "play", playing: true })
  }

  configure(session: SessionStart) {
    this.arrangement = session
    if (this.hasSession) this.post({ type: "arrangement", session })
  }

  private async prepareNode(seed: number) {
    this.nodeLoading ??= this.createNode(seed)
    try {
      await this.nodeLoading
    } catch (reason) {
      this.nodeLoading = undefined
      throw reason
    }
  }

  private async createNode(seed: number) {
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
      processorOptions: { bytes, seed },
    })
    // Wait until Rust has initialized its buffers before sending controls.
    await new Promise<void>((resolve, reject) => {
      node.onprocessorerror = () => {
        node.port.close()
        reject(new Error("Could not start the audio engine."))
      }
      node.port.onmessage = ({ data }: MessageEvent<AudioEvent>) => {
        if (data.type === "ready") resolve()
      }
    })
    if (this.disposed) {
      node.port.close()
      return
    }

    this.node = node
    node.onprocessorerror = () =>
      this.onError("The audio engine stopped. Press Play to resume audio.")
    node.port.onmessage = ({ data }: MessageEvent<AudioEvent>) => {
      if (data.type === "levels") {
        this.levels = data.values
        if (data.theme === this.theme && data.section !== this.section) {
          this.section = data.section
          this.onSection(data.section)
        }
      } else if (data.type === "meditation-strike") {
        if (!this.playing || data.theme !== this.theme) return
        const context = this.context
        const stamp = context.getOutputTimestamp?.()
        const time =
          stamp?.performanceTime && stamp.contextTime !== undefined
            ? stamp.performanceTime + (data.time - stamp.contextTime) * 1000
            : performance.now() +
              (data.time -
                context.currentTime +
                context.baseLatency +
                (context.outputLatency ?? 0)) *
                1000
        this.meditationStrike = { time, strength: data.strength }
      } else if (data.type === "preview" && this.preview?.request === data.request) {
        if (data.audio) this.playPreview(this.preview, data.audio)
        else this.stopPreview()
      }
    }
    // The display reads the same master signal sent to the speakers.
    node.connect(this.analyser)
    this.analyser.connect(this.context.destination)
  }

  async togglePreview(selection: PreviewSelection) {
    const { slot, source, take } = selection
    const current = this.preview?.selection
    this.stopPreview()
    if (current?.slot === slot && current.source === source && current.take === take) return

    const preview: Preview = { request: ++this.previewRequest, selection }
    this.preview = preview
    this.onPreviewChange(selection)
    try {
      await this.context.resume()
      if (this.preview !== preview) return

      if (source === 2) {
        const sample = isSampleSlot(slot) ? this.samples.get(slot)?.sample : undefined
        if (sample) this.playPreview(preview, sample)
        else this.stopPreview()
      } else {
        await this.prepareNode(1)
        if (this.preview === preview)
          this.post({ type: "preview", request: preview.request, ...selection })
      }
    } catch (reason) {
      if (this.preview !== preview) return
      this.stopPreview()
      throw reason
    }
  }

  private playPreview(preview: Preview, { samples, side, rate }: SampleAudio) {
    const frames = Math.min(samples.length, rate * 5)
    const buffer = this.context.createBuffer(side ? 2 : 1, frames, rate)
    const left = buffer.getChannelData(0)
    const right = side ? buffer.getChannelData(1) : undefined
    let peak = 0
    for (let index = 0; index < frames; index++) {
      const mid = samples[index]
      const difference = side?.[index] ?? 0
      left[index] = mid + difference
      if (right) right[index] = mid - difference
      peak = Math.max(peak, Math.abs(mid) + Math.abs(difference))
    }

    const source = this.context.createBufferSource()
    const gain = this.context.createGain()
    const fade = this.context.createGain()
    source.buffer = buffer
    // Audition on a separate path so the sequencer and its meters stay untouched.
    source.connect(gain).connect(fade).connect(this.context.destination)
    const now = this.context.currentTime
    const end = now + buffer.duration
    const attack = Math.min(0.008, buffer.duration * 0.2)
    const release = Math.min(0.06, buffer.duration * 0.3)
    const level = Math.min(1.6, 0.27 / Math.max(peak, 0.001))
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(level, now + attack)
    gain.gain.setValueAtTime(level, end - release)
    gain.gain.linearRampToValueAtTime(0, end)
    preview.playback = { source, fade: fade.gain }
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      fade.disconnect()
      if (this.preview !== preview) return
      this.preview = undefined
      this.onPreviewChange(null)
    }
    source.start(now)
  }

  private stopPreview() {
    const preview = this.preview
    if (!preview) return
    this.preview = undefined
    if (preview.playback) {
      const { source, fade } = preview.playback
      const now = this.context.currentTime
      // Stopping uses a separate fade so it never interrupts the clip envelope.
      fade.setValueAtTime(1, now)
      fade.linearRampToValueAtTime(0, now + 0.025)
      source.stop(now + 0.025)
    }
    this.onPreviewChange(null)
  }

  private post(command: AudioCommand) {
    this.node?.port.postMessage(command)
  }

  pause() {
    this.playing = false
    this.meditationStrike = null
    this.post({ type: "play", playing: false })
  }

  setTheme(theme: SceneId) {
    this.meditationStrike = null
    this.stopPreview()
    this.theme = theme
    this.section = -1
    if (this.hasSession) this.post({ type: "theme", theme })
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
    const length = Math.min(
      buffer.length,
      4_800_000,
      Math.floor(buffer.sampleRate * sampleLimits[slot]),
    )
    if (length < 2) throw new Error("The audio file is empty.")
    // Keep stereo for tonal and ambient layers. Percussion and bass use the mid signal only.
    const samples = new Float32Array(length)
    const loop =
      slot === "texture" ||
      slot === "meditationAir" ||
      slot === "sleepRoom" ||
      slot === "forestAmbience"
    const stereo = loop || ["keys", "handpan", "sleepPiano", "bowls", "forestBirds"].includes(slot)
    const side = buffer.numberOfChannels === 2 && stereo ? new Float32Array(length) : undefined
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const source = buffer.getChannelData(channel)
      for (let index = 0; index < length; index++) {
        const value = source[index] / buffer.numberOfChannels
        samples[index] += value
        if (side) side[index] += channel === 0 ? value : -value
      }
    }

    let peak = 0
    let power = 0
    for (let index = 0; index < length; index++) {
      const mid = samples[index]
      const difference = side?.[index] ?? 0
      peak = Math.max(peak, Math.abs(mid) + Math.abs(difference))
      power += mid * mid + difference * difference
    }
    // Level-match imports and taper truncated one-shots to prevent clicks.
    const rms = Math.sqrt(power / length)
    const gain = Math.min(7, 0.82 / Math.max(peak, 0.001), loop ? 0.045 / Math.max(rms, 0.001) : 7)
    const tail = loop ? 0 : Math.min(length, 0.02 * buffer.sampleRate)
    for (let index = 0; index < length; index++) {
      const fade = tail === 0 ? 1 : Math.min(1, (length - 1 - index) / tail)
      samples[index] *= gain * fade
      if (side) side[index] *= gain * fade
    }
    return { samples, side, rate: buffer.sampleRate, name: file.name }
  }

  setSample(slot: SampleSlot, sample: Sample, root: number) {
    if (this.preview?.selection.slot === slot && this.preview.selection.source === 2) {
      this.stopPreview()
    }
    this.samples.set(slot, { sample, root })
    this.post({ type: "sample", slot, sample, root })
  }

  setSourceWeights(slot: SampleSlot, weights: SourceWeights) {
    const previous = this.sourceWeights.get(slot)
    if (previous?.every((weight, index) => weight === weights[index])) return
    this.sourceWeights.set(slot, weights)
    this.post({ type: "source-weights", slot, weights })
  }

  removeSample(slot: SampleSlot) {
    if (this.preview?.selection.slot === slot && this.preview.selection.source === 2) {
      this.stopPreview()
    }
    this.samples.delete(slot)
    this.post({ type: "remove-sample", slot })
  }

  setSampleRoot(slot: SampleSlot, root: number) {
    const current = this.samples.get(slot)
    if (!current) return
    current.root = root
    this.post({ type: "sample-root", slot, root })
  }

  dispose() {
    this.disposed = true
    this.preview = undefined
    this.node?.port.close()
    this.node?.disconnect()
    this.analyser.disconnect()
    void this.context.close().catch(() => undefined)
  }
}
