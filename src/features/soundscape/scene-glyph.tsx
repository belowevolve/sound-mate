import type { ThemeId } from "./session"

export function SceneGlyph({ scene }: { scene: ThemeId }) {
  return (
    <svg
      data-studio="scene-glyph"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.32"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {scene === 0 && (
        <>
          <path d="M4.6 14.3c5.8 2.2 7.7-6.1 13.2-6.1 4.1 0 5.2 5 9.6 5" />
          <path d="M4.6 19c5.8 2.2 7.7-6.1 13.2-6.1 4.1 0 5.2 5 9.6 5" />
          <path d="M4.6 23.7c5.8 2.2 7.7-6.1 13.2-6.1 4.1 0 5.2 5 9.6 5" />
        </>
      )}
      {scene === 1 && (
        <>
          <path d="M16 5.2c1.7 2.6 3.18 4.28 3.18 5.82a3.18 3.18 0 1 1-6.36 0c0-1.54 1.48-3.22 3.18-5.82Z" />
          <ellipse cx="16" cy="21.4" rx="5.1" ry="2.03" />
          <path d="M9.3 17.9c-2.67.9-4.3 2.15-4.3 3.65 0 2.62 4.92 4.75 11 4.75s11-2.13 11-4.75c0-1.5-1.63-2.75-4.3-3.65" />
        </>
      )}
      {scene === 2 && (
        <>
          <path d="M17.9 5.45a10.7 10.7 0 1 0 8.38 14.94A9.1 9.1 0 0 1 17.9 5.45Z" />
          <path d="M24.4 7.6v5.5m-2.75-2.75h5.5" />
          <circle cx="28.2" cy="15.85" r=".69" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  )
}

export function SettingsGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M3.5 8h17m-17 8h17" />
      <path data-studio="settings-fader" d="M8 5.3v5.4" />
      <path data-studio="settings-fader" d="M16 13.3v5.4" />
    </svg>
  )
}
