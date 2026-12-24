# DESIGN.md — HackGlobe

> A global discovery platform for hackathons and tech events, organized by country. Black-and-white editorial aesthetic with an interactive world map as the centerpiece.

---

## 1. Design Philosophy

- **Editorial precision** — Clean, structured layouts inspired by news platforms and directories. Content-first, no decoration.
- **Monochrome authority** — Pure black and white with a single accent color used sparingly for interactive elements and CTAs.
- **Map-driven discovery** — The interactive world map is the hero. Users explore by clicking countries, not by scrolling endless lists.
- **Information density done right** — Show maximum useful info per event card without feeling cluttered. Every pixel earns its place.
- **Language** — The site is in English. Event titles stay in their original language.

---

## 2. Color Tokens

### Light Mode (default)

| Token              | Value     | Usage                                      |
|--------------------|-----------|---------------------------------------------|
| `--bg-primary`     | `#FFFFFF` | Page background                             |
| `--bg-secondary`   | `#F5F5F5` | Card backgrounds, sections                  |
| `--bg-tertiary`    | `#E8E8E8` | Hover states, dividers                      |
| `--text-primary`   | `#0A0A0A` | Headings, body text                         |
| `--text-secondary` | `#525252` | Descriptions, metadata                      |
| `--text-tertiary`  | `#6B6B6B` | Placeholders, disabled text                 |
| `--border`         | `#D4D4D4` | Card borders, input borders                 |
| `--border-strong`  | `#0A0A0A` | Active inputs, focused elements             |
| `--accent`         | `#0A0A0A` | Primary buttons, links, active map regions  |
| `--accent-hover`   | `#262626` | Button hover                                |
| `--accent-inverse` | `#FFFFFF` | Text on accent backgrounds                  |
| `--success`        | `#15803D` | "Free" badge                                |
| `--warning`        | `#B45309` | "Paid" badge, deadlines approaching         |
| `--error`          | `#DC2626` | Errors, expired events                      |
| `--map-default`    | `#E8E8E8` | Inactive countries on map                   |
| `--map-active`     | `#0A0A0A` | Hovered/selected country                    |
| `--map-has-events` | `#525252` | Countries with events                       |

### Dark Mode

| Token              | Value     |
|--------------------|-----------|
| `--bg-primary`     | `#0A0A0A` |
| `--bg-secondary`   | `#141414` |
| `--bg-tertiary`    | `#1F1F1F` |
| `--text-primary`   | `#FAFAFA` |
| `--text-secondary` | `#A3A3A3` |
| `--text-tertiary`  | `#8A8A8A` |
| `--border`         | `#262626` |
| `--border-strong`  | `#FAFAFA` |
| `--accent`         | `#FAFAFA` |
| `--accent-hover`   | `#D4D4D4` |
| `--accent-inverse` | `#0A0A0A` |
| `--map-default`    | `#1F1F1F` |
| `--map-active`     | `#FAFAFA` |
| `--map-has-events` | `#636363` |

---

## 3. Typography

**Font family:** `Inter` (sans-serif)
**Fallback:** `system-ui, -apple-system, sans-serif`

| Token         | Size   | Weight | Line Height | Letter Spacing | Usage                        |
|---------------|--------|--------|-------------|----------------|------------------------------|
| `--text-hero` | 56px   | 700    | 1.1         | -0.02em        | Landing page headline        |
| `--text-h1`   | 36px   | 700    | 1.2         | -0.02em        | Page titles                  |
| `--text-h2`   | 24px   | 600    | 1.3         | -0.01em        | Section headings             |
| `--text-h3`   | 18px   | 600    | 1.4         | 0              | Card titles, event names     |
| `--text-body` | 15px   | 400    | 1.6         | 0              | Body text, descriptions      |
| `--text-sm`   | 13px   | 400    | 1.5         | 0              | Metadata, tags, dates        |
| `--text-xs`   | 11px   | 500    | 1.4         | 0.02em         | Badges, labels, uppercase    |

---

## 4. Spacing & Layout

**Base unit:** 4px

| Token    | Value | Usage                              |
|----------|-------|------------------------------------|
| `--s-1`  | 4px   | Tight gaps (badge padding)         |
| `--s-2`  | 8px   | Tag gaps, inline spacing           |
| `--s-3`  | 12px  | Input padding, card inner gaps     |
| `--s-4`  | 16px  | Card padding, section gaps         |
| `--s-6`  | 24px  | Between components                 |
| `--s-8`  | 32px  | Section padding                    |
| `--s-12` | 48px  | Major section separation           |
| `--s-16` | 64px  | Page-level vertical rhythm         |

