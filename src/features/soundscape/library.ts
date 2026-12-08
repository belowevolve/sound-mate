import { sampleSlots, type SampleSlot, type SourceWeights } from "./protocol"

const library = {
  kick: ["Damped kick", "Damped kick · softer stroke"],
  snare: ["Center snare", "Muted snare"],
  hats: ["Closed hi-hat", "Tightly closed hi-hat"],
  bass: ["Pizzicato double bass", "Finger-muted double bass"],
  keys: ["Knight upright · soft touch", "Knight upright · firmer touch"],
  texture: ["Light forest rain", "Forest leaves in the wind"],
  meditationAir: ["Park breeze", "Soft air"],
  handpan: ["Handpan · softened onset", "Handpan · open onset"],
  sleepRoom: ["Quiet room tone", "Muffled room tone"],
  sleepPiano: ["Knight upright · soft touch", "Knight upright · firmer touch"],
  bowls: ["Soft singing bowl", "Soft hand chime"],
  forestAmbience: ["Rustling leaves", "Light rain in the woods"],
  forestBirds: ["Soft whistle", "High chirp"],
} as const

export function recordingNames(slot: SampleSlot) {
  return library[slot]
}

// These palettes use different recordings for accents or registers.
export const pairedTakes: Partial<Record<SampleSlot, readonly string[]>> = {
  snare: ["Main hit", "Ghost hit"],
  hats: ["Accent hat", "Soft hit"],
  keys: ["E♭4", "F4", "G4", "A4"],
  handpan: ["C3", "D3", "F3", "A3", "C4", "D4", "E4", "F4", "G4", "A4", "C5"],
  sleepPiano: ["E♭4", "F4", "G4", "A4"],
}

export const librarySlots = Object.keys(sampleSlots) as SampleSlot[]
export type LibraryMix = Partial<Record<SampleSlot, SourceWeights>>

const defaultWeights: SourceWeights = [70, 30, 30]
const gentleWeights: SourceWeights = [85, 15, 30]
const storageKey = "belowevolve:library:v2"
const legacyKey = "belowevolve:library:v1"
type StoredSlot = SampleSlot | "bed" | "sleepBed" | "forestBed" | "bells"
const oldSlots: Partial<Record<SampleSlot, StoredSlot>> = {
  meditationAir: "bed",
  sleepRoom: "sleepBed",
  forestBirds: "forestBed",
  bowls: "bells",
}

export function weightsFor(mix: LibraryMix, slot: SampleSlot): SourceWeights {
  const preferred = slot === "handpan" || slot === "sleepPiano" ? gentleWeights : defaultWeights
  return mix[slot] ?? preferred
}

export function eligibleWeights(weights: SourceWeights, hasImport: boolean): SourceWeights {
  return [weights[0], weights[1], hasImport ? weights[2] : 0]
}

function validWeights(value: unknown): value is SourceWeights {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(
      (part) => typeof part === "number" && Number.isInteger(part) && part >= 0 && part <= 100,
    )
  )
}

export function readLibrary(): LibraryMix {
  try {
    const saved: Partial<Record<StoredSlot, unknown>> | null = JSON.parse(
      localStorage.getItem(storageKey) ?? "null",
    )
    const legacy: Partial<Record<StoredSlot, boolean>> | null = saved
      ? null
      : JSON.parse(localStorage.getItem(legacyKey) ?? "null")
    const mix: LibraryMix = {}
    for (const slot of librarySlots) {
      const old = oldSlots[slot] ?? slot
      const weights = saved?.[slot] ?? saved?.[old]
      if (validWeights(weights)) mix[slot] = weights
      else if ((legacy?.[slot] ?? legacy?.[old]) === true) mix[slot] = [30, 70, 30]
    }
    return mix
  } catch {
    return {}
  }
}

export function saveLibrary(mix: LibraryMix) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(mix))
  } catch {
    // Sound choices remain available in the active tab.
  }
}
