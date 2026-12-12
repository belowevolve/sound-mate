import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { ChevronDown, Shuffle } from "lucide-react"
import { Button } from "@/shared/ui/button"
import { Checkbox } from "@/shared/ui/checkbox"
import { Input } from "@/shared/ui/input"
import { handpanHarmonies, type Control, type Mix } from "./mix"
import {
  directionOptions,
  isMeditationVariant,
  meditationVariantLabel,
  meditationVariants,
  maxSeed,
  moodOptions,
  openingOptions,
  parseSeed,
  themeOptions,
  type MeditationVariant,
  type SessionPreferences,
  type SessionStart,
} from "./session"
import { SettingSelect } from "./setting-select"

const barOptions = [0, 1, 2, 3, 4].map((bars) => ({
  value: String(bars),
  label: bars === 1 ? "1 bar" : `${bars} bars`,
}))

function labeledOptions(labels: readonly string[]) {
  return labels.map((label, index) => ({ value: String(index), label }))
}

const sectionNames = ["Opening", "Build", "Drift", "Lift", "Settle", "Afterglow"]
const ambientSections = [
  ["Arrival", "Settling", "Stillness"],
  ["Arrival", "Wind-down", "Quiet room"],
] as const

export function SessionControls({
  settings,
  update,
  active,
  section,
  busy,
  chooseMeditationVariant,
  mix,
  changeMix,
  shuffleSeed,
}: {
  settings: SessionPreferences
  update: (settings: SessionPreferences) => void
  active: SessionStart | null
  section: number
  busy: boolean
  chooseMeditationVariant: (variant: MeditationVariant) => void
  mix: Mix
  changeMix: (control: Control, value: number) => void
  shuffleSeed: () => void
}) {
  const valid = settings.seedMode === "new" || parseSeed(settings.seed) !== undefined

  return (
    <section data-studio="session" aria-label="Session configuration">
      <h2>{themeOptions[settings.theme].label} session</h2>
      {active && (
        <output className="text-xs text-muted-foreground" aria-live="polite">
          {active.theme === 0
            ? `${moodOptions[active.mood].label} · ${sectionNames[section] ?? "Opening"}`
            : `${active.theme === 1 ? meditationVariantLabel(active.meditationVariant) : themeOptions[active.theme].label} · ${ambientSections[active.theme - 1][section] ?? "Arrival"}`}
        </output>
      )}
      {settings.theme === 1 && (
        <SettingSelect
          label="Meditation soundscape"
          value={settings.meditationVariant}
          options={[...meditationVariants]}
          description="Switches the sound while the session is playing."
          disabled={busy}
          onChange={(value) => {
            if (isMeditationVariant(value)) chooseMeditationVariant(value)
          }}
        />
      )}
      {settings.theme === 1 && settings.meditationVariant === "handpan" && (
        <SettingSelect
          label="Handpan harmony"
          description="Each phrase opens in D minor. Changes take effect at the next phrase."
          value={String(mix.handpanHarmony)}
          options={handpanHarmonies}
          onChange={(value) => changeMix("handpanHarmony", Number(value))}
        />
      )}
      {settings.theme === 2 && (
        <>
          <SettingSelect
            label="Sleep melody"
            description="The first two phrases share the same notes and timing. Returning motif varies the final note later on."
            value={String(mix.sleepFixedMelody)}
            options={labeledOptions(["Returning motif", "Same three notes"])}
            onChange={(value) => changeMix("sleepFixedMelody", Number(value))}
          />
          <SettingSelect
            label="Sleep background"
            description="Evolving can crossfade recordings using the Room tone sample weights."
            value={String(mix.sleepSteadyBed)}
            options={labeledOptions(["Evolving room tones", "Hold current room tone"])}
            onChange={(value) => changeMix("sleepSteadyBed", Number(value))}
          />
        </>
      )}
      {settings.theme === 0 && (
        <>
          <SettingSelect
            label="Mood"
            value={String(settings.mood)}
            options={labeledOptions(moodOptions.map(({ label }) => label))}
            description={`${moodOptions[settings.mood].description} The mix eases in right away and the rhythm follows at the next bar.`}
            onChange={(value) => update({ ...settings, mood: Number(value) })}
          />
          <SettingSelect
            label="Piano appearances"
            value={String(settings.motifs)}
            options={labeledOptions(["Mood default", "Off", "Rare", "Occasional"])}
            description="Controls how often the motif can enter. The Keys fader controls how loud it plays."
            onChange={(value) => update({ ...settings, motifs: Number(value) })}
          />
        </>
      )}
      <Collapsible data-studio="disclosure">
        <CollapsibleTrigger>
          Advanced settings <ChevronDown aria-hidden="true" />
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <div className="mt-3 grid gap-3">
            {settings.theme === 0 && (
              <>
                <SettingSelect
                  label="Passage color"
                  description="Shapes the opening. During playback, a change eases into the current passage on the next bar."
                  value={settings.opening}
                  options={[
                    { value: "auto", label: "Choose for me" },
                    ...labeledOptions(openingOptions),
                  ]}
                  onChange={(value) =>
                    update({ ...settings, opening: value as SessionPreferences["opening"] })
                  }
                />
                <SettingSelect
                  label="Development"
                  description="Makes calmer or more energetic parts more likely as the session unfolds."
                  value={String(settings.direction)}
                  options={labeledOptions(directionOptions)}
                  onChange={(value) => update({ ...settings, direction: Number(value) })}
                />
                <div className="grid grid-cols-2 gap-3">
                  <SettingSelect
                    label="Fade on each side"
                    description="At 2 bars the change spans 4 bars, with the part boundary in the middle."
                    value={String(settings.transitionBars)}
                    options={barOptions.slice(1)}
                    onChange={(value) => update({ ...settings, transitionBars: Number(value) })}
                  />
                  <SettingSelect
                    label="Extra bars per part"
                    description="Gives every part more time before the next change."
                    value={String(settings.extraBars)}
                    options={barOptions}
                    onChange={(value) => update({ ...settings, extraBars: Number(value) })}
                  />
                </div>
                <SettingSelect
                  label="Next passage"
                  description="Steers the next transition. Drift recedes, Lift keeps the pulse, and Settle holds the middle."
                  value={String(settings.firstBranch)}
                  options={[
                    { value: "0", label: "Follow development" },
                    { value: "2", label: "Drift" },
                    { value: "3", label: "Lift" },
                    { value: "4", label: "Settle" },
                  ]}
                  onChange={(value) => update({ ...settings, firstBranch: Number(value) })}
                />
                <label className="flex items-start gap-2 text-xs">
                  <Checkbox
                    checked={settings.avoidRepeats}
                    onCheckedChange={(checked) =>
                      update({ ...settings, avoidRepeats: checked === true })
                    }
                  />
                  <span>
                    Avoid recently played parts
                    <span className="block text-muted-foreground">
                      Prefers parts outside the last two when the arrangement has a choice.
                    </span>
                  </span>
                </label>
                <SettingSelect
                  label="Piano phrasing"
                  value={settings.varyPiano ? "vary" : "first"}
                  options={[
                    { value: "vary", label: "Vary the timing and notes" },
                    { value: "first", label: "Use the same shape" },
                  ]}
                  description="Changes the shape of the motif. Gaps between appearances still vary."
                  onChange={(value) => update({ ...settings, varyPiano: value === "vary" })}
                />
              </>
            )}
            <SettingSelect
              label="Seed"
              description="A seed guides future musical choices. Editing it leaves the current audio playing."
              value={settings.seedMode}
              options={[
                { value: "new", label: "Random on first play" },
                { value: "fixed", label: "Use a fixed seed" },
              ]}
              onChange={(value) =>
                update(
                  value === "fixed"
                    ? {
                        ...settings,
                        seedMode: "fixed",
                        seed: String(active?.seed ?? settings.seed),
                      }
                    : { ...settings, seedMode: "new" },
                )
              }
            />
            {settings.seedMode === "fixed" && (
              <label className="grid gap-1 text-xs">
                Seed number
                <Input
                  type="number"
                  min={1}
                  max={maxSeed}
                  step={1}
                  value={settings.seed}
                  aria-invalid={!valid}
                  onChange={(event) => update({ ...settings, seed: event.currentTarget.value })}
                />
                {!valid && (
                  <span className="text-destructive">
                    Enter a whole number from 1 to {maxSeed}.
                  </span>
                )}
              </label>
            )}
            {active && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">Active seed {active.seed}</span>
                <Button size="xs" variant="ghost" onClick={shuffleSeed}>
                  <Shuffle aria-hidden="true" />
                  Shuffle seed
                </Button>
              </div>
            )}
          </div>
        </CollapsiblePanel>
      </Collapsible>
    </section>
  )
}
