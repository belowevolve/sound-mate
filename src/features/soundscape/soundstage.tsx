import type { ReactNode, RefObject } from "react"
import { LoaderCircle, Pause, Play, RotateCcw } from "lucide-react"
import { Button } from "@/shared/ui/button"
import type { SoundscapeAudio } from "./audio"
import { StageArt } from "./stage-art"
import { SceneGlyph } from "./scene-glyph"
import {
  meditationVariantLabel,
  themeOptions,
  type MeditationVariant,
  type ThemeId,
} from "./session"

const sceneIds = [0, 1, 2] as const

export type Transport = "ready" | "loading" | "playing"

function PlaybackButton({
  transport,
  hasSession,
  onClick,
}: {
  transport: Transport
  hasSession: boolean
  onClick: () => void
}) {
  const playing = transport === "playing"
  const loading = transport === "loading"
  const title = playing ? "Pause" : loading ? "Starting" : hasSession ? "Resume" : "Play"
  const Icon = playing ? Pause : loading ? LoaderCircle : Play

  return (
    <Button
      data-studio="play"
      data-transport={transport}
      onClick={onClick}
      disabled={loading}
      size="icon"
      variant="ghost"
      aria-label={title}
      title={title}
    >
      <span data-studio="play-label" key={title}>
        <Icon aria-hidden="true" />
      </span>
    </Button>
  )
}

export function Soundstage({
  scene,
  meditationVariant,
  transport,
  hasSession,
  audio,
  volume,
  soundSettings,
  togglePlayback,
  regenerateVariation,
  chooseScene,
}: {
  scene: ThemeId
  meditationVariant: MeditationVariant
  transport: Transport
  hasSession: boolean
  audio: RefObject<SoundscapeAudio | null>
  volume: number
  soundSettings: ReactNode
  togglePlayback: () => void
  regenerateVariation: () => void
  chooseScene: (scene: ThemeId) => void
}) {
  return (
    <section data-studio="stage" aria-label="After Hours">
      <StageArt scene={scene} audio={audio} volume={volume} />
      <div data-studio="stage-shade" aria-hidden="true" />

      <div data-studio="stage-content">
        {themeOptions.map(({ label }, index) => (
          <div
            key={label}
            data-studio="scene-caption"
            data-active={index === scene}
            aria-hidden={index !== scene}
          >
            <h1>{label}</h1>
            {index === 1 && (
              <p data-studio="scene-variation">{meditationVariantLabel(meditationVariant)}</p>
            )}
          </div>
        ))}
      </div>

      <div data-studio="dock">
        <ScenePicker scene={scene} disabled={transport === "loading"} onChange={chooseScene} />
        <div data-studio="dock-actions">
          <Button
            data-studio="regenerate"
            variant="ghost"
            size="icon"
            aria-label="Regenerate variation"
            title="Regenerate variation"
            disabled={!hasSession || transport === "loading"}
            onClick={regenerateVariation}
          >
            <RotateCcw aria-hidden="true" />
          </Button>
          <PlaybackButton transport={transport} hasSession={hasSession} onClick={togglePlayback} />
          {soundSettings}
        </div>
      </div>
    </section>
  )
}

function ScenePicker({
  scene,
  disabled,
  onChange,
}: {
  scene: ThemeId
  disabled: boolean
  onChange: (scene: ThemeId) => void
}) {
  return (
    <fieldset data-studio="scenes">
      <legend className="sr-only">Soundscape</legend>
      <div data-studio="scene-options">
        {sceneIds.map((id) => {
          const { label } = themeOptions[id]
          return (
            <label key={id} data-studio="scene" title={label}>
              <input
                className="sr-only"
                type="radio"
                name="soundscape"
                aria-label={label}
                checked={id === scene}
                disabled={disabled}
                onChange={() => onChange(id)}
              />
              <SceneGlyph scene={id} />
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
