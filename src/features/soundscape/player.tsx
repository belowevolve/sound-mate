import { useSheetDismiss } from "./use-sheet-dismiss"
import "./studio.css"
import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog"
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import {
  Activity,
  AudioLines,
  Bell,
  ChevronRight,
  CircleAlert,
  CloudRain,
  Disc3,
  Drum,
  Guitar,
  Piano,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Waves,
  X,
} from "lucide-react"
import { Button } from "@/shared/ui/button"
import { Slider } from "@/shared/ui/slider"
import { prepareEngine, SoundscapeAudio } from "./audio"
import { eligibleWeights, librarySlots, readLibrary, saveLibrary, weightsFor } from "./library"
import { RecordingImport } from "./recording-import"
import {
  controlConfig,
  defaultMix,
  layerKeys,
  readMix,
  saveMix,
  type Control,
  type Layer,
  type Mix,
} from "./mix"
import {
  isSampleSlot,
  type PreviewSelection,
  type Sample,
  type SampleSlot,
  type SourceWeights,
} from "./protocol"
import {
  newSession,
  sceneFor,
  parseSeed,
  randomSeed,
  readLastOpening,
  readSession,
  saveLastOpening,
  saveSession,
  sessionConfiguration,
  type SessionPreferences,
  type SessionStart,
  type SceneId,
  type ThemeId,
  type MeditationVariant,
} from "./session"
import { SessionControls } from "./session-controls"
import { SettingSelect } from "./setting-select"
import { SamplePreviewButton, SourceMix } from "./source-mix"
import { useLayerMeters, type LayerMeters } from "./signal"
import { Soundstage, type Transport } from "./soundstage"

type BuiltInPreviews = { slot: PreviewSelection["slot"]; names: readonly string[] }
const celloPreviews: BuiltInPreviews = { slot: "pad", names: ["Cello G3", "Cello D4"] }
const tracks: Record<
  Layer,
  { label: string; source: string; controls: readonly Control[]; previews?: BuiltInPreviews }
> = {
  kick: { label: "Kick", source: "Recorded damped kick", controls: [] },
  snare: { label: "Snare", source: "Recorded acoustic snare", controls: ["snareTone"] },
  hats: { label: "Hats", source: "Recorded closed hi-hat", controls: ["air", "hatDecay"] },
  bass: {
    label: "Bass",
    source: "Recorded pizzicato double bass",
    controls: ["bassTone", "bassSustain"],
  },
  pad: {
    label: "Cello pad",
    source: "Bowed cello section",
    controls: ["brightness", "drift"],
    previews: celloPreviews,
  },
  keys: { label: "Keys", source: "Recorded upright piano", controls: ["space"] },
  texture: { label: "Woodland texture", source: "Light rain and leaves in the wind", controls: [] },
  meditationAir: { label: "Wind & air", source: "Park breeze and soft air", controls: [] },
  shore: { label: "Shore", source: "Synthesized surf with slowly changing swells", controls: [] },
  sleepRoom: { label: "Room tone", source: "Quiet and muffled room tones", controls: [] },
  forestAmbience: {
    label: "Forest ambience",
    source: "Rustling leaves and light rain",
    controls: [],
  },
  forestBirds: {
    label: "Distant birds",
    source: "Occasional short calls",
    controls: ["forestBirdSpacing"],
  },
  handpan: {
    label: "Handpan",
    source: "Recorded handpan",
    controls: ["handpanSoftness", "handpanSpacing"],
  },
  handpanStrings: {
    label: "Strings",
    source: "Held cello notes follow the handpan harmony",
    controls: [],
    previews: celloPreviews,
  },
  bowls: { label: "Bowl & chime", source: "Recorded bowl and hand chime strikes", controls: [] },
  bowlResonance: {
    label: "Bowl sustain",
    source: "The held tone of the singing bowl",
    controls: [],
    previews: { slot: "bowlResonance", names: ["Singing bowl sustain"] },
  },
  sleepPiano: {
    label: "Piano",
    source: "Returning three-note figure on Knight upright",
    controls: ["sleepPhraseSpacing"],
  },
}

const trackIcons = {
  kick: Disc3,
  snare: Drum,
  hats: Activity,
  bass: Guitar,
  pad: Waves,
  keys: Piano,
  texture: CloudRain,
  meditationAir: Waves,
  sleepRoom: Waves,
  shore: Waves,
  forestAmbience: CloudRain,
  forestBirds: Activity,
  handpan: Disc3,
  handpanStrings: Waves,
  bowls: Bell,
  bowlResonance: Waves,
  sleepPiano: Piano,
} satisfies Record<Layer, typeof Drum>

