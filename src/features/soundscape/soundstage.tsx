import { SoundPanel } from "./sound-panel"
import { Button } from "@/shared/ui/button"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { useEffect, useEffectEvent, useState, type ReactNode, type RefObject } from "react"
import { Clock, Loading, Expand, Collapse, Pause, Play, Shuffle } from "@/shared/ui/dot-icons"
import { ModeIcon } from "./mode-icon"
import { StageArt } from "./stage-art"
import type { SoundscapeAudio } from "./audio"
import {
  sceneFor,
  scenes,
  timerMinutes,
  themeOptions,
  type MeditationVariant,
  type ThemeId,
  type SceneId,
} from "./session"

export type Transport = "ready" | "loading" | "playing"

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
          <Clock aria-hidden="true" />
          {seconds > 0 && <span>{time}</span>}
        </Button>
      }
    >
      <p>Audio fades out over the last 20 seconds.</p>
      <div>
        {timerMinutes.map((minutes) => (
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
  const current = scenes[selected]
  const playing = transport === "playing"
  const loading = transport === "loading"
  const title = playing ? "Pause" : loading ? "Cancel loading" : hasSession ? "Resume" : "Play"
  const Icon = playing ? Pause : loading ? Loading : Play
  const ViewIcon = immersive ? Collapse : Expand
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
          <SegmentedControlIndicator data-stage="mode-light">
            <ModeIcon name={themeOptions[current.theme].icon} />
          </SegmentedControlIndicator>
          {themeOptions.map(({ label, icon }, index) => (
            <SegmentedControlItem
              key={label}
              value={String(index)}
              aria-label={label}
              title={label}
            >
              <ModeIcon name={icon} />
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
