import { useSheetDismiss } from "./use-sheet-dismiss"
import { useEffect, useEffectEvent, useState, type ReactNode, type RefObject } from "react"
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  LoaderCircle,
  Maximize,
  Minimize,
  Pause,
  Play,
  Shuffle,
  X,
} from "lucide-react"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog"
import { StageArt } from "./stage-art"
import type { SoundscapeAudio } from "./audio"
import { sceneFor, type MeditationVariant, type ThemeId, type SceneId } from "./session"

export type Transport = "ready" | "loading" | "playing"

const modes = ["Focus", "Meditation", "Sleep"] as const
const scenes = [
  { id: 0, theme: 0, variant: null, art: "golden", title: "Golden Hour" },
  { id: 1, theme: 1, variant: "bowls", art: "tide", title: "Singing Bowls" },
  { id: 3, theme: 1, variant: "forest", art: "rain", title: "Quiet Forest" },
  { id: 4, theme: 1, variant: "handpan", art: "dune", title: "Handpan" },
  { id: 2, theme: 2, variant: null, art: "night", title: "Nightfall" },
] as const

function Timer({ seconds, setTimer }: { seconds: number; setTimer: (seconds: number) => void }) {
  const [open, setOpen] = useState(false)
  const dismiss = useSheetDismiss(() => setOpen(false))
  const time = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
  function choose(minutes: number) {
    setTimer(minutes * 60)
    setOpen(false)
  }
  return (
    <Dialog presentation="auto" open={open} onOpenChange={setOpen} closeOnOutsidePress>
      <DialogTrigger data-stage="timer" aria-label="Session timer" title="Session timer">
        <Clock3 aria-hidden="true" />
        {seconds > 0 && <span>{time}</span>}
      </DialogTrigger>
      <DialogContent {...dismiss} data-studio="drawer" data-stage="times" initialFocus="content">
        <header data-studio="drawer-header">
          <DialogTitle>Session timer</DialogTitle>
          <DialogClose aria-label="Close timer">
            <X aria-hidden="true" />
          </DialogClose>
        </header>
        <p>Audio fades out over the last 20 seconds.</p>
        <div>
          {[15, 25, 30, 45, 60, 90].map((minutes) => (
            <button key={minutes} onClick={() => choose(minutes)}>
              {minutes} min
            </button>
          ))}
        </div>
        {seconds > 0 && <button onClick={() => choose(0)}>Cancel timer</button>}
      </DialogContent>
    </Dialog>
  )
}

export function Soundstage({
  scene,
  pendingScene,
  meditationVariant,
  transport,
  hasSession,
  audio,
  volume,
  seconds,
  setTimer,
  soundSettings,
  togglePlayback,
  regenerateVariation,
  chooseScene,
}: {
  scene: ThemeId
  pendingScene: SceneId | null
  meditationVariant: MeditationVariant
  transport: Transport
  hasSession: boolean
  audio: RefObject<SoundscapeAudio | null>
  volume: number
  seconds: number
  setTimer: (seconds: number) => void
  soundSettings: ReactNode
  togglePlayback: () => void
  regenerateVariation: () => void
  chooseScene: (scene: ThemeId, variant?: MeditationVariant) => void
}) {
  const [immersive, setImmersive] = useState(false)
  const [variation, setVariation] = useState(false)
  const selected = pendingScene ?? sceneFor(scene, meditationVariant)
  const index = scenes.findIndex((item) => item.id === selected)
  const current = scenes[index]
  const playing = transport === "playing"
  const loading = transport === "loading"
  const title = playing ? "Pause" : loading ? "Cancel loading" : hasSession ? "Resume" : "Play"
  const Icon = playing ? Pause : loading ? LoaderCircle : Play
  const ViewIcon = immersive ? Minimize : Maximize
  const viewLabel = immersive ? "Show controls" : "Hide controls"
  useEffect(() => {
    if (!variation) return
    const id = window.setTimeout(() => setVariation(false), 2000)
    return () => window.clearTimeout(id)
  }, [variation])
  const handlePlayback = useEffectEvent(togglePlayback)
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") setImmersive(false)
      if (
        event.code === "Space" &&
        event.target === document.body &&
        !event.repeat &&
        !loading &&
        !document.querySelector('[role="dialog"]')
      ) {
        event.preventDefault()
        handlePlayback()
      }
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [loading])
  useEffect(() => {
    if (!hasSession || !("mediaSession" in navigator)) return
    const media = navigator.mediaSession
    media.metadata = new MediaMetadata({
      title: current.title,
      artist: "After Hours",
      artwork: [{ src: "/scenes/" + current.art + ".webp", type: "image/webp" }],
    })
    return () => {
      media.metadata = null
    }
  }, [hasSession, current])

  useEffect(() => {
    if (!hasSession || !("mediaSession" in navigator)) return
    const media = navigator.mediaSession
    media.playbackState = playing ? "playing" : "paused"
    media.setActionHandler("play", () => {
      if (!playing && !loading) handlePlayback()
    })
    media.setActionHandler("pause", () => {
      if (playing) handlePlayback()
    })
    return () => {
      media.setActionHandler("play", null)
      media.setActionHandler("pause", null)
      media.playbackState = "none"
    }
  }, [hasSession, playing, loading])

  function select(i: number) {
    const target = scenes[(i + scenes.length) % scenes.length]
    chooseScene(target.theme, target.variant ?? undefined)
  }
  return (
    <section
      data-studio="stage"
      data-immersive={immersive}
      data-scene={current.theme}
      aria-label="After Hours"
    >
      <StageArt scene={current.theme} audio={audio} volume={volume} />
      <header data-stage="header">
        <div data-stage="brand">
          <img src="/favicon.svg" alt="" />
          After Hours
        </div>
        <nav aria-label="Listening mode">
          {modes.map((label, id) => (
            <button
              key={label}
              aria-pressed={current.theme === id}
              onClick={() => chooseScene(id as ThemeId)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div data-stage="tools">
          <Timer seconds={seconds} setTimer={setTimer} />
          <button
            data-stage="view"
            aria-label={viewLabel}
            title={viewLabel}
            onClick={() => setImmersive(!immersive)}
          >
            <ViewIcon aria-hidden="true" />
          </button>
        </div>
      </header>
      <div data-stage="deck">
        <div data-stage="caption" aria-live="polite">
          <button aria-label="Previous soundscape" onClick={() => select(index - 1)}>
            <ChevronLeft aria-hidden="true" />
          </button>
          <h1>{current.title}</h1>
          <button aria-label="Next soundscape" onClick={() => select(index + 1)}>
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
        <div data-stage="controls">
          <button
            aria-label="New variation"
            title="New variation"
            disabled={loading}
            onClick={() => {
              regenerateVariation()
              setVariation(true)
            }}
          >
            <Shuffle aria-hidden="true" />
          </button>
          <button
            data-studio="play"
            data-transport={transport}
            onClick={togglePlayback}
            aria-label={title}
            title={title}
          >
            <Icon aria-hidden="true" />
          </button>
          {soundSettings}
        </div>
        <div data-stage="status" role="status">
          {loading
            ? "Preparing audio · Tap to cancel"
            : pendingScene !== null
              ? "Loading soundscape…"
              : variation
                ? playing
                  ? "Variation queued"
                  : "New variation"
                : ""}
        </div>
      </div>
    </section>
  )
}
