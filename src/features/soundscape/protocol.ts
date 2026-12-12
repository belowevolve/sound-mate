import type { Mix } from "./mix"
import type { SceneId, SessionStart } from "./session"

// Numeric sample IDs must match the WASM boundary.
export const sampleSlots = {
  hats: 0,
  bass: 1,
  texture: 2,
  snare: 3,
  kick: 4,
  keys: 5,
  meditationAir: 7,
  handpan: 8,
  sleepRoom: 9,
  sleepPiano: 10,
  bowls: 11,
  forestAmbience: 12,
  forestBirds: 14,
} as const
export type SampleSlot = keyof typeof sampleSlots
export function isSampleSlot(value: string): value is SampleSlot {
  return Object.hasOwn(sampleSlots, value)
}

export const previewSlots = { ...sampleSlots, pad: 6, bowlResonance: 13 } as const

export const sampleLimits: Record<SampleSlot, number> = {
  hats: 1,
  bass: 4,
  texture: 25,
  snare: 1,
  kick: 1,
  keys: 5,
  meditationAir: 60,
  handpan: 10,
  sleepRoom: 60,
  sleepPiano: 8,
  bowls: 12,
  forestAmbience: 60,
  forestBirds: 5,
}
export type SourceWeights = [original: number, alternate: number, imported: number]

export type PreviewSelection = {
  slot: keyof typeof previewSlots
  source: number
  take: number
}
export type SampleAudio = {
  samples: Float32Array<ArrayBuffer>
  side?: Float32Array<ArrayBuffer>
  rate: number
}

export type Sample = SampleAudio & { name: string }

export type BankSlot = "meditationAir" | "sleepRoom" | "forestAmbience" | "handpan"
export type BankTake = { source: number; take: number; planes: Float32Array<ArrayBuffer> }

export type AudioCommand =
  | { type: "bank"; slot: BankSlot; takes: BankTake[] }
  | { type: "timer"; seconds: number; revision: number }
  | { type: "play"; playing: boolean }
  | { type: "arrangement"; session: SessionStart }
  | { type: "theme"; theme: SceneId }
  | { type: "mix"; mix: Mix }
  | { type: "sample"; slot: SampleSlot; sample: Sample; root: number }
  | { type: "remove-sample"; slot: SampleSlot }
  | { type: "source-weights"; slot: SampleSlot; weights: SourceWeights }
  | { type: "sample-root"; slot: SampleSlot; root: number }
  | ({ type: "preview"; request: number } & PreviewSelection)

export type AudioEvent =
  | { type: "meditation-strike"; time: number; strength: number; theme: SceneId }
  | { type: "bank-ready"; slot: BankSlot; ok: boolean }
  | { type: "ready" }
  | { type: "levels"; values: number[]; section: number; theme: SceneId }
  | { type: "countdown"; seconds: number; revision: number }
  | { type: "preview"; request: number; audio: SampleAudio | null }
