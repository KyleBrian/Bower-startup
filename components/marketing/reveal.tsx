"use client"

import { motion, useReducedMotion } from "motion/react"

/**
 * A list that lifts into place.
 *
 * The one motion primitive taken from the Animata kit: a short upward
 * travel on mount, using the same easing as the rest of the site.
 *
 * Opacity is deliberately left at 1. An entrance that starts transparent
 * turns a failed script or a stalled animation into invisible content.
 * A 12px lift can fail without costing the reader anything.
 * `useReducedMotion` removes the lift for anyone who asked for less motion.
 */
export function Reveal({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  const reduced = useReducedMotion()

  if (reduced) return <div className={className}>{children}</div>

  return (
    <motion.div
      className={className}
      initial={{ y: 12 }}
      whileInView={{ y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  )
}