const lofiLayers: readonly Layer[] = ["kick", "snare", "hats", "bass", "pad", "keys", "texture"]
const sleepLayers: readonly Layer[] = ["sleepPiano", "shore", "sleepRoom"]
const meditationLayers: Record<MeditationVariant, readonly Layer[]> = {
  bowls: ["bowls", "bowlResonance", "meditationAir"],
  forest: ["forestAmbience", "forestBirds"],
  handpan: ["handpan", "handpanStrings"],
}

function layersFor(theme: ThemeId, variant: MeditationVariant) {
  if (theme === 1) return meditationLayers[variant]
  return theme === 2 ? sleepLayers : lofiLayers
}

const noteNames = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"]
const sourceNotes = Array.from({ length: 53 }, (_, index) => {
  const midi = 24 + index
  return { value: String(midi), label: noteNames[midi % 12] + (Math.floor(midi / 12) - 1) }
})
const importedOnly: SourceWeights = [0, 0, 100]
const defaultRoots = { bass: 40, keys: 60, handpan: 62, sleepPiano: 60 }
type PitchedSlot = keyof typeof defaultRoots

function isPitched(slot: SampleSlot): slot is PitchedSlot {
  return Object.hasOwn(defaultRoots, slot)
}

// Apply mute and solo to playback without changing the saved faders.
function playbackMix(mix: Mix, muted: readonly Layer[], solo: Layer | null): Mix {
  const result = { ...mix }
  for (const layer of layerKeys) {
    if (muted.includes(layer) || (solo && solo !== layer)) result[layer] = 0
  }
  return result
}

function canPrefetch() {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  }
  return !connection?.saveData && (!connection?.effectiveType || connection.effectiveType === "4g")
}

