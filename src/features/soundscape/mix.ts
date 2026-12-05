// Slider units live here; the worklet converts percentages for Rust.
export const controls = {
  tempo: { label: "Tempo", defaultValue: 112, min: 80, max: 160, unit: " BPM" },
  volume: { label: "Master", defaultValue: 68 },
  movement: { label: "Rhythmic variation", defaultValue: 34 },
  drift: { label: "Pad motion", defaultValue: 55 },
  kick: { label: "Kick level", defaultValue: 39 },
  snare: { label: "Snare level", defaultValue: 25 },
  snareTone: { label: "Snare brightness", defaultValue: 38 },
  hats: { label: "Hats level", defaultValue: 29 },
  bass: { label: "Bass level", defaultValue: 53 },
  pad: { label: "Pad level", defaultValue: 66 },
  keys: { label: "Keys level", defaultValue: 31 },
  texture: { label: "Texture level", defaultValue: 23 },
  air: { label: "Hat brightness", defaultValue: 37 },
  hatDecay: { label: "Hat decay", defaultValue: 47 },
  bassTone: { label: "Bass brightness", defaultValue: 39 },
  bassSustain: { label: "Bass sustain", defaultValue: 57 },
  brightness: { label: "Pad brightness", defaultValue: 37 },
  space: { label: "Keys echo", defaultValue: 53 },
} as const

// This order matches the engine meter array.
export const layerKeys = ["kick", "snare", "hats", "bass", "pad", "keys", "texture"] as const
export type Layer = (typeof layerKeys)[number]
export type Control = keyof typeof controls
export type Mix = Record<Control, number>
type ControlConfig = {
  label: string
  defaultValue: number
  min?: number
  max?: number
  unit?: string
}

export const defaultMix = Object.fromEntries(
  Object.entries(controls).map(([key, control]) => [key, control.defaultValue]),
) as Mix

const storageKey = "belowevolve:mix:v2"

export function controlConfig(key: Control): ControlConfig {
  return controls[key]
}

// Merge known saved values with defaults so older presets still load.
export function readMix(): Mix {
  const mix = { ...defaultMix }
  try {
    const saved: Partial<Mix> | null = JSON.parse(localStorage.getItem(storageKey) ?? "null")
    for (const key of Object.keys(controls) as Control[]) {
      const value = saved?.[key]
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
