import { SoundPanel } from "./sound-panel"
import { Button } from "@/shared/ui/button"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { useEffect, useEffectEvent, useState, type ReactNode, type RefObject } from "react"
import { Clock3, LoaderCircle, Maximize, Minimize, Pause, Play, Shuffle } from "lucide-react"
import { StageArt } from "./stage-art"
import type { SoundscapeAudio } from "./audio"
import {
  sceneFor,
  themeOptions,
  type MeditationVariant,
  type ThemeId,
  type SceneId,
} from "./session"

export type Transport = "ready" | "loading" | "playing"

const modeIcons = [
  <g key="focus">
    <circle cx="16" cy="16" r="12" pathLength="20" />
    <circle cx="16" cy="16" r="7" pathLength="12" />
    <circle cx="16" cy="16" r="2.4" fill="currentColor" stroke="none" />
  </g>,
  <g key="meditation">
    <path d="M16 26Q5 16 16 4Q27 16 16 26Z" pathLength="14" />
    <path d="M16 26Q3 24 2.5 11L11 14M16 26Q29 24 29.5 11L21 14" pathLength="14" />
  </g>,
  <g key="sleep">
    <path d="M14 4A12 12 0 1 0 28 18A10 10 0 0 1 14 4Z" pathLength="22" />
    <path d="M23 4L27 8L23 12L19 8Z" pathLength="4" strokeWidth="1.8" />
    <circle cx="23" cy="8" r="1.5" fill="currentColor" stroke="none" />
  </g>,
]

const recordings = {
  0: { theme: 0, art: "golden" },
  1: { theme: 1, art: "tide" },
  2: { theme: 2, art: "night" },
  3: { theme: 1, art: "rain" },
  4: { theme: 1, art: "dune" },
} as const

function Timer({ seconds, setTimer }: { seconds: number; setTimer: (seconds: number) => void }) {
  const [open, setOpen] = useState(false)
  const [canCancel, setCanCancel] = useState(false)
  const time = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
  function choose(minutes: number) {
    setTimer(minutes * 60)
    setOpen(false)
  }
  return (
    <SoundPanel
      title="Session timer"
      closeLabel="Close timer"
      open={open}
      onOpenChange={(next) => {
        // Keep the panel height unchanged throughout its closing animation.
        if (next) setCanCancel(seconds > 0)
        setOpen(next)
      }}
      trigger={
        <Button
          size="icon"
          variant="ghost"
          data-stage="timer"
          aria-label="Session timer"
          title="Session timer"
        >
          <Clock3 aria-hidden="true" />
          {seconds > 0 && <span>{time}</span>}
        </Button>
      }
    >
      <p>Audio fades out over the last 20 seconds.</p>
      <div>
        {[15, 25, 30, 45, 60, 90].map((minutes) => (
          <Button variant="secondary" key={minutes} onClick={() => choose(minutes)}>
            {minutes} min
          </Button>
        ))}
      </div>
      {canCancel && (
        <Button variant="ghost" onClick={() => choose(0)}>
          Cancel timer
        </Button>
      )}
    </SoundPanel>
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
  chooseScene: (scene: ThemeId) => void
}) {
  const [immersive, setImmersive] = useState(false)
  const [variation, setVariation] = useState(false)
  const selected = pendingScene ?? sceneFor(scene, meditationVariant)
  const current = recordings[selected]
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
      title: themeOptions[current.theme].label,
      artist: "Sound Mate",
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

  return (
    <section
      data-studio="stage"
      data-immersive={immersive}
      data-scene={current.theme}
      aria-label="Sound Mate"
    >
      <StageArt scene={current.theme} audio={audio} volume={volume} />
      <header data-stage="header">
        <Timer seconds={seconds} setTimer={setTimer} />
        <Button
          variant="ghost"
          size="icon"
          data-stage="view"
          aria-label={viewLabel}
          title={viewLabel}
          onClick={() => setImmersive(!immersive)}
        >
          <ViewIcon aria-hidden="true" />
        </Button>
      </header>
      <div data-stage="deck">
        <SegmentedControl
          data-stage="modes"
          aria-label="Listening mode"
          value={String(current.theme)}
          onValueChange={(value) => {
            if (value !== null) chooseScene(Number(value) as ThemeId)
          }}
        >
          <SegmentedControlIndicator data-stage="mode-light" />
          {themeOptions.map(({ label }, index) => (
            <SegmentedControlItem
              key={label}
              value={String(index)}
              aria-label={label}
              title={label}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 32 32"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeDasharray="0.01 0.99"
              >
                {modeIcons[index]}
              </svg>
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <div data-stage="controls">
          <Button
            variant="ghost"
            size="icon"
            aria-label="New variation"
            title="New variation"
            disabled={loading}
            onClick={() => {
              regenerateVariation()
              setVariation(true)
            }}
          >
            <Shuffle aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            data-studio="play"
            data-transport={transport}
            onClick={togglePlayback}
            aria-label={title}
            title={title}
          >
            <Icon aria-hidden="true" />
          </Button>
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