**Border radius:**

| Token             | Value | Usage                           |
|-------------------|-------|---------------------------------|
| `--radius-sm`     | 4px   | Badges, tags                    |
| `--radius-md`     | 8px   | Cards, inputs, buttons          |
| `--radius-lg`     | 12px  | Modals, large containers        |
| `--radius-full`   | 9999px| Avatars, pills                  |

**Container:** max-width `1200px`, centered, padding `0 24px`

**Grid:** 12-column, `16px` gap. Cards in `3-column` on desktop, `2-column` on tablet, `1-column` on mobile.

---

## 5. Shadows

| Token           | Value                              | Usage              |
|-----------------|------------------------------------|--------------------|
| `--shadow-sm`   | `0 1px 2px rgba(0,0,0,0.05)`      | Cards at rest      |
| `--shadow-md`   | `0 4px 12px rgba(0,0,0,0.08)`     | Cards on hover     |
| `--shadow-lg`   | `0 8px 24px rgba(0,0,0,0.12)`     | Modals, dropdowns  |

---

## 6. Components

### 6.1 Event Card

The core UI element. Each card shows one event at a glance.

```
┌─────────────────────────────────────┐
│ [HACKATHON]  [AI] [WEB]            │  ← type badge + tag pills
│                                     │
│ DevFest Algiers 2027               │  ← h3, bold
│ GDG Algiers                        │  ← text-secondary, organizer
│                                     │
│ 📍 Algiers, Algeria  ·  🏢 On-site │  ← location + format
│ 📅 Mar 15–17, 2027                 │  ← dates
│                                     │
│ ┌──────────┐  ┌──────────────────┐ │
│ │  FREE    │  │  Register →      │ │  ← badge green + CTA button
│ └──────────┘  └──────────────────┘ │
└─────────────────────────────────────┘
```

- Border: `1px solid var(--border)`
- Background: `var(--bg-secondary)`
- Radius: `var(--radius-md)`
- Padding: `var(--s-4)`
- Hover: elevate with `var(--shadow-md)`, border becomes `var(--border-strong)`
- Type badge: uppercase `--text-xs`, black bg, white text
- Tag pills: `var(--bg-tertiary)`, `--text-sm`, `var(--radius-full)`
- Price badge: green for FREE, orange for PAID with amount, neutral "PRICE NOT LISTED" when unknown. Never guess
- Status badge: CANCELLED or TO CONFIRM replaces the price badge; a cancelled event has no register button
- Audience line under the dates when known: `Open to everyone` or the condition (e.g. `Students only`)

### 6.2 Country Card (on country listing page)

```
┌──────────────────────────┐
│  🇩🇿                      │  ← flag emoji, large
│  Algeria                 │  ← h3
│  12 upcoming events      │  ← text-secondary
│  North Africa            │  ← text-tertiary, region
└──────────────────────────┘
```

- Same card treatment as event card
- Click navigates to country page

### 6.3 Interactive World Map

- **Library:** Use `react-simple-maps` or similar lightweight SVG map
- Countries colored by state:
  - No events: `var(--map-default)`
  - Has events: `var(--map-has-events)`
  - Hover/selected: `var(--map-active)` with smooth transition (200ms)
- On hover: tooltip showing `"Country Name — X events"`
- On click: navigate to `/country/{code}`
- Include zoom controls (+ / −) in bottom-right corner
- MENA is Middle East plus North Africa: a North African country belongs to both Africa and MENA
- Pan and zoom enabled on desktop, pinch-zoom on mobile
- Alert badge (pulsing dot) on countries with new events added in last 48h

### 6.4 Badges

| Badge     | Background           | Text Color       |
|-----------|----------------------|------------------|
| FREE      | `var(--success)`     | `#FFFFFF`        |
| PAID      | `var(--warning)`     | `#FFFFFF`        |
| PRICE NOT LISTED | `var(--bg-tertiary)` | `var(--text-primary)` |
| CANCELLED | `var(--error)` | `#FFFFFF` |
| TO CONFIRM | `var(--bg-primary)`, `1px` `var(--border-strong)` border | `var(--text-primary)` |
| ONLINE    | `var(--accent)`      | `var(--accent-inverse)` |
| HYBRID    | `var(--bg-tertiary)` | `var(--text-primary)` |
| FEATURED  | `var(--accent)`      | `var(--accent-inverse)` |
| Type badges (HACKATHON, MEETUP, etc.) | `var(--text-primary)` | `var(--bg-primary)` |

