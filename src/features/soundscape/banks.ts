import BankWorker from "./bank-worker?worker"
import type { BankSlot, BankTake } from "./protocol"
import type { SceneId } from "./session"

export const banks: Partial<Record<SceneId, BankSlot>> = {
  1: "meditationAir",
  2: "sleepRoom",
  3: "forestAmbience",
  4: "handpan",
}

// Each job owns its downloads. Terminating it cancels fetch and conversion together.
export async function fetchBank(slot: BankSlot, signal: AbortSignal) {
  signal.throwIfAborted()
  const worker = new BankWorker()
  let abort: (() => void) | undefined
  try {
    return await new Promise<BankTake[]>((resolve, reject) => {
      abort = () => reject(signal.reason)
      const fail = () => reject(new Error("Could not load the recordings. Try again."))
      signal.addEventListener("abort", abort)
      worker.onerror = fail
      worker.onmessage = ({ data }: MessageEvent<BankTake[] | null>) =>
        data ? resolve(data) : fail()
      worker.postMessage(slot)
    })
  } finally {
    worker.terminate()
    if (abort) signal.removeEventListener("abort", abort)
  }
}
