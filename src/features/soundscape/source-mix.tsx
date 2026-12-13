import { Play, Stop } from "@/shared/ui/dot-icons"
import { Button } from "@/shared/ui/button"
import { Slider } from "@/shared/ui/slider"
import { eligibleWeights, pairedTakes, recordingNames } from "./library"
import type { PreviewSelection, SampleSlot, SourceWeights } from "./protocol"

const timingBySlot: Partial<Record<SampleSlot, string>> = {
  sleepPiano: "Each three-note phrase chooses one touch. At 0% a touch stays out.",
  handpan: "Each handpan figure chooses one touch. At 0% a touch stays out.",
  bowls: "Weights choose which recorded strike can play.",
  forestAmbience: "Weights guide slow fades between the forest textures.",
  forestBirds: "Weights choose a short recording each time a distant call enters.",
  sleepRoom: "Weights pick the room tone. Evolving room tones can change it over time.",
  meditationAir: "Weights guide slow fades between breeze and soft air.",
}

export function SamplePreviewButton({
  name,
  selection,
  preview,
  togglePreview,
}: {
  name: string
  selection: PreviewSelection
  preview: PreviewSelection | null
  togglePreview: (selection: PreviewSelection) => void
}) {
  const playing =
    preview?.slot === selection.slot &&
    preview.source === selection.source &&
    preview.take === selection.take
  const action = `${playing ? "Stop preview" : "Preview"} ${name}`
  return (
    <Button
      type="button"
      data-studio="sample-preview"
      data-playing={playing}
      size="icon"
      variant={playing ? "secondary" : "ghost"}
      aria-label={action}
      title={action}
      onClick={() => togglePreview(selection)}
    >
      {playing ? <Stop aria-hidden="true" /> : <Play aria-hidden="true" />}
    </Button>
  )
}

export function SourceMix({
  slot,
  fileName,
  weights,
  isolated,
  change,
  preview,
  togglePreview,
}: {
  slot: SampleSlot
  fileName?: string
  weights: SourceWeights
  isolated: boolean
  change: (weights: SourceWeights) => void
  preview: PreviewSelection | null
  togglePreview: (selection: PreviewSelection) => void
}) {
  const active = eligibleWeights(weights, fileName !== undefined)
  const total = active[0] + active[1] + active[2]
  const names = recordingNames(slot)
  const labels = fileName === undefined ? names : [...names, fileName]
  const timing =
    timingBySlot[slot] ??
    "Weights choose which recording plays across parts. At 0% a recording stays out."
  return (
    <fieldset className="grid gap-3">
      <legend className="text-xs font-medium">Sample mix</legend>
      <p className="text-xs text-muted-foreground">
        {isolated
          ? "Using only your file. Restore saved weights to blend it with the built-in ones."
          : total === 0
            ? "No samples enabled"
            : timing}
      </p>
      {labels.map((label, index) => {
        const share = total === 0 ? 0 : (100 * active[index]) / total
        const takes = index < 2 ? pairedTakes[slot] : undefined
        const audition = (take: number, name: string) => (
          <SamplePreviewButton
            name={name}
            selection={{ slot, source: index, take }}
            preview={preview}
            togglePreview={togglePreview}
          />
        )
        return (
          <div key={index} data-studio="sample-row">
            <div className="flex min-h-8 items-center gap-2 text-xs">
              {!takes && audition(0, label)}
              <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
              <output className="shrink-0 text-muted-foreground" data-mono="">
                {share.toLocaleString("en", { maximumFractionDigits: 1 })}%
              </output>
            </div>
            {takes && (
              <div className="flex flex-wrap gap-x-3">
                {takes.map((take, number) => (
                  <div key={take} className="flex items-center gap-1 text-xs text-muted-foreground">
                    {audition(number, `${label} · ${take}`)}
                    {take}
                  </div>
                ))}
              </div>
            )}
            <Slider
              aria-label={`${label} weight`}
              value={weights[index]}
              disabled={isolated}
              onValueChange={(value) => {
                if (typeof value !== "number") return
                const next: SourceWeights = [...weights]
                next[index] = value
                change(next)
              }}
            />
          </div>
        )
      })}
    </fieldset>
  )
}
