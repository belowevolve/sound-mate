import { createFileRoute } from "@tanstack/react-router"
import { SoundscapePlayer } from "@/features/soundscape/player"

// The route mounts the player; playback starts only after a user gesture.
export const Route = createFileRoute("/")({ ssr: false, component: SoundscapePlayer })
