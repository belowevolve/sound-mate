import { useEffect, useRef, useState, type ChangeEvent } from "react"
import { Pause, Play } from "lucide-react"
import { ModeToggle } from "./mode-toggle"
import { Button } from "@/shared/ui/button"
import { Input } from "@/shared/ui/input"
import { Slider } from "@/shared/ui/slider"
import { SoundscapeAudio } from "./audio"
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
import type { Sample, SampleSlot } from "./protocol"
import { Signal, type LayerMeters } from "./signal"

const tracks: Record<Layer, { label: string; source: string; controls: readonly Control[] }> = {
  kick: { label: "Kick", source: "Soft synthesized kick", controls: [] },
  snare: { label: "Snare", source: "Two recorded acoustic snare hits", controls: ["snareTone"] },
  hats: { label: "Hats", source: "Two recorded acoustic hats", controls: ["air", "hatDecay"] },
  bass: {
    label: "Bass",
    source: "Recorded pizzicato double bass",
    controls: ["bassTone", "bassSustain"],
  },
  pad: { label: "Pad", source: "Overlapping chord voices", controls: ["brightness", "drift"] },
  keys: { label: "Keys", source: "Recorded upright piano", controls: ["space"] },
  texture: { label: "Texture", source: "Field recording of light rain", controls: [] },
}

const noteNames = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"]
const sourceNotes = Array.from({ length: 49 }, (_, index) => {
  const midi = 24 + index
  return { midi, label: noteNames[midi % 12] + (Math.floor(midi / 12) - 1) }
})

function isSampleSlot(layer: Layer): layer is SampleSlot {
  return layer === "hats" || layer === "bass" || layer === "texture" || layer === "snare"
}

// Apply mute and solo to playback without changing the saved faders.
function playbackMix(mix: Mix, muted: readonly Layer[], solo: Layer | null): Mix {
  const result = { ...mix }
  for (const layer of layerKeys) {
    if (muted.includes(layer) || (solo && solo !== layer)) result[layer] = 0
  }
  return result
}

