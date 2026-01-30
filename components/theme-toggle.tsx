"use client"

import { useEffect } from "react"
import { useTheme } from "next-themes"
import { Moon, Sun } from "lucide-react"

function setFaviconForTheme(theme: "light" | "dark") {
  const href = theme === "dark" ? "/icon-dark-32x32-1.png" : "/icon-light-32x32.png"

  const upsertLink = (rel: string) => {
    let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
    if (!link) {
      link = document.createElement("link")
      link.rel = rel
      document.head.appendChild(link)
    }
    link.href = href
    link.type = "image/png"
  }

  // favicon
  upsertLink("icon")
  // 有些浏览器会用 shortcut icon
  upsertLink("shortcut icon")
}

export function ThemeToggle() {
  const { theme, setTheme, resolvedTheme } = useTheme()
  const current = (resolvedTheme || theme || "light") as "light" | "dark"

  useEffect(() => {
    if (current === "light" || current === "dark") {
      setFaviconForTheme(current)
    }
  }, [current])

  const toggle = () => {
    const next = current === "dark" ? "light" : "dark"
    setTheme(next)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card hover:bg-secondary/60 transition-colors"
      aria-label={current === "dark" ? "切换到浅色模式" : "切换到深色模式"}
      title={current === "dark" ? "切换到浅色模式" : "切换到深色模式"}
    >
      {current === "dark" ? (
        <Moon className="h-5 w-5 text-foreground" />
      ) : (
        <Sun className="h-5 w-5 text-foreground" />
      )}
    </button>
  )
}

