// Slider units live here; the worklet converts percentages for Rust.
export const controls = {
  tempo: {
    label: "Tempo",
    defaultValue: 82,
    min: 55,
    max: 160,
    unit: " BPM",
    description: "Sets the beat speed. Faster tempos leave out secondary hits.",
  },
  volume: { label: "Volume", defaultValue: 68 },
  movement: {
    label: "Rhythmic detail",
    defaultValue: 26,
    description: "Adds quieter drum hits and occasional bass pickups.",
  },
  drift: {
    label: "Pad motion",
    defaultValue: 55,
    description: "Moves the strings slightly across the stereo field over time.",
  },
  kick: { label: "Kick level", defaultValue: 36 },
  snare: { label: "Snare level", defaultValue: 20 },
  snareTone: {
    label: "Snare brightness",
    defaultValue: 38,
    description: "Controls how much of the snare’s upper frequencies come through.",
  },
  hats: { label: "Hats level", defaultValue: 22 },
  bass: { label: "Bass level", defaultValue: 53 },
  pad: { label: "Cello pad level", defaultValue: 66 },
  keys: { label: "Keys level", defaultValue: 22 },
  texture: { label: "Woodland texture level", defaultValue: 23 },
  meditationAir: { label: "Wind & air level", defaultValue: 65 },
  shore: { label: "Shore level", defaultValue: 55 },
  sleepRoom: { label: "Room tone level", defaultValue: 65 },
  forestAmbience: { label: "Forest ambience level", defaultValue: 65 },
  forestBirds: { label: "Distant birds level", defaultValue: 16 },
  bowlResonance: { label: "Bowl sustain level", defaultValue: 66 },
  handpan: { label: "Handpan level", defaultValue: 58 },
  handpanStrings: { label: "Strings level", defaultValue: 44 },
  bowls: { label: "Bowl & chime level", defaultValue: 40 },
  sleepPiano: { label: "Piano level", defaultValue: 61 },
  handpanSpacing: {
    label: "Handpan spacing",
    defaultValue: 18,
    min: 18,
    max: 75,
    unit: " s",
    description:
      "Minimum time between phrase starts. Increase it to leave more space after the last note.",
  },
  handpanHarmony: { label: "Handpan harmony", defaultValue: 0, min: 0, max: 2 },
  handpanSoftness: {
    label: "Strike softness",
    defaultValue: 68,
    description: "Softens the first moments of each note while keeping its ringing tail.",
  },
  sleepFixedMelody: { label: "Sleep melody", defaultValue: 0, min: 0, max: 1 },
  sleepSteadyBed: { label: "Sleep background", defaultValue: 0, min: 0, max: 1 },
  sleepPhraseSpacing: {
    label: "Piano spacing",
    defaultValue: 46,
    min: 28,
    max: 120,
    unit: " s",
    description: "Sets the minimum interval between the starts of three-note phrases.",
  },
  forestBirdSpacing: {
    label: "Time between calls",
    defaultValue: 49,
    min: 34,
    max: 120,
    unit: " s",
    description: "Minimum time between bird calls. The actual gap varies a little.",
  },
  air: { label: "Hat brightness", defaultValue: 28 },
  hatDecay: {
    label: "Hat decay",
    defaultValue: 47,
    description: "Shorten this if the hi-hat tails overlap too much.",
  },
  bassTone: { label: "Bass brightness", defaultValue: 39 },
  bassSustain: {
    label: "Bass sustain",
    defaultValue: 57,
    description: "Controls how long the bass fades after a note is released.",
  },
  brightness: { label: "Pad brightness", defaultValue: 37 },
  space: {
    label: "Keys room",
    defaultValue: 53,
    description: "Controls how much of the piano’s short room reflections you hear.",
  },
  width: {
    label: "Stereo width",
    defaultValue: 62,
    description: "Narrows or widens the sound. At 0% both channels play the same signal.",
  },
} as const

// These numbers match HandpanHarmony in the audio engine.
export const handpanHarmonies = [
  { value: "0", label: "Evolving · alternates both" },
  { value: "1", label: "Open · Fmaj7/A → Cadd9" },
  { value: "2", label: "Minor · Am7 → C6" },
]

// This order matches the engine meter array.
export const layerKeys = [
  "kick",
  "snare",
  "hats",
  "bass",
  "pad",
  "keys",
  "texture",
  "meditationAir",
  "handpan",
  "sleepPiano",
  "bowls",
  "handpanStrings",
  "sleepRoom",
  "forestAmbience",
  "forestBirds",
  "bowlResonance",
  "shore",
] as const
export type Layer = (typeof layerKeys)[number]
export type Control = keyof typeof controls
export type Mix = Record<Control, number>
type ControlConfig = {
  label: string
  defaultValue: number
  min?: number
  max?: number
  unit?: string
  description?: string
}

export const defaultMix = Object.fromEntries(
  Object.entries(controls).map(([key, control]) => [key, control.defaultValue]),
) as Mix

const storageKey = "belowevolve:mix:v2"
const oldControls: Partial<Record<Control, "bed" | "pad" | "bells">> = {
  meditationAir: "bed",
  sleepRoom: "bed",
  forestAmbience: "bed",
  bowlResonance: "pad",
  bowls: "bells",
}

export function controlConfig(key: Control): ControlConfig {
  return controls[key]
}

// Merge known saved values with defaults so older presets still load.
export function readMix(): Mix {
  const mix = { ...defaultMix }
  try {
    const saved: (Partial<Mix> & { bells?: number; bed?: number }) | null = JSON.parse(
      localStorage.getItem(storageKey) ?? "null",
    )
    for (const key of Object.keys(controls) as Control[]) {
      const old = oldControls[key]
      const value = saved?.[key] ?? (old && saved?.[old])
      const { min = 0, max = 100 } = controlConfig(key)
      if (typeof value === "number" && Number.isFinite(value)) {
        mix[key] = Math.min(max, Math.max(min, Math.round(value)))
      }
    }
  } catch {
    // The local state still works when storage is disabled.
  }
  return mix
}

export function saveMix(mix: Mix) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(mix))
  } catch {
    // The browser may reject writes in privacy mode or at its storage limit.
  }
}
