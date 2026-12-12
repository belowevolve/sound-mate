import "@/app.css"
import titleFontUrl from "@/shared/assets/fonts/instrument-serif-latin.woff2?url"
import montserratLatinUrl from "@/shared/assets/fonts/montserrat-latin-wght-normal.woff2?url"
import { HeadContent, Scripts, createRootRoute } from "@tanstack/react-router"
import type { ReactNode } from "react"

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#090a0e" },
      {
        name: "description",
        content:
          "Generative soundscapes for focus, relaxation and sleep. Blend live instruments, nature recordings and gentle surf.",
      },
      { title: "After Hours — Focus, Meditation & Sleep" },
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
