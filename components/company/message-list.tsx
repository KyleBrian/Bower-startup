"use client"

import { useLayoutEffect, useRef, useState } from "react"
import { Check, Pencil, Trash2, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { groupMessagesByDay, isMentioned } from "@/lib/company/chat"
import { relativeTime } from "@/lib/notifications"
import { avatarTint, initials } from "./tokens"
import { Button } from "@/components/ui/button"
import type { CompanyMessage } from "@/lib/company/types"

/**
 * The conversation.
 *
 * Rows, not bubbles. A message is a line of text with a name and a
 * time on it, the way a printed record reads — a wall of chat bubbles
 * turns a working conversation into a wall of decoration.
 *
 * Three things the scroll container has to get right, and all three
 * are easy to get wrong:
 *
 *   - a new message must NOT yank a reader who has scrolled up back to
 *     the bottom;
 *   - older messages, when they arrive, must not move the reader's
 *     place — the content below grows by exactly their height, so the
 *     scroll offset grows with it;
 *   - a channel that is opened starts at the present.
 */
export function MessageList({
  messages,
  viewerId,
  canDeleteAny,
  hasMore,
  onLoadOlder,
  onEdit,
  onDelete,
}: {
  messages: CompanyMessage[]
  /** The reader's member id — used to spot a mention and their own words. */
  viewerId: string
  /** Admins may remove anybody's message; everybody else only their own. */
  canDeleteAny: boolean
  /** There is more history above this page. */
  hasMore: boolean
  onLoadOlder: () => void
  onEdit: (id: string, body: string) => void
  onDelete: (id: string) => void
}) {
  const groups = groupMessagesByDay(messages)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const previousHeight = useRef(0)
  const previousCount = useRef(0)
  /** Whether the reader is close enough to the bottom to follow new messages. */
  const nearBottom = useRef(true)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState("")

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return

    const prepended = messages.length > previousCount.current && previousCount.current > 0
    if (prepended) {
      // Older messages were added ABOVE the reader, so everything below
      // grew by exactly their height. Give that back as scroll offset
      // and the reader does not notice the conversation moved.
      el.scrollTop += el.scrollHeight - previousHeight.current
    } else if (nearBottom.current) {
      el.scrollTop = el.scrollHeight
    }

    previousHeight.current = el.scrollHeight
    previousCount.current = messages.length
  }, [messages])

  function handleScroll() {
    const el = scrollRef.current
    if (!el) return

    nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80

    // The top of the conversation is where the history is.
    if (el.scrollTop < 40 && hasMore) onLoadOlder()
  }

  function startEditing(message: CompanyMessage) {
    setEditingId(message.id)
    setDraft(message.body)
  }

  function saveEdit(id: string) {
    const body = draft.trim()
    setEditingId(null)
    if (!body) return
    onEdit(id, body)
  }

  if (groups.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center px-4 py-6">
        <p className="text-[13px] text-muted-foreground">
          Nothing has been said here yet.
        </p>
      </div>
    )
  }

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
    >
      {hasMore ? (
        <div className="mb-2 flex justify-center">
          <button
            type="button"
            onClick={onLoadOlder}
            className="rounded-full border border-border/70 px-3 py-1 text-[11.5px] text-muted-foreground transition-colors duration-150 hover:bg-muted/40 hover:text-foreground"
          >
            Load earlier messages
          </button>
        </div>
      ) : null}

      {groups.map((group) => (
        // The day is a real element, not a fragment: a sticky element
        // is confined to its parent's box, and a fragment has none --
        // so the divider would float over the WHOLE conversation
        // instead of over its own day.
        <div key={group.day}>
          {/* A floating pill rather than a full-width band. A band
              looks like the conversation has been clipped; a pill
              looks like a label sitting on top of it. */}
          <div className="sticky top-0 z-10 flex justify-center py-2">
            <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {group.day}
            </span>
          </div>

          <ul className="space-y-1">
            {group.messages.map((message) => {
              const mine = message.author_member_id === viewerId
              const mayRemove = mine || canDeleteAny

              return (
                <li
                  key={message.id}
                  className={cn(
                    "group flex gap-2.5 rounded-lg px-2 py-1.5 transition-colors duration-150",
                    isMentioned(message, viewerId) && "bg-primary/[0.07]",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-7 shrink-0 place-items-center rounded-full text-[10px] font-bold",
                      avatarTint(message.author_user_id ?? message.author_name),
                    )}
                  >
                    {initials(message.author_name)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-[12.5px] font-semibold text-foreground">
                        {message.author_name}
                      </span>
                      <span className="text-[11px] tabular text-muted-foreground">
                        {relativeTime(message.created_at)}
                      </span>
                      {message.edited_at ? (
                        <span className="text-[10.5px] text-muted-foreground">edited</span>
                      ) : null}

                      {mayRemove && !message.deleted_at ? (
                        <span className="ml-auto flex items-center gap-0.5 opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover:opacity-100">
                          {mine ? (
                            <button
                              type="button"
                              onClick={() => startEditing(message)}
                              aria-label="Edit your message"
                              className="rounded-md p-1 text-muted-foreground transition-colors duration-150 hover:bg-muted/60 hover:text-foreground"
                            >
                              <Pencil className="size-3.5" strokeWidth={1.9} />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => onDelete(message.id)}
                            aria-label="Remove the message"
                            className="rounded-md p-1 text-muted-foreground transition-colors duration-150 hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" strokeWidth={1.9} />
                          </button>
                        </span>
                      ) : null}
                    </p>

                    {editingId === message.id ? (
                      <div className="mt-1.5">
                        <textarea
                          value={draft}
                          onChange={(event) => setDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" && !event.shiftKey) {
                              event.preventDefault()
                              saveEdit(message.id)
                            }
                            if (event.key === "Escape") setEditingId(null)
                          }}
                          rows={3}
                          aria-label="Edit the message"
                          className="w-full resize-y rounded-lg border border-border/80 bg-background px-2.5 py-2 text-[13px] leading-6 text-foreground outline-none focus-visible:border-primary/60"
                        />
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <Button size="sm" onClick={() => saveEdit(message.id)}>
                            <Check className="size-3.5" />
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingId(null)}
                          >
                            <X className="size-3.5" />
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : message.deleted_at ? (
                      <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                        message removed
                      </p>
                    ) : (
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-6 text-foreground">
                        {message.body}
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}
