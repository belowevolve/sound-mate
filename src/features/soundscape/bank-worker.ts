import { pairedTakes } from "./library"
import type { BankSlot, BankTake } from "./protocol"

// Keep the native engine's exact stereo PCM. Vite hashes each take independently.
const files = import.meta.glob<string>(
  "../../../engine/samples/{quiet-wind,soft-air,sleep-room,sleep-velvet,forest-leaf-rustle,forest-light-rain,handpan-*}.pcm",
  { eager: true, query: "?url&no-inline", import: "default" },
)

const names: Record<BankSlot, readonly (readonly string[])[]> = {
  meditationAir: [["quiet-wind", "soft-air"]],
  sleepRoom: [["sleep-room", "sleep-velvet"]],
  forestAmbience: [["forest-leaf-rustle", "forest-light-rain"]],
  handpan: (pairedTakes.handpan ?? []).map((note) =>
    ["soft", "open"].map((touch) => "handpan-" + note.toLowerCase() + "-" + touch),
  ),
}

async function decode(slot: BankSlot): Promise<BankTake[]> {
  return Promise.all(
    names[slot].flatMap((pair, take) =>
      pair.map(async (name, source) => {
        const url = files["../../../engine/samples/" + name + ".pcm"]
        if (!url) throw new Error("Missing recording: " + name)
        const response = await fetch(url)
        if (!response.ok) throw new Error("Could not load the recordings. Try again.")
        const pcm = new Int16Array(await response.arrayBuffer())
        const frames = pcm.length / 2
        const planes = new Float32Array(pcm.length)
        for (let i = 0; i < frames; i++) {
          const left = pcm[i * 2],
            right = pcm[i * 2 + 1]
          planes[i] = (left + right) / 65536
          planes[frames + i] = (left - right) / 65536
        }
        return { take, source, planes }
      }),
    ),
  )
}

self.onmessage = async ({ data }: MessageEvent<BankSlot>) => {
  try {
    const takes = await decode(data)
    self.postMessage(takes, { transfer: takes.map(({ planes }) => planes.buffer) })
  } catch {
    self.postMessage(null)
  }
}
