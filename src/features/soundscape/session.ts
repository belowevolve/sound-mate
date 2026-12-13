import type { Layer } from "./mix"

export const timerMinutes = [15, 25, 30, 45, 60, 90] as const
export const openingOptions = ["Soft opening", "Rain first", "Early break"] as const
export const directionOptions = ["Balanced", "Calmer", "More groove"] as const
export const themeOptions = [
  { label: "Focus", icon: "focus", description: "Broken beats, bowed strings and sparse piano." },
  {
    label: "Meditation",
    icon: "lotus",
    description: "Singing bowls, a quiet forest or a slow handpan.",
  },
  {
    label: "Sleep",
    icon: "moon",
    description:
      "A returning three-note upright piano phrase over quiet room tone and gentle surf.",
  },
] as const
export type ThemeId = 0 | 1 | 2
export type SceneId = ThemeId | 3 | 4
export const scenes: Record<
  SceneId,
  { theme: ThemeId; art: string; layers: readonly [Layer, ...Layer[]] }
> = {
  0: {
    theme: 0,
    art: "golden",
    layers: ["kick", "snare", "hats", "bass", "pad", "keys", "texture"],
  },
  1: { theme: 1, art: "tide", layers: ["bowls", "bowlResonance", "meditationAir"] },
  2: { theme: 2, art: "night", layers: ["sleepPiano", "shore", "sleepRoom"] },
  3: { theme: 1, art: "rain", layers: ["forestAmbience", "forestBirds"] },
  4: { theme: 1, art: "dune", layers: ["handpan", "handpanStrings"] },
}

export type MeditationVariant = (typeof meditationVariants)[number]["value"]

export const meditationVariants = [
  { value: "handpan", scene: 4, label: "Handpan" },
  { value: "bowls", scene: 1, label: "Singing bowls" },
  { value: "forest", scene: 3, label: "Quiet forest" },
] as const

export function isMeditationVariant(value: unknown): value is MeditationVariant {
  return meditationVariants.some((variant) => variant.value === value)
}

function meditationOption(value: MeditationVariant) {
  return meditationVariants.find((variant) => variant.value === value) ?? meditationVariants[0]
}

export function meditationVariantLabel(value: MeditationVariant) {
  return meditationOption(value).label
}

export function sceneFor(theme: ThemeId, variant: MeditationVariant): SceneId {
  return theme === 1 ? meditationOption(variant).scene : theme
}

export const moodOptions = [
  { label: "Flow", description: "A soft pulse and occasional fragments of piano." },
  {
    label: "Rest",
    description:
      "Strings and field recordings, with a quiet three-note motif. Drums and bass are silent.",
  },
  { label: "Groove", description: "A clearer break and bass line, with the strings farther back." },
  {
    label: "Rain Room",
    description: "Rain and warmer strings over widely spaced drum hits.",
  },
  {
    label: "Slow Breaks",
    description: "A half-time backbeat, offbeat kick and a different chord progression.",
  },
] as const

export type SessionPreferences = {
  seedMode: "new" | "fixed"
  seed: string
  opening: "auto" | "0" | "1" | "2"
  theme: ThemeId
  meditationVariant: MeditationVariant
  direction: number
  mood: number
  motifs: number
  transitionBars: number
  extraBars: number
  varyPiano: boolean
  firstBranch: number
  avoidRepeats: boolean
}

export type SessionStart = {
  seed: number
  opening: number
  theme: ThemeId
  meditationVariant: MeditationVariant
  direction: number
  mood: number
  motifs: number
  transitionBars: number
  extraBars: number
  varyPiano: boolean
  firstBranch: number
  avoidRepeats: boolean
}

export const defaultSession: SessionPreferences = {
  seedMode: "new",
  seed: "84291",
  opening: "auto",
  theme: 0,
  meditationVariant: meditationVariants[0].value,
  direction: 0,
  mood: 0,
  motifs: 0,
  transitionBars: 2,
  extraBars: 0,
  varyPiano: true,
  firstBranch: 0,
  avoidRepeats: true,
}

