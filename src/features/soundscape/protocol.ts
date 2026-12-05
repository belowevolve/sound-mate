import type { Mix } from "./mix"

// Numeric sample IDs must match the WASM boundary.
export const sampleSlots = { hats: 0, bass: 1, texture: 2, snare: 3 } as const
export type SampleSlot = keyof typeof sampleSlots

export type Sample = {
  samples: Float32Array<ArrayBuffer>
  rate: number
  name: string
}

// Messages from the React-side session to the audio thread.
export type AudioCommand =
  | { type: "play"; playing: boolean }
  | { type: "mix"; mix: Mix }
  | { type: "sample"; slot: SampleSlot; sample: Sample; root: number }
  | { type: "restore"; slot: SampleSlot }
  | { type: "bass-root"; root: number }

export type AudioEvent = { type: "ready" } | { type: "levels"; values: number[] }
