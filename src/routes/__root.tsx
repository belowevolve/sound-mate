import "@/app.css"
import titleFontUrl from "@/shared/assets/fonts/instrument-serif-latin.woff2?url"
import montserratLatinUrl from "@/shared/assets/fonts/montserrat-latin-wght-normal.woff2?url"
import { HeadContent, Scripts, createRootRoute } from "@tanstack/react-router"
import type { ReactNode } from "react"

const title = "Sound Mate — Focus, Meditation & Sleep"
const description =
  "Generative soundscapes for focus, meditation and sleep. Mix live instruments, nature recordings and gentle surf in your browser."

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#090a0e" },
      { title },
      { name: "description", content: description },
      { property: "og:site_name", content: "Sound Mate" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      {
        property: "og:image",
        content: "https://raw.githubusercontent.com/belowevolve/sound-mate/main/public/cover.png",
      },
      { property: "og:image:alt", content: "Sound Mate · Golden Hour" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        href: titleFontUrl,
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        href: montserratLatinUrl,
        crossOrigin: "anonymous",
      },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootDocument,
})

// Give every route the same document, theme and hydration scripts.
function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
