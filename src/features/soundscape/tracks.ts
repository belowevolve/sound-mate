import * as Icons from "@/shared/ui/dot-icons"
import type { Layer, Control } from "./mix"
import type { PreviewSelection, SampleSlot } from "./protocol"

type BuiltInPreviews = { slot: PreviewSelection["slot"]; names: readonly string[] }
const celloPreviews: BuiltInPreviews = { slot: "pad", names: ["Cello G3", "Cello D4"] }
export const tracks: Record<
  Layer,
  {
    icon: typeof Icons.Kick
    family: "rhythm" | "tonal" | "ambient"
    source: string
    controls: readonly Control[]
    previews?: BuiltInPreviews
  }
> = {
  kick: { icon: Icons.Kick, family: "rhythm", source: "Recorded damped kick", controls: [] },
  snare: {
    icon: Icons.Snare,
    family: "rhythm",
    source: "Recorded acoustic snare",
    controls: ["snareTone"],
  },
  hats: {
    icon: Icons.Hats,
    family: "rhythm",
    source: "Recorded closed hi-hat",
    controls: ["air", "hatDecay"],
  },
  bass: {
    icon: Icons.Bass,
    family: "tonal",
    source: "Recorded pizzicato double bass",
    controls: ["bassTone", "bassSustain"],
  },
  pad: {
    icon: Icons.Strings,
    family: "tonal",
    source: "Bowed cello section",
    controls: ["brightness", "drift"],
    previews: celloPreviews,
  },
  keys: {
    icon: Icons.Keys,
    family: "tonal",
    source: "Recorded upright piano",
    controls: ["space"],
  },
  texture: {
    icon: Icons.Rain,
    family: "ambient",
    source: "Light rain and leaves in the wind",
    controls: [],
  },
  meditationAir: {
    icon: Icons.Wind,
    family: "ambient",
    source: "Park breeze and soft air",
    controls: [],
  },
  shore: {
    icon: Icons.Shore,
    family: "ambient",
    source: "Synthesized surf with slowly changing swells",
    controls: [],
  },
  sleepRoom: {
    icon: Icons.Room,
    family: "ambient",
    source: "Quiet and muffled room tones",
    controls: [],
  },
  forestAmbience: {
    icon: Icons.Trees,
    family: "ambient",
    source: "Rustling leaves and light rain",
    controls: [],
  },
  forestBirds: {
    icon: Icons.Birds,
    family: "ambient",
    source: "Occasional short calls",
    controls: ["forestBirdSpacing"],
  },
  handpan: {
    icon: Icons.Handpan,
    family: "tonal",
    source: "Recorded handpan",
    controls: ["handpanSoftness", "handpanSpacing"],
  },
  handpanStrings: {
    icon: Icons.Strings,
    family: "tonal",
    source: "Held cello notes follow the handpan harmony",
    controls: [],
    previews: celloPreviews,
  },
  bowls: {
    icon: Icons.Bowl,
    family: "tonal",
    source: "Recorded bowl and hand chime strikes",
    controls: [],
  },
  bowlResonance: {
    icon: Icons.Resonance,
    family: "tonal",
    source: "The held tone of the singing bowl",
    controls: [],
    previews: { slot: "bowlResonance", names: ["Singing bowl sustain"] },
  },
  sleepPiano: {
    icon: Icons.Keys,
    family: "tonal",
    source: "Returning three-note figure on Knight upright",
    controls: ["sleepPhraseSpacing"],
  },
}

// MIDI limits match the imported instrument ranges in the audio engine.
const noteNames = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"]
function notesThrough(highest: number) {
  const lowest = 24
  return Array.from({ length: highest - lowest + 1 }, (_, index) => {
    const midi = lowest + index
    return { value: String(midi), label: noteNames[midi % 12] + (Math.floor(midi / 12) - 1) }
  })
}
export const defaultRoots = { bass: 40, keys: 60, handpan: 62, sleepPiano: 60 }
type PitchedSlot = keyof typeof defaultRoots
const melodicNotes = notesThrough(76)
export const sourceNotes = {
  bass: notesThrough(72),
  keys: melodicNotes,
  handpan: melodicNotes,
  sleepPiano: melodicNotes,
} satisfies Record<PitchedSlot, typeof melodicNotes>

export function isPitched(slot: SampleSlot): slot is PitchedSlot {
  return Object.hasOwn(defaultRoots, slot)
}