export function SoundscapePlayer() {
  // Keep the audio session alive between React renders.
  const queuedSeed = useRef<number | null>(null)
  const audio = useRef<SoundscapeAudio | null>(null)
  const meters = useRef<LayerMeters>({})
  const trackTab = useRef<HTMLButtonElement>(null)
  const [mix, setMix] = useState(readMix)
  const [studioOpen, setStudioOpen] = useState(false)
  const dismiss = useSheetDismiss(() => setStudioOpen(false))
  const [settings, setSettings] = useState(readSession)
  const [sources, setSources] = useState(readLibrary)
  const [active, setActive] = useState<SessionStart | null>(null)
  const [seconds, setSeconds] = useState(0)
  const [pendingScene, setPendingScene] = useState<SceneId | null>(null)
  const selection = useRef(0)
  const [section, setSection] = useState(0)
  const [transport, setTransport] = useState<Transport>("ready")
  const [panel, setPanel] = useState<"mixer" | "track" | "output" | "session">("mixer")
  const [selectedLayer, setSelected] = useState<Layer>("bass")
  const [muted, setMuted] = useState<Layer[]>([])
  const [solo, setSolo] = useState<Layer | null>(null)
  const [imports, setImports] = useState<Partial<Record<SampleSlot, Sample>>>({})
  const [isolatedRecordings, setIsolatedRecordings] = useState<SampleSlot[]>([])
  const [preview, setPreview] = useState<PreviewSelection | null>(null)
  const [roots, setRoots] = useState(defaultRoots)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState("")

  useLayerMeters(audio, meters, studioOpen)
  useEffect(() => {
    if (transport !== "playing" || settings.theme !== 1 || settings.meditationVariant === "forest")
      return
    if (!canPrefetch()) return
    // Warm the adjoining forest while listening to bowls or handpan.
    const id = window.setTimeout(
      () => void audio.current?.prepareScene(3).catch(() => undefined),
      350,
    )
    return () => window.clearTimeout(id)
  }, [transport, settings.theme, settings.meditationVariant])
  useEffect(() => {
    if (!canPrefetch()) return
    const id = window.setTimeout(() => void prepareEngine().catch(() => undefined), 350)
    return () => window.clearTimeout(id)
  }, [])

  useEffect(() => {
    return () => {
      audio.current?.dispose()
      audio.current = null
    }
  }, [])

  useEffect(() => {
    saveMix(mix)
  }, [mix])
  useEffect(() => {
    audio.current?.setMix(playbackMix(mix, muted, solo))
  }, [mix, muted, solo])

  useEffect(() => {
    saveSession(settings)
  }, [settings])
  useEffect(() => {
    saveLibrary(sources)
  }, [sources])
  useEffect(() => {
    for (const slot of librarySlots) {
      audio.current?.setSourceWeights(
        slot,
        eligibleWeights(
          isolatedRecordings.includes(slot) ? importedOnly : weightsFor(sources, slot),
          Boolean(imports[slot]),
        ),
      )
    }
  }, [sources, imports, isolatedRecordings])

  function getRoot(slot: SampleSlot) {
    return isPitched(slot) ? roots[slot] : 40
  }

  function change(key: Control, value: number) {
    setMix((current) => ({ ...current, [key]: value }))
  }

  function updateSettings(next: SessionPreferences, seedOverride?: number) {
    setSettings(next)
    if (!active) return

    const seed =
      seedOverride ??
      (next.seedMode === "fixed"
        ? (parseSeed(next.seed) ?? active.seed)
        : settings.seedMode === "fixed"
          ? randomSeed()
          : active.seed)
    const configuration = sessionConfiguration(next, seed)
    audio.current?.configure(configuration)
    setActive(configuration)
  }

  function shuffleSeed() {
    if (!active) {
      // Hold the generated seed until the first Play, even in automatic mode.
      const seed = randomSeed()
      if (settings.seedMode === "fixed") setSettings({ ...settings, seed: String(seed) })
      else queuedSeed.current = seed
      return
    }

    // Give automatic openings a different color on a deliberate regenerate.
    const { seed } = newSession({ ...settings, seedMode: "new" }, active.opening)
    updateSettings(
      settings.seedMode === "fixed" ? { ...settings, seed: String(seed) } : settings,
      seed,
    )
  }

  async function chooseTheme(theme: ThemeId, meditationVariant = settings.meditationVariant) {
    const request = ++selection.current
    setPendingScene(null)
    setError("")
    if (theme === settings.theme && meditationVariant === settings.meditationVariant) return
    const scene = sceneFor(theme, meditationVariant)
    if (audio.current?.initialized) {
      setPendingScene(scene)
      try {
        await audio.current.prepareScene(scene)
      } catch (reason) {
        if (request === selection.current)
          setError(reason instanceof Error ? reason.message : "Could not load the soundscape.")
        return
      } finally {
        if (request === selection.current) setPendingScene(null)
      }
      if (request !== selection.current) return
    }
    setSettings((current) => ({ ...current, theme, meditationVariant }))
    setSolo(null)
    audio.current?.setTheme(scene)
    setActive((current) => current && { ...current, theme, meditationVariant })
    setSection(0)
  }

  function setTimer(next: number) {
    setSeconds(next)
    audio.current?.setTimer(next)
  }

  function reportError(message: string) {
    selection.current++
    setPendingScene(null)
    audio.current?.dispose()
    audio.current = null
    setTransport("ready")
    setActive(null)
    setPreview(null)
    setError(message)
  }

  // Reuse the transport and restore imports if the previous session failed.
  function getSession() {
    if (audio.current) return audio.current
    const session = new SoundscapeAudio(
      playbackMix(mix, muted, solo),
      reportError,
      (remaining) => {
        setSeconds(remaining)
        if (!remaining) setTransport("ready")
      },
      setSection,
      setPreview,
    )
    for (const slot of librarySlots) {
      const sample = imports[slot]
      const weights = isolatedRecordings.includes(slot) ? importedOnly : weightsFor(sources, slot)
      session.setSourceWeights(slot, eligibleWeights(weights, Boolean(sample)))
      if (sample) session.setSample(slot, sample, getRoot(slot))
    }
    audio.current = session
    return session
  }

  async function startPlayback() {
    const start = !active
    if (start && settings.seedMode === "fixed" && parseSeed(settings.seed) === undefined) {
      setError("Enter a valid seed in Session.")
      return
    }

    setTransport("loading")
    setError("")
    const next = start
      ? settings.seedMode === "new" && queuedSeed.current
        ? sessionConfiguration(settings, queuedSeed.current)
        : newSession(settings, readLastOpening())
      : undefined
    let session = audio.current
    try {
      session = getSession()
      if (next) {
        session.setTimer(seconds)
        setActive(next)
      }
      await session.play(next)
      if (audio.current !== session) return
      if (next) {
        queuedSeed.current = null
        saveLastOpening(next.opening)
      }
      setTransport("playing")
    } catch (reason) {
      if (audio.current === session) {
        reportError(reason instanceof Error ? reason.message : "Could not start the audio.")
      }
    }
  }

  function togglePlayback() {
    if (transport === "loading") {
      reportError("")
    } else if (transport === "playing") {
      audio.current?.pause()
      setTransport("ready")
    } else {
      void startPlayback()
    }
  }

  async function togglePreview(selection: PreviewSelection) {
    setError("")
    try {
      await getSession().togglePreview(selection)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not preview this recording.")
    }
  }

  async function importSample(slot: SampleSlot, load: File | (() => Promise<File>), note?: number) {
    setImporting(true)
    setError("")
    try {
      const session = getSession()
      const file = typeof load === "function" ? await load() : load
      const sample = await session.decodeSample(slot, file)
      if (audio.current === session) {
        if (note !== undefined && isPitched(slot)) {
          setRoots((current) => ({ ...current, [slot]: note }))
        }
        session.setSample(slot, sample, note ?? getRoot(slot))
        setImports((previous) => ({ ...previous, [slot]: sample }))
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open this audio file.")
    } finally {
      setImporting(false)
    }
  }

  function changeWeights(slot: SampleSlot, weights: SourceWeights) {
    setSources((previous) => ({ ...previous, [slot]: weights }))
  }

  function removeSample(slot: SampleSlot) {
    audio.current?.removeSample(slot)
    setImports((previous) => ({ ...previous, [slot]: undefined }))
    setIsolatedRecordings((previous) => previous.filter((item) => item !== slot))
  }

  const theme = settings.theme
  const visibleLayers = layersFor(theme, settings.meditationVariant)
  const selected = visibleLayers.includes(selectedLayer) ? selectedLayer : visibleLayers[0]
  const track = tracks[selected]
  const TrackIcon = trackIcons[selected]
  const slot = isSampleSlot(selected) ? selected : undefined
  const builtIn = track.previews
  const customSample = slot ? imports[slot] : undefined
  const isolated = Boolean(customSample && slot && isolatedRecordings.includes(slot))

  return (
    <main data-studio="player" data-scene={theme}>
      <Dialog
        presentation="auto"
        closeOnOutsidePress
        open={studioOpen}
        onOpenChange={setStudioOpen}
      >
        <Soundstage
          scene={theme}
          pendingScene={pendingScene}
          meditationVariant={settings.meditationVariant}
          transport={transport}
          hasSession={Boolean(active)}
          audio={audio}
          volume={mix.volume}
          seconds={seconds}
          setTimer={setTimer}
          togglePlayback={togglePlayback}
          regenerateVariation={shuffleSeed}
          chooseScene={chooseTheme}
          soundSettings={
            <DialogTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  data-studio="studio-trigger"
                  aria-label="Sound settings"
                  title="Sound settings"
                />
              }
            >
              <SlidersHorizontal aria-hidden="true" />
            </DialogTrigger>
          }
        />

        {error && !studioOpen && (
          <p role="alert" data-studio="stage-error">
            <CircleAlert aria-hidden="true" />
            {error}
          </p>
        )}

        <DialogContent {...dismiss} data-studio="drawer" data-scene={theme} initialFocus="content">
          <header data-studio="drawer-header">
            <DialogTitle>Sound settings</DialogTitle>
            <DialogClose
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  data-studio="drawer-close"
                  aria-label="Close sound settings"
                />
              }
            >
              <X aria-hidden="true" />
            </DialogClose>
          </header>
          {error && (
            <p role="alert" data-studio="error">
              <CircleAlert aria-hidden="true" />
              {error}
            </p>
          )}

          <Tabs
            data-studio="inspector"
            value={panel}
            onValueChange={(next) => {
              if (next) setPanel(next)
            }}
          >
            <SettingsPanels>
              <TabsPanel value="mixer" data-studio="tab-panel">
                <section data-studio="tracks" aria-label="Track mixer">
                  <div data-studio="master">
                    <MixControl control="volume" mix={mix} onChange={change} />
                  </div>
                  <div data-studio="track-table" key={theme}>
                    <div data-studio="track-labels" data-mono="" aria-hidden="true">
                      <span>Track</span>
                      <span>Level</span>
                      <span>Mix</span>
                    </div>
                    {visibleLayers.map((layer) => {
                      const { label } = tracks[layer]
                      const isMuted = muted.includes(layer)
                      const Icon = trackIcons[layer]
                      return (
                        <div
                          key={layer}
                          data-studio="track"
                          data-layer={layer}
                          data-selected={selected === layer}
                          data-silent={isMuted || (solo !== null && solo !== layer)}
                        >
                          <Button
                            variant="ghost"
                            data-studio="track-name"
                            aria-pressed={selected === layer}
                            onClick={() => {
                              setSelected(layer)
                              setPanel("track")
                              requestAnimationFrame(() => trackTab.current?.focus())
                            }}
                          >
                            <Icon aria-hidden="true" />
                            <span>{label}</span>
                            <ChevronRight data-studio="track-arrow" aria-hidden="true" />
                          </Button>
                          <div data-studio="track-level">
                            <Slider
                              aria-label={`${label} level`}
                              value={mix[layer]}
                              onValueChange={(value) => {
                                if (typeof value === "number") change(layer, value)
                              }}
                            />
                            <output aria-hidden="true" data-studio="track-value" data-mono="">
                              {mix[layer]}%
                            </output>
                            <meter
                              data-slot="soundscape-meter"
                              aria-label={`${label} signal`}
                              min={-60}
                              max={0}
                              value={-60}
                              ref={(element) => {
                                if (element) meters.current[layer] = element
                                else delete meters.current[layer]
                              }}
                            />
                          </div>
                          <div data-studio="track-switches">
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              data-studio="mute"
                              aria-label={`Mute ${label}`}
                              aria-pressed={isMuted}
                              title={`Mute ${label}`}
                              onClick={() =>
                                setMuted((active) =>
                                  isMuted
                                    ? active.filter((key) => key !== layer)
                                    : [...active, layer],
                                )
                              }
                            >
                              M
                            </Button>
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              aria-label={`Solo ${label}`}
                              aria-pressed={solo === layer}
                              title={`Solo ${label}`}
                              onClick={() => setSolo(solo === layer ? null : layer)}
                            >
                              S
                            </Button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              </TabsPanel>
              <TabsPanel value="output" data-studio="tab-panel">
                <section data-studio="live" aria-labelledby="live-heading">
                  <div data-studio="panel-header">
                    <div data-studio="panel-heading">
                      <Activity aria-hidden="true" />
                      <h2 id="live-heading">Playback</h2>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setMix(defaultMix)
                        setMuted([])
                        setSolo(null)
                      }}
                    >
                      <RotateCcw aria-hidden="true" />
                      Reset mix
                    </Button>
                  </div>
                  <div data-studio="live-grid">
                    <MixControl control="width" mix={mix} onChange={change} />
                    {theme === 0 && (
                      <>
                        <div>
                          <MixControl control="tempo" mix={mix} onChange={change} />
                          <div data-studio="tempo-presets">
                            {[64, 80, 96, 120].map((bpm) => (
                              <Button
                                key={bpm}
                                size="xs"
                                variant="ghost"
                                aria-label={`Set tempo to ${bpm} BPM`}
                                aria-pressed={mix.tempo === bpm}
                                onClick={() => change("tempo", bpm)}
                              >
                                {bpm}
                              </Button>
                            ))}
                          </div>
                        </div>
                        <MixControl control="movement" mix={mix} onChange={change} />
                      </>
                    )}
                  </div>
                </section>
              </TabsPanel>
              <TabsPanel value="session" data-studio="tab-panel">
                <SessionControls
                  settings={settings}
                  update={updateSettings}
                  active={active}
                  section={section}
                  busy={transport === "loading"}
                  chooseMeditationVariant={(variant) => chooseTheme(1, variant)}
                  mix={mix}
                  changeMix={change}
                  shuffleSeed={shuffleSeed}
                />
              </TabsPanel>
              <TabsPanel value="track" data-studio="tab-panel">
                <section
                  data-studio="track-details"
                  data-layer={selected}
                  key={`${theme}-${selected}`}
                  aria-label={`${track.label} settings`}
                >
                  <div data-studio="detail-heading">
                    <span data-studio="detail-icon">
                      <TrackIcon aria-hidden="true" />
                    </span>
                    <div>
                      <h2>{track.label}</h2>
                      <p>{track.source}</p>
                    </div>
                  </div>

                  {track.controls.map((control) => (
                    <MixControl key={control} control={control} mix={mix} onChange={change} />
                  ))}

                  {builtIn && (
                    <div className="flex flex-wrap gap-3">
                      {builtIn.names.map((name, take) => (
                        <div
                          key={name}
                          className="flex items-center gap-1 text-xs text-muted-foreground"
                        >
                          <SamplePreviewButton
                            name={name}
                            selection={{ slot: builtIn.slot, source: 0, take }}
                            preview={preview}
                            togglePreview={(selection) => void togglePreview(selection)}
                          />
                          {name}
                        </div>
                      ))}
                    </div>
                  )}

                  {slot && (
                    <div data-studio="recordings">
                      <SourceMix
                        slot={slot}
                        fileName={customSample?.name}
                        weights={isolated ? importedOnly : weightsFor(sources, slot)}
                        isolated={isolated}
                        change={(weights) => changeWeights(slot, weights)}
                        preview={preview}
                        togglePreview={(selection) => void togglePreview(selection)}
                      />
                      <RecordingImport
                        slot={slot}
                        loaded={Boolean(customSample)}
                        isolated={isolated}
                        busy={importing}
                        load={(file, note) => void importSample(slot, file, note)}
                        toggleIsolated={() =>
                          setIsolatedRecordings((current) =>
                            current.includes(slot)
                              ? current.filter((recording) => recording !== slot)
                              : [...current, slot],
                          )
                        }
                        remove={() => removeSample(slot)}
                      />
                      {isPitched(slot) && customSample && (
                        <SettingSelect
                          label="Source note"
                          value={String(roots[slot])}
                          options={slot === "bass" ? sourceNotes.slice(0, 49) : sourceNotes}
                          description="Set the actual pitch of the file so the player can transpose it to the harmony."
                          disabled={importing}
                          onChange={(value) => {
                            const root = Number(value)
                            setRoots((previous) => ({ ...previous, [slot]: root }))
                            audio.current?.setSampleRoot(slot, root)
                          }}
                        />
                      )}
                    </div>
                  )}
                </section>
              </TabsPanel>
            </SettingsPanels>
            <TabsList data-studio="inspector-tabs" aria-label="Studio settings">
              <TabsTab value="mixer">
                <SlidersHorizontal aria-hidden="true" />
                Mixer
              </TabsTab>
              <TabsTab value="track" ref={trackTab}>
                <AudioLines aria-hidden="true" />
                Track
              </TabsTab>
              <TabsTab value="output">
                <Activity aria-hidden="true" />
                Output
              </TabsTab>
              <TabsTab value="session">
                <Settings2 aria-hidden="true" />
                Session
              </TabsTab>
              <TabsIndicator data-studio="tab-indicator" />
            </TabsList>
          </Tabs>
        </DialogContent>
      </Dialog>
    </main>
  )
}

function SettingsPanels({ children }: { children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const area = viewport.current
    if (!area) return
    let content: HTMLElement | null = null
    const resize = new ResizeObserver(measure)

    function measure() {
      if (content) area?.style.setProperty("--panel-height", `${content.offsetHeight}px`)
    }

    function observePanel() {
      const next = area?.querySelector<HTMLElement>(
        '[data-studio="tab-panel"][data-selected] > section',
      )
      if (next === content) return
      resize.disconnect()
      content = next ?? null
      if (!content) return
      resize.observe(content)
      measure()
    }

    const changes = new MutationObserver(observePanel)
    changes.observe(area, { childList: true, subtree: true, attributeFilter: ["data-selected"] })
    observePanel()
    return () => {
      changes.disconnect()
      resize.disconnect()
    }
  }, [])

  return (
    <div ref={viewport} data-studio="settings-panels">
      {children}
    </div>
  )
}

function MixControl({
  control,
  mix,
  onChange,
}: {
  control: Control
  mix: Mix
  onChange: (control: Control, value: number) => void
}) {
  const { label, description, min = 0, max = 100, unit = "%" } = controlConfig(control)
  const value = mix[control]
  const descriptionId = useId()
  return (
    <div>
      <div data-studio="control-label">
        <span>{label}</span>
        <output data-mono="">
          {value}
          {unit}
        </output>
      </div>
      <Slider
        aria-label={label}
        aria-describedby={description ? descriptionId : undefined}
        value={value}
        min={min}
        max={max}
        onValueChange={(next) => {
          if (typeof next === "number") onChange(control, next)
        }}
      />
      {description && (
        <p id={descriptionId} className="text-xs text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  )
}
