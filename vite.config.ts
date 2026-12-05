import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    tailwindcss(),
    tanstackStart({
      router: {
        enableRouteTreeFormatting: false,
        routeTreeFileHeader: ["// @ts-nocheck"],
      },
      // Produce the initial route HTML as part of the production build.
      prerender: { enabled: true },
    }),
    react(),
  ],
})
