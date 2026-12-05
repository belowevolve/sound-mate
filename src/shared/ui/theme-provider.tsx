import { ScriptOnce } from "@tanstack/react-router"
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react"

type Theme = "light" | "dark" | "system"

const storageKey = "theme"
const colorQuery = "(prefers-color-scheme: dark)"
const ThemeContext = createContext<((theme: Theme) => void) | null>(null)

// ScriptOnce applies the saved or system theme before hydration.
const initializeTheme = `
(() => {
  let preference;
  try { preference = localStorage.getItem(${JSON.stringify(storageKey)}); } catch {}
  const dark = preference === "dark" || (preference !== "light" && matchMedia(${JSON.stringify(colorQuery)}).matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
})();
`

function storedTheme(): Theme {
  try {
    const value = localStorage.getItem(storageKey)
    if (value === "light" || value === "dark") return value
  } catch {
    // The theme can still follow the OS when storage is disabled.
  }
  return "system"
}

function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia(colorQuery).matches)
  document.documentElement.classList.toggle("dark", dark)
  document.documentElement.style.colorScheme = dark ? "dark" : "light"
}

function ThemeProvider({ children }: { children: ReactNode }) {
  const preference = useRef<Theme>("system")

  useEffect(() => {
    const media = window.matchMedia(colorQuery)

    function syncStoredTheme() {
      preference.current = storedTheme()
      applyTheme(preference.current)
    }

    // OS changes only apply while System is selected.
    function systemChanged() {
      if (preference.current === "system") applyTheme("system")
    }

    function storageChanged(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) syncStoredTheme()
    }

    syncStoredTheme()
    media.addEventListener("change", systemChanged)
    window.addEventListener("storage", storageChanged)
    return () => {
      media.removeEventListener("change", systemChanged)
      window.removeEventListener("storage", storageChanged)
    }
  }, [])

  function setTheme(theme: Theme) {
    preference.current = theme
    try {
      localStorage.setItem(storageKey, theme)
    } catch {
      // Apply a session preference even if it cannot be saved.
    }
    applyTheme(theme)
  }

  return (
    <ThemeContext.Provider value={setTheme}>
      <ScriptOnce>{initializeTheme}</ScriptOnce>
      {children}
    </ThemeContext.Provider>
  )
}

function useSetTheme() {
  const setTheme = useContext(ThemeContext)
  if (!setTheme) throw new Error("ThemeProvider is required.")
  return setTheme
}

export { ThemeProvider, useSetTheme }
