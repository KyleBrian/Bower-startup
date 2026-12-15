# The design system — Bower

Every colour, surface, easing and rule the product and the public site
are built from. This is the reference: if a new surface is built, it
comes from here.

> **Revision note.** This document previously described a lime/pine "Nocturne"
> palette. That palette was reverted — see `DECISIONS.md` D31 — because a
> *light* accent cannot be an action, a link, a progress fill and a chart bar
> at the same time, and because a dashboard whose numbers were set in a
> highlighter yellow read as a template. The palette below is the one that
> shipped.

---

## The palette

```
FOREST   #17624A   the brand — actions, links, fills, charts
CLAY     #B5764A   the one warm accent
CREAM    #F7F4EC   the canvas
```

| Colour | Token | Where it lives |
|---|---|---|
| **Forest** | `--primary` | Primary actions, links, progress fills, chart bars, the active navigation rail, money-positive states. It is the workhorse. |
| **Clay** | `--clay`, `--brand-clay` | The wordmark's full stop. The warm band on the public site. A marker swipe behind one word. Never a fill on cream. |
| **Cream** | `--background` | The canvas, everywhere. |
| **Deep forest** | `--brand-ink` | The one dark surface: the team band, the footer, the sign-in panel, the invitation email header. |
| **Live green** | `--live` | Presence, "someone is here right now", healthy states. |
| **Sage** | `--secondary` | Icon tiles, selected states, quiet surfaces. |

### The one rule that keeps this palette professional

**The primary is dark, so it can be all five things at once** — an action, a
link, a progress fill, a chart bar, and a piece of type. A light accent can
only be one or two of those, and the rest of the design ends up paying for
it with workarounds.

| Forest is | Forest is not |
|---|---|
| A button background, with `--primary-foreground` on top | A large block of a light page |
| A link | A background for a light-coloured chip |
| A progress fill | A hairline rule on cream (that is `--border`) |
| A chart bar | A page background |
| Icon colour on a sage tile | |

Clay is the only warm colour in the system and it is deliberately scarce: a
full stop, a band, a marker, a highlight on a dark surface. The moment clay
becomes a button or a fill it stops being an accent.

### The second palette — the front door

The public site is not a reskin of the workspace. It is a different room of
the same building, and it has its own palette:

```
INK    #071F32   the canvas everything sits on
PANEL  #E4ECF1   the light surfaces that float on it
MINT   #34F5C5   the one action colour
```

The same rule applies: **one accent, no exceptions.** Mint is the action,
the link, the number, the progress fill and the type. There is no second
saturated colour on the public site.

| Token | Value | Use |
|---|---|---|
| `--m-ink` | `#071F32` | The canvas. The footer is the deeper `--m-ink-deep` `#051827`. |
| `--m-panel` | `#E4ECF1` | Light surfaces: the trust panel, the product windows, the cards on a light sheet. |
| `--m-panel-ink` | `#0A1C2B` | Type on a light panel. |
| `--m-accent` | `#34F5C5` | The action colour. Buttons, links, the mint eyebrow, the number in the big statement. |
| `--m-accent-ink` | `#042A21` | Type on mint. |

**How the two palettes coexist.** `@theme inline` maps Tailwind's colour
utilities straight onto the theme variables, so the public site re-points
those variables inside `.bower-marketing` and every interior page comes
with it. The product windows inside the public site carry `.bower-product`,
which re-declares the workspace palette so a screenshot of the dashboard
still looks like the dashboard.

**Satoshi** (`--font-bower-sans`, self-hosted from Fontshare) carries the
whole public site. Fraunces (`--font-bower-display`) stays in the
workspace for brand moments. The public site is a company that has been at
work for years; a single geometric sans at large sizes is what says that.

---

## Surfaces