### 6.5 Buttons

**Primary:** black bg, white text, `--radius-md`, height `44px`, padding `0 20px`
- Hover: `var(--accent-hover)`
- Active: scale `0.98`

**Secondary:** white bg, black border `1px`, black text
- Hover: `var(--bg-secondary)` background

**Ghost:** no border, no background, black text
- Hover: `var(--bg-tertiary)` background

All buttons: `font-weight: 500`, `--text-body` size, `cursor: pointer`, transition `150ms ease`

### 6.6 Inputs & Search

- Height: `44px`
- Border: `1px solid var(--border)`
- Radius: `var(--radius-md)`
- Focus: border `var(--border-strong)`, no box-shadow (keep it clean)
- Placeholder: `var(--text-tertiary)`
- Search input: left icon (magnifier), right clear button

### 6.7 Filter Bar

Horizontal row of filter dropdowns, sits below the page header.

```
[ Event Type ▼ ]  [ Free/Paid ▼ ]  [ Tags ▼ ]  [ Level ▼ ]  [ Date Range ]  [ 🔍 Search... ]
```

- Each filter: dropdown with `var(--bg-primary)` background, `var(--border)` border
- Active filter: bold label, counter badge (e.g., `Tags (2)`)
- Mobile: collapsible behind a "Filters" button, slides down as a panel

### 6.8 Navigation Bar

```
┌──────────────────────────────────────────────────────┐
│  ● HackGlobe          Explore  Map  Submit    [Login]│
└──────────────────────────────────────────────────────┘
```

- Height: `64px`
- Background: `var(--bg-primary)` with `1px` bottom border
- Logo: bold text "HackGlobe" with a `●` dot mark before it
- Links: `--text-body`, `font-weight: 500`, no underline
- Active link: `font-weight: 700`, underline offset `4px`
- Login button: secondary style
- Sticky on scroll
- Mobile: hamburger menu, slides from right

### 6.9 Bookmark Button

- Icon-only: outlined heart/bookmark icon
- Active state: filled, with brief scale animation (pop)
- Position: top-right corner of event card

---

## 7. Page Layouts

### 7.1 Landing Page (Home)

```
┌──────────────────────────────────────────────┐
│  Navbar                                       │
├──────────────────────────────────────────────┤
│                                               │
│  Discover tech events                        │
│  happening around the world.                 │
│                                               │
│  [ 🔍 Search events, countries...        ]   │
│                                               │
│  ┌──────────────────────────────────────┐    │
│  │                                      │    │
│  │         INTERACTIVE WORLD MAP        │    │
│  │     (countries clickable, colored    │    │
│  │      by event count, tooltips)       │    │
│  │                                      │    │
│  └──────────────────────────────────────┘    │
│                                               │
│  Featured Events                              │
│  ┌─────┐ ┌─────┐ ┌─────┐                    │
│  │Card │ │Card │ │Card │                     │
│  └─────┘ └─────┘ └─────┘                    │
│                                               │
│  Browse by Region                             │
│  [Africa] [MENA] [Europe] [Asia] [Americas]  │
│                                               │
│  Upcoming Events                              │
│  ┌─────┐ ┌─────┐ ┌─────┐                    │
│  │Card │ │Card │ │Card │                     │
│  └─────┘ └─────┘ └─────┘                    │
│                                               │
│  Footer                                       │
└──────────────────────────────────────────────┘
```

### 7.2 Country Page (`/country/dz`)

```
┌──────────────────────────────────────────────┐
│  Navbar                                       │
├──────────────────────────────────────────────┤
│                                               │
│  🇩🇿 Algeria                                  │
│  North Africa · 24 upcoming events            │
│                                               │
│  [ Filter Bar                            ]   │
│                                               │
│  ┌─────────────┐  ┌─────────────────────┐    │
│  │ Mini map    │  │ Event Card          │    │
│  │ (country    │  │ Event Card          │    │
│  │ highlighted)│  │ Event Card          │    │
│  │             │  │ Event Card          │    │
│  │             │  │ Event Card          │    │
│  └─────────────┘  │ ...                 │    │
│                    │ [Load More]         │    │
│  Stats:            └─────────────────────┘    │
│  12 hackathons                                │
│  8 meetups                                    │
│  4 conferences                                │
│                                               │
│  Footer                                       │
└──────────────────────────────────────────────┘
```

