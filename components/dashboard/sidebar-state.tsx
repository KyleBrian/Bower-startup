"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react"

/**
 * Desktop sidebar state.
 *
 * The sidebar can collapse to a 72px icon rail so the workspace gets the
 * width back. The choice is remembered between visits. Both the fixed aside
 * and the content padding read the same `--bower-sidebar-w` variable so they
 * can never drift apart.
 */

const STORAGE_KEY = "bower.sidebar.collapsed"

const SIDEBAR_WIDTH = { expanded: "264px", collapsed: "72px" } as const

type SidebarState = {
  collapsed: boolean
  toggle: () => void
}

const SidebarStateContext = createContext<SidebarState | null>(null)

export function SidebarProvider({
  children,
  className,
  style,
}: {
  children: ReactNode
  className?: string
  style?: CSSProperties
}) {
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === "1") setCollapsed(true)
    } catch {
      // Storage can be blocked in private mode; the sidebar still works.
    }
  }, [])

  const toggle = useCallback(() => {
    setCollapsed((previous) => {
      const next = !previous
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0")
      } catch {
        // Ignore storage failures.
      }
      return next
    })
  }, [])

  const value = useMemo(() => ({ collapsed, toggle }), [collapsed, toggle])

  return (
    <SidebarStateContext.Provider value={value}>
      <div
        className={className}
        style={
          {
            ...style,
            "--bower-sidebar-w": collapsed ? SIDEBAR_WIDTH.collapsed : SIDEBAR_WIDTH.expanded,
          } as CSSProperties
        }
      >
        {children}
      </div>
    </SidebarStateContext.Provider>
  )
}

export function useSidebarState(): SidebarState {
  const context = useContext(SidebarStateContext)
  return context ?? { collapsed: false, toggle: () => undefined }
}
