"use client"

import { useEffect } from "react"

export function RevealObserver() {
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll(".bower-reveal"))

    const revealAll = () => {
      elements.forEach((el) => el.classList.add("is-visible"))
    }

    if (typeof IntersectionObserver === "undefined") {
      revealAll()
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible")
            observer.unobserve(entry.target)
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    )
    elements.forEach((el) => observer.observe(el))

    // Fallback: ensure nothing stays hidden if the observer never fires.
    const fallback = window.setTimeout(revealAll, 1500)

    return () => {
      observer.disconnect()
      window.clearTimeout(fallback)
    }
  }, [])

  return null
}
