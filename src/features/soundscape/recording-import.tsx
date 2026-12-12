import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { useId } from "react"
import { ChevronDown } from "lucide-react"
import { Button } from "@/shared/ui/button"
import { Input } from "@/shared/ui/input"
import { sampleLimits, type SampleSlot } from "./protocol"

type Example = { file: string; note?: number }

const examples: Partial<Record<SampleSlot, Example>> = {
  kick: { file: "Damped kick.wav" },
  bass: { file: "Double bass E2.wav", note: 40 },
  keys: { file: "Upright A4.wav", note: 69 },
  sleepPiano: { file: "Upright A4.wav", note: 69 },
  texture: { file: "Forest rain.wav" },
}

const instructions: Record<SampleSlot, string> = {
  kick: "Choose a single kick hit. The player places it on the written beats.",
  snare: "Choose a single snare hit with its attack near the start of the file.",
  hats: "Choose one short closed hi-hat hit.",
  bass: "Choose one held bass note. Set Source note to the pitch you recorded.",
  keys: "Choose one piano or other pitched note. Set Source note to the pitch you recorded.",
  texture: "Choose a continuous sound such as light rain. The player loops it with an overlap.",
  meditationAir: "Choose a recording of steady wind or air that can loop smoothly.",
  handpan: "Choose one pitched handpan strike. Set Source note so it can play the written notes.",
  sleepRoom: "Choose a steady room tone or quiet background with no strong hits.",
  sleepPiano: "Choose one held piano note. Set Source note so it can play the written phrase.",
  bowls: "Choose one gentle bowl or chime strike with its full decay.",
  forestAmbience: "Choose a continuous forest recording with soft edges so it can loop.",
  forestBirds: "Choose a short, isolated call with a natural decay.",
}

export function RecordingImport({
  slot,
  loaded,
  isolated,
  busy,
  load,
  toggleIsolated,
  remove,
}: {
  slot: SampleSlot
  loaded: boolean
  isolated: boolean
  busy: boolean
  load: (file: File | (() => Promise<File>), note?: number) => void
  toggleIsolated: () => void
  remove: () => void
}) {
  const inputId = useId()
  const guideId = useId()
  const example = examples[slot]
  const exampleUrl =
    example && `${import.meta.env.BASE_URL}audio-examples/${encodeURIComponent(example.file)}`

  return (
    <div data-studio="import">
      <label htmlFor={inputId} className="text-xs font-medium">
        {busy ? "Importing…" : loaded ? "Replace your recording" : "Import your recording"}
      </label>
      <Input
        id={inputId}
        aria-describedby={guideId}
        type="file"
        data-studio="file-input"
        accept="audio/*,.wav,.mp3,.ogg,.flac,.aif,.aiff"
        disabled={busy}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          // Clearing the picker lets the same file be selected again.
          event.currentTarget.value = ""
          if (file) load(file)
        }}
      />
      <p className="text-xs text-muted-foreground" id={guideId}>
        {instructions[slot]} Files stay in this tab. The player uses the first {sampleLimits[slot]}{" "}
        s.
      </p>
      <Collapsible data-studio="disclosure">
        <CollapsibleTrigger>
          How to use a recording <ChevronDown aria-hidden="true" />
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-muted-foreground">
            <li>Import a file{example ? " or load the example below" : ""}.</li>
            <li>Press the play icon next to its name in Sample mix to hear it by itself.</li>
            <li>
              Set its weight to control how often it plays, or choose Use only this file.
              {["kick", "snare", "hats", "bass"].includes(slot) &&
                " For drums or bass, try Flow or Groove in Lo-fi."}
            </li>
          </ol>
          {example && exampleUrl && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={busy}
                onClick={() =>
                  load(async () => {
                    const response = await fetch(exampleUrl)
                    if (!response.ok) throw new Error("Could not load the example recording.")
                    return new File([await response.blob()], example.file, { type: "audio/wav" })
                  }, example.note)
                }
              >
                {loaded ? "Replace with example" : "Load example"}
              </Button>
              <a
                className="text-muted-foreground underline underline-offset-2"
                href={exampleUrl}
                download
              >
                Download {example.file}
              </a>
            </div>
          )}
        </CollapsiblePanel>
      </Collapsible>
      {loaded && (
        <div className="flex flex-wrap gap-1">
          <Button size="xs" variant="outline" disabled={busy} onClick={toggleIsolated}>
            {isolated ? "Restore saved weights" : "Use only this file"}
          </Button>
          <Button size="xs" variant="ghost" disabled={busy} onClick={remove}>
            Remove recording
          </Button>
        </div>
      )}
    </div>
  )
}