| Surface | Class | Use |
|---|---|---|
| Deep forest anchor | `.brand-sweep` | The team band, the footer, the sign-in panel. Forest ink with a light sweep and a grain overlay so it does not read as flat vector. |
| Clay band | `.band-clay` | **One per page.** The warm surface. |
| Sage band | `.band-sage` | The cooler sibling — for a section about something arriving rather than about money. |
| Ambient field | `.field-color` | The drifting colour wash behind the hero. Slow enough to read as atmosphere. |

A page has a rhythm: cream → cream → sage → cream → clay → forest. Never
two bands touching.

---

## Type

- **Display** — Fraunces (`--font-display`). Headlines, the wordmark, the
  product's editorial moments. Lowercase for the wordmark, sentence case
  for headlines.
- **Interface** — the system sans stack. Compact, 12–14px in the product.
- **Utility** — a monospace for receipt numbers, references and amounts
  that have to be compared character by character.

The 2026 signal of a premium SaaS is a serif doing the headings in the
*product*, not only on the marketing site. Bower keeps the display face
for the marketing site and the workspace headline.

---

## Motion

Two easings and six named entrances. Nothing else.

```
ease-expo    cubic-bezier(0.16, 1, 0.3, 1)     things that arrive
ease-spring  cubic-bezier(0.34, 1.4, 0.64, 1)  things that respond
```

| Class | Use |
|---|---|
| `.anim-row-in` | A list row arriving. Staggered by 26ms per row. |
| `.anim-bloom` | A presence dot coming online. Once, then quiet. |
| `.anim-pop` | An unread badge appearing. |
| `.anim-notify-in` | A notification arriving in the sheet. |
| `.bower-fade` | A marketing page fading in on navigation. |

Four entrance classes and one page fade. The breathe, shimmer, rise and
delayed-variant rules were removed: nothing used them, and a shorter
list is easier to keep consistent.

`prefers-reduced-motion: reduce` kills every animation globally. The
hero's colour field is on a 30-second cycle — long enough that the eye
never catches it moving.

---

## Depth

Depth comes from a light source, not from a shadow.

- `.btn-sheen` — the primary action: a highlight at the top left, a
  gradient towards the base. It reads as a physical button.
- `.shadow-glow` / `.shadow-glow-strong` — colour that reads as light
  spilling from the object.
- `.brand-grain` — a 3px dot grid over the forest surfaces, at 5% opacity.
- `--shadow-card` / `--shadow-lift` — the two elevations, both with a
  forest cast.

---

## Structure

Colour is the smallest part of the system. The part a person actually
judges is **how many things are on the screen and in what order**.

### The dashboard is three surfaces, not twelve

The dashboard used to open with four stat cards, then four attention tiles,
then four portfolio tiles, then two donut charts and three more panels.
Twelve equally-weighted objects, and no answer to "what needs me today".

It is now an operating console:

1. **The pulse** — one ruled strip of six numbers, read across.
   (`components/dashboard/pulse-strip.tsx`)
2. **The queue** — the work that is waiting, one dense row each, ordered by
   what it costs to leave it. (`components/dashboard/work-queue.tsx`)
3. **The rail** — portfolio health, service priority and activity: the
   context around the work. (`components/dashboard/portfolio-rail.tsx`)

Rules that follow from that:

- **Rows, not cards.** A list row is `h-14` and the whole row is the link.
- **One number per surface, at one scale.** The headline figure is set as
  type (28–30px); everything else is 11–13px.
- **Charts belong in Reports.** The dashboard carries a six-month bar
  sparkline built from plain divs, so the page does not ship a charting
  library to draw something you read at a glance. Exploration is Reports'
  job; the dashboard is a decision surface.
- **Each panel earns its place.** If a panel does not answer a question the
  person arrived with, it does not go on the dashboard.

### The public site is a front door, not a page

The public site is the front door of the same building, and it has its own
room: a deep navy canvas, light panels floating on it, one mint accent,
and Satoshi carrying every word. The arrangement is Letter.ai's, cloned
device by device rather than borrowed as a colour scheme.