- Left sidebar: mini map with country highlighted, quick stats by event type
- Right: scrollable event list with filter bar pinned
- Mobile: map on top, events below, filters collapsible

### 7.3 Event Detail Page (`/event/devfest-algiers-2027`)

```
┌──────────────────────────────────────────────┐
│  Navbar                                       │
├──────────────────────────────────────────────┤
│                                               │
│  ← Back to Algeria                           │
│                                               │
│  [HACKATHON]  [AI] [WEB] [CLOUD]             │
│  DevFest Algiers 2027                        │
│  by GDG Algiers                              │
│                                               │
│  ┌────────────────┐ ┌───────────────────┐    │
│  │ 📅 Dates       │ │ 📍 Location       │    │
│  │ Mar 15–17 2027 │ │ USTHB, Algiers    │    │
│  │ Deadline: Feb  │ │ Algeria           │    │
│  │ 28             │ │ [View on map]     │    │
│  └────────────────┘ └───────────────────┘    │
│                                               │
│  ┌────────────────┐ ┌───────────────────┐    │
│  │ 💰 Price       │ │ 👥 Team           │    │
│  │ FREE           │ │ 3–5 members       │    │
│  │ Meals included │ │ 200 spots         │    │
│  └────────────────┘ └───────────────────┘    │
│                                               │
│  ┌────────────────────────────────────────┐  │
│  │ 🎟 Who can attend                      │  │
│  │ Open to everyone / Students only       │  │
│  └────────────────────────────────────────┘  │
│                                               │
│  [ Register → ]  [ ♡ Bookmark ]              │
│                                               │
│  Description                                  │
│  ─────────────                                │
│  Full event description text...               │
│                                               │
│  Prizes                                       │
│  ─────────────                                │
│  🥇 $5,000  🥈 $2,500  🥉 $1,000            │
│                                               │
│  Sponsors                                     │
│  ─────────────                                │
│  Google, Ooredoo, Djezzy                     │
│                                               │
│  Footer                                       │
└──────────────────────────────────────────────┘
```

- Unknown information is written "Not specified", never left blank or guessed
- Fields read automatically from the official site show a small "Check on the official site" note
- Sponsors are names, not logos: sources do not provide them
- URL: `/event/{slug}`, for example `/event/devfest-algiers-2027-3fa2b1`

---

## 8. Motion & Transitions

| Element           | Property          | Duration | Easing          |
|-------------------|-------------------|----------|-----------------|
| Card hover        | shadow, border    | 200ms    | ease-out        |
| Button hover      | background        | 150ms    | ease            |
| Button active     | transform scale   | 100ms    | ease-in         |
| Map country hover | fill              | 200ms    | ease-out        |
| Page transitions  | opacity           | 300ms    | ease-in-out     |
| Filter dropdown   | max-height        | 250ms    | ease-out        |
| Bookmark toggle   | transform scale   | 300ms    | spring(1,80,10) |
| Alert dot pulse   | opacity, scale    | 2000ms   | ease-in-out, infinite |

No motion when `prefers-reduced-motion: reduce`.

---

## 9. Responsive Breakpoints

| Name     | Min Width | Columns | Map Behavior        |
|----------|-----------|---------|---------------------|
| mobile   | 0px       | 1       | Full-width, no zoom controls, tap to select |
| tablet   | 768px     | 2       | With zoom, side panel |
| desktop  | 1024px    | 3       | Full map + filters   |
| wide     | 1440px    | 3–4     | Wider map, more cards |

---

## 10. Iconography

Use `Lucide Icons` (open source, consistent with Inter).

Key icons used:
- `MapPin` — location
- `Calendar` — dates
- `Clock` — deadline
- `Users` — team size
- `Globe` — online events
- `Bookmark` — save event
- `Search` — search input
- `Filter` — filter toggle (mobile)
- `ChevronDown` — dropdowns
- `ExternalLink` — registration link
- `Trophy` — prizes
- `Tag` — event tags

Size: `16px` inline with text, `20px` standalone, `24px` in navigation.
Stroke width: `1.5px`.

---

## 11. Accessibility

- Minimum contrast ratio: `4.5:1` for body text, `3:1` for large text
- All interactive elements: visible focus ring (`2px solid var(--accent)`, `2px` offset)
- Map: keyboard navigable (arrow keys to move between countries, Enter to select)
- Skip-to-content link on every page
- Badges: don't rely on color alone — always include text label
- Event cards: full card clickable, with accessible link text
- Alt text on all images (organizer logos)