const storageKey = "sound-mate:session:v2"
const lastOpeningKey = "belowevolve:last-opening:v1"
export const maxSeed = 0xffffffff

export function parseSeed(value: string) {
  const seed = Number(value.trim())
  return /^\d+$/.test(value.trim()) && Number.isInteger(seed) && seed >= 1 && seed <= maxSeed
    ? seed
    : undefined
}

function integer(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max
    ? value
    : fallback
}

export function readSession(): SessionPreferences {
  try {
    const current = localStorage.getItem(storageKey)
    const saved: Partial<SessionPreferences> | null = JSON.parse(
      current ?? localStorage.getItem("belowevolve:session:v1") ?? "null",
    )
    if (!saved) return { ...defaultSession }
    // The first version automatically persisted bowls, even before a first listen.
    if (!current && saved.meditationVariant === "bowls") delete saved.meditationVariant
    return {
      seedMode: saved.seedMode === "fixed" ? "fixed" : "new",
      seed:
        typeof saved.seed === "string" && parseSeed(saved.seed) ? saved.seed : defaultSession.seed,
      opening:
        saved.opening === "0" || saved.opening === "1" || saved.opening === "2"
          ? saved.opening
          : "auto",
      direction: integer(saved.direction, 0, 2, defaultSession.direction),
      theme: saved.theme === 1 || saved.theme === 2 ? saved.theme : 0,
      meditationVariant: isMeditationVariant(saved.meditationVariant)
        ? saved.meditationVariant
        : defaultSession.meditationVariant,
      mood: integer(saved.mood, 0, moodOptions.length - 1, defaultSession.mood),
      motifs: integer(saved.motifs, 0, 3, defaultSession.motifs),
      transitionBars: integer(saved.transitionBars, 1, 4, defaultSession.transitionBars),
      extraBars: integer(saved.extraBars, 0, 4, defaultSession.extraBars),
      varyPiano: typeof saved.varyPiano === "boolean" ? saved.varyPiano : defaultSession.varyPiano,
      firstBranch: integer(saved.firstBranch, 2, 4, defaultSession.firstBranch),
      avoidRepeats:
        typeof saved.avoidRepeats === "boolean" ? saved.avoidRepeats : defaultSession.avoidRepeats,
    }
  } catch {
    return { ...defaultSession }
  }
}

export function saveSession(settings: SessionPreferences) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(settings))
  } catch {
    // Session controls still work if storage is disabled.
  }
}

export function newSession(
  settings: SessionPreferences,
  lastOpening: number | undefined,
): SessionStart {
  let seed = parseSeed(settings.seed) ?? Number(defaultSession.seed)
  if (settings.seedMode === "new") {
    seed = randomSeed()
    if (settings.opening === "auto" && seed % openingOptions.length === lastOpening) {
      seed = seed === maxSeed ? 1 : seed + 1
    }
  }
  return sessionConfiguration(settings, seed)
}

export function randomSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0] || 1
}

export function sessionConfiguration(settings: SessionPreferences, seed: number): SessionStart {
  return {
    seed,
    opening: settings.opening === "auto" ? seed % openingOptions.length : Number(settings.opening),
    direction: settings.direction,
    theme: settings.theme,
    meditationVariant: settings.meditationVariant,
    mood: settings.mood,
    motifs: settings.motifs,
    transitionBars: settings.transitionBars,
    extraBars: settings.extraBars,
    varyPiano: settings.varyPiano,
    firstBranch: settings.firstBranch,
    avoidRepeats: settings.avoidRepeats,
  }
}

export function readLastOpening(): number | undefined {
  try {
    const value = localStorage.getItem(lastOpeningKey)
    return value !== null && /^[0-2]$/.test(value) ? Number(value) : undefined
  } catch {
    return undefined
  }
}

export function saveLastOpening(opening: number) {
  try {
    localStorage.setItem(lastOpeningKey, String(opening))
  } catch {
    // The player can still choose an opening when storage is disabled.
  }
}