- **The navigation is a pill, not a bar.** `max-w-[1240px]`, `h-14`,
  `rounded-full`, its own hairline border, a blur behind it, and a navy
  dropdown panel with rounded corners. It floats on the canvas instead of
  being part of it.
- **The hero is centred, and the product is behind the words.** A light
  interface behind white type is unreadable, so the dashboard preview sits
  under an 82% navy scrim with a 2px blur. It reads as depth of field; the
  copy wins. The preview is cropped by the fold.
- **The trust panel is the first light surface.** A light panel floating on
  the navy, carrying the proof line and a wall of markets.
- **One enormous centred statement** with the numbers in mint inside the
  sentence, and the detail on a hairline row beneath it. Not four stat
  cards — a wall of stat cards looks like every other wall of stat cards.
- **The feature argument is an accordion of hairline rows** with a `+`
  that rotates, and the product beside it.
- **The testimonial rail runs off both edges of the screen.** The middle
  card is centred and lit, the ones either side are dimmed and cut by the
  viewport. Arrows and dots drive it. A row of three equal cards is a
  table; a row that runs off the edge says there is more than you are
  being shown.
- **The privacy section is a full-width white sheet** with a rounded top
  rising out of the navy, carrying four facts that the database actually
  enforces.
- **The FAQ is two columns** — the question on the left, the answers as
  hairline rows on the right.
- **The closing band is white**, with the product and the last argument
  side by side.

**The rule underneath all of it:** one accent, no exceptions. Mint is the
action, the link, the number, the progress fill and the type. The moment
a second saturated colour is added, the page starts generating exceptions.

The older devices from the previous pass — the ledger hero, the day-in-the-
life spine, the ruled index, the `LedgerTicker`, the `Manifesto` and the
`RuledMatrix` — have been removed. The structure they built is replaced by
the one above, and the files are gone rather than left behind as dead
alternatives.

---

## Components

### The primary action

`bg-primary` (forest) with `text-primary-foreground` (cream). The `Button`
component's default variant already carries the sheen and the glow.

### Icon tiles

`bg-secondary` with a forest icon. One accent on every tile, not a
different colour per stat card — a row of five differently coloured
tiles is the dated pattern.

### The active navigation item

A sage wash background, a forest icon, and a 3px forest rail on the
leading edge.

### Avatar tints

Twelve solid, saturated hues in the light theme and the same hues as
glows in the dark theme. Seeded from the member's **user id**, so a
person's colour never changes — not when they are renamed, not between
sessions. The palette is ordered so neighbouring slots contrast: two
people who land on adjacent slots get opposite colours, not two shades
of the same one.

### Signal colours

Departments, event types and notification types each take one hue, and
each notification type has its own icon as well. Colour means something
or it is not there.

---

## Dark mode

The dark theme is not the light theme inverted. It is re-tuned:

- The canvas is a true near-black with a forest cast (`#101512`), not
  `#000000`. Pure black is uncomfortable after twenty minutes.
- The primary becomes a **light** forest (`#7FC3A4`) so links and text
  stay legible on the dark canvas.
- Elevation is layered by background lightness, not by border weight.
- Avatar tints become glows instead of solid fills; a solid fill would
  shout.

The product ships a **theme switch** in the top bar (Light / Dark /
System). `next-themes` drives it with `attribute="class"`, so there is
no flash of the wrong theme on load.

**No accent picker.** A product that lets you recolour itself looks like
a template. The palette is the brand; the theme changes the canvas,
never the brand.

---

## Writing

- Say what happens: "Save changes", "Invite a teammate", not "Submit".
- An action keeps its name through the whole flow — a button that says
  "Publish" produces a toast that says "Published".
- Name things the way the person using them knows them. A person manages
  notifications, not webhook configuration.
- Errors explain what to do next. They do not apologise and they are
  never vague.
- Copy on the marketing site is a promise about the product. If the
  product changes, the copy changes in the same build.
