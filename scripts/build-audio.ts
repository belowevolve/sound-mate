import { copyFile } from "node:fs/promises"
import { homedir } from "node:os"
import { join } from "node:path"

// Prefer rustup because its Cargo can find the installed WASM target.
const rustupCargo = join(homedir(), ".cargo", "bin", "cargo")
const cargo = process.env.AUDIO_CARGO ?? (Bun.which(rustupCargo) ? rustupCargo : "cargo")
const build = Bun.spawn(
  [
    cargo,
    "build",
    "--locked",
    "--release",
    "--features",
    "external-banks",
    "--target",
    "wasm32-unknown-unknown",
    "--target-dir",
    "target",
  ],
  { cwd: "engine", stdout: "inherit", stderr: "inherit" },
)

if ((await build.exited) !== 0) {
  console.error(
    "For a rustup toolchain, install the target with: rustup target add wasm32-unknown-unknown",
  )
  process.exit(build.exitCode ?? 1)
}

// Vite imports the finished binary as a hashed asset.
await copyFile(
  "engine/target/wasm32-unknown-unknown/release/belowevolve_audio.wasm",
  "src/features/soundscape/engine.wasm",
)