export function SoundscapePlayer() {
  // Keep the audio session alive between React renders.
  const audio = useRef<SoundscapeAudio | null>(null)
  const meters = useRef<LayerMeters>({})
  const [mix, setMix] = useState(readMix)
  const [transport, setTransport] = useState<"ready" | "loading" | "playing">("ready")
  const [selected, setSelected] = useState<Layer>("bass")
  const [muted, setMuted] = useState<Layer[]>([])
  const [solo, setSolo] = useState<Layer | null>(null)
  const [imports, setImports] = useState<Partial<Record<SampleSlot, Sample>>>({})
  const [bassRoot, setBassRoot] = useState(40)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState("")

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

  function change(key: Control, value: number) {
    setMix((current) => ({ ...current, [key]: value }))
  }

  function reportError(message: string) {
    audio.current?.dispose()
    audio.current = null
    setTransport("ready")
    setError(message)
  }

  // Reuse the transport and restore imports if the previous session failed.
  function getSession() {
    if (audio.current) return audio.current
    const session = new SoundscapeAudio(playbackMix(mix, muted, solo), 84291, reportError)
    session.setBassRoot(bassRoot)
    for (const slot of ["hats", "bass", "texture", "snare"] as const) {
      const sample = imports[slot]
      if (sample) session.setSample(slot, sample)
    }
    audio.current = session
    return session
  }

  async function togglePlayback() {
    if (transport === "playing") {
      audio.current?.pause()
      setTransport("ready")
      return
    }

    setTransport("loading")
    setError("")
    let session = audio.current
    try {
      session = getSession()
      await session.play()
      // A late start must not update a session that was already disposed.
      if (audio.current === session) setTransport("playing")
    } catch (reason) {
      if (audio.current === session) {
        reportError(reason instanceof Error ? reason.message : "Could not start the audio.")
      }
    }
  }

  async function importSample(slot: SampleSlot, event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    // Clearing the picker lets the same file be selected again.
    event.currentTarget.value = ""
    if (!file) return

    setImporting(true)
    setError("")
    try {
      const session = getSession()
      const sample = await session.decodeSample(slot, file)
      if (audio.current === session) {
        session.setSample(slot, sample)
        setImports((previous) => ({ ...previous, [slot]: sample }))
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open this audio file.")
    } finally {
      setImporting(false)
    }
  }

  function restoreSample(slot: SampleSlot) {
    audio.current?.restoreSample(slot)
    setImports((previous) => ({ ...previous, [slot]: undefined }))
    if (slot === "bass") setBassRoot(40)
  }

  const track = tracks[selected]
  const customSample = isSampleSlot(selected) ? imports[selected] : undefined

  return (
    <main className="mx-auto grid min-h-svh max-w-5xl content-start gap-5 px-4 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b pb-5">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">After Hours</h1>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground tabular-nums">{mix.tempo} BPM</span>
          <ModeToggle />
          <Button disabled={transport === "loading"} onClick={togglePlayback}>
            {transport === "playing" ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            {transport === "playing" ? "Pause" : transport === "loading" ? "Loading" : "Play"}
          </Button>
        </div>
      </header>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Signal audio={audio} meters={meters} />

      <div className="grid items-start gap-5 md:grid-cols-[1.4fr_1fr]">
        <section
          className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5"
          aria-labelledby="tracks-heading"
        >
          <h2 id="tracks-heading" className="text-sm font-semibold">
            Tracks
          </h2>
          <div className="divide-y">
            {layerKeys.map((layer) => {
              const { label } = tracks[layer]
              const isMuted = muted.includes(layer)
              return (
                <div
                  key={layer}
                  className="grid grid-cols-[7rem_minmax(0,1fr)_auto] items-center gap-2 py-2 sm:gap-3"
                >
                  <Button
                    variant={selected === layer ? "secondary" : "ghost"}
                    className="justify-start"
                    size="sm"
                    aria-pressed={selected === layer}
                    onClick={() => setSelected(layer)}
                  >
                    {label}
                  </Button>
                  <div className="min-w-0">
                    <Slider
                      aria-label={`${label} level`}
                      value={mix[layer]}
                      onValueChange={(value) => {
                        if (typeof value === "number") change(layer, value)
                      }}
                    />
                    <meter
                      data-slot="soundscape-meter"
                      className="w-full"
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
                  <div className="flex items-center gap-1">
                    <Button
                      size="icon-xs"
                      variant={isMuted ? "secondary" : "ghost"}
                      aria-label={`Mute ${label}`}
                      aria-pressed={isMuted}
                      title={`Mute ${label}`}
                      onClick={() =>
                        setMuted((active) =>
                          isMuted ? active.filter((key) => key !== layer) : [...active, layer],
                        )
                      }
                    >
                      M
                    </Button>
                    <Button
                      size="icon-xs"
                      variant={solo === layer ? "default" : "ghost"}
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

        <div className="grid gap-5">
          <section
            className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5"
            aria-label={`${track.label} settings`}
          >
            <div className="grid gap-1">
              <h2 className="text-sm font-semibold">{track.label}</h2>
              <p className="text-xs break-all text-muted-foreground">
                {customSample?.name ?? track.source}
              </p>
            </div>

            {track.controls.map((control) => (
              <MixControl key={control} control={control} mix={mix} onChange={change} />
            ))}

            {isSampleSlot(selected) && (
              <div className="grid gap-2 border-t pt-3">
                <label htmlFor="source-file" className="text-xs font-medium">
                  Replace recording for this session
                </label>
                <Input
                  id="source-file"
                  type="file"
                  accept="audio/*,.wav,.mp3,.ogg,.flac,.aif,.aiff"
                  disabled={importing}
                  onChange={(event) => void importSample(selected, event)}
                />
                {customSample && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={importing}
                    onClick={() => restoreSample(selected)}
                  >
                    Restore recording
                  </Button>
                )}
                {selected === "bass" && customSample && (
                  <label className="grid gap-2 text-xs">
                    Source note
                    <select
                      className="w-full rounded-lg border bg-background p-2 text-sm"
                      value={bassRoot}
                      onChange={(event) => {
                        const root = Number(event.currentTarget.value)
                        setBassRoot(root)
                        audio.current?.setBassRoot(root)
                      }}
                    >
                      {sourceNotes.map(({ midi, label }) => (
                        <option key={midi} value={midi}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
          </section>

          <section
            className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5"
            aria-labelledby="scene-heading"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="scene-heading" className="text-sm font-semibold">
                Scene
              </h2>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  setMix(defaultMix)
                  setMuted([])
                  setSolo(null)
                }}
              >
                Reset mix
              </Button>
            </div>
            <MixControl control="volume" mix={mix} onChange={change} />
            <MixControl control="tempo" mix={mix} onChange={change} />
            <MixControl control="movement" mix={mix} onChange={change} />
          </section>
        </div>
      </div>
    </main>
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
  const { label, min = 0, max = 100, unit = "%" } = controlConfig(control)
  const value = mix[control]
  return (
    <div>
      <div className="flex justify-between gap-3 text-xs">
        <span>{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {value}
          {unit}
        </span>
      </div>
      <Slider
        aria-label={label}
        value={value}
        min={min}
        max={max}
        onValueChange={(next) => {
          if (typeof next === "number") onChange(control, next)
        }}
      />
    </div>
  )
}
