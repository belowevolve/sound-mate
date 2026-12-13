import { expect, test } from "bun:test"
import { controls, layerKeys } from "../src/features/soundscape/mix"
import { shapes } from "../src/features/soundscape/mode-icon"
import {
  defaultSession,
  meditationVariants,
  sceneFor,
  scenes,
  themeOptions,
} from "../src/features/soundscape/session"
import { tracks } from "../src/features/soundscape/tracks"

test("each mode reuses every dot and has a distinct silhouette", () => {
  const icons = themeOptions.map(({ icon }) => shapes[icon])
  expect(new Set(icons.map((points) => JSON.stringify(points))).size).toBe(icons.length)
  for (const points of icons) {
    expect(points.length).toBe(icons[0].length)
    expect(new Set(points.map(([x, y]) => [x, y].join())).size).toBe(points.length)
    for (const [x, y, radius = 1.14] of points) {
      expect(Math.min(x, y, 32 - x, 32 - y)).toBeGreaterThanOrEqual(radius)
    }
  }
})

test("all scenes list usable tracks and cover the audio engine's channels", () => {
  const listed = new Set<string>()
  for (const { layers } of Object.values(scenes)) {
    expect(new Set(layers).size).toBe(layers.length)
    for (const layer of layers) {
      listed.add(layer)
      expect(controls[layer].label).toBeTruthy()
      expect(tracks[layer].icon).toBeFunction()
      for (const control of tracks[layer].controls) expect(controls[control]).toBeDefined()
    }
  }
  expect(listed).toEqual(new Set(layerKeys))
})

test("meditation opens on handpan and each choice has its own mixer", () => {
  expect(defaultSession.meditationVariant).toBe("handpan")
  const variants = meditationVariants.map(({ value }) => sceneFor(1, value))
  expect(new Set(variants).size).toBe(variants.length)
  for (const scene of variants) expect(scenes[scene].theme).toBe(1)
})
