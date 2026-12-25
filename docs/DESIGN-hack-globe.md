# DESIGN.md — HackGlobe

> A global discovery platform for hackathons and tech events, organized by country. The world is a jigsaw puzzle: a flat, carefully cut map where the country you pick lifts out of the board.

**Mockup:** [HackGlobe in Figma](https://www.figma.com/), page "Home". The home, country and event pages are designed for desktop (1440px). Mobile, "Explore", the login pages and the personal space are built directly in code (`frontend/`).

---

## 1. Design Philosophy

- **The map is the product** — A real, readable world map is the hero. Users explore by picking a country, not by scrolling endless lists.
- **One idea everywhere** — The puzzle piece belongs to the maps: the country lifted under the pointer, the one of a country page, the missing piece in the footer. Elsewhere, places are named or shown by their flag.
- **One color, one meaning** — The interface is black, white and grey. Red means "this is what you are picking". The only other colors belong to others: flags and event logos.
- **Flat, then lifted** — The map lies flat. Only the picked piece rises, with a shadow and an empty slot underneath. No 3D blocks, no dot grids, no lines around the coasts.
- **Honest information** — Unknown information is written as such, never guessed.
- **Language** — The site is in English. Event titles stay in their original language.

---

## 2. Color Tokens

### Light Mode (default)

| Token              | Value     | Usage                                       |
|--------------------|-----------|---------------------------------------------|
| `--bg-primary`     | `#FFFFFF` | Page background                             |
| `--bg-sea`         | `#DDE2E0` | Sea: map background, hero, region band      |
| `--bg-night`       | `#141615` | Footer                                      |
| `--bg-tertiary`    | `#E8E8E8` | Hover states, dividers                      |
| `--text-primary`   | `#0A0A0A` | Headings, body text                         |
| `--text-secondary` | `#525252` | Descriptions, metadata                      |
| `--text-tertiary`  | `#6B6B6B` | Placeholders, on white only                 |
| `--border`         | `#D4D4D4` | Input borders, dividers                     |
| `--border-strong`  | `#0A0A0A` | Secondary buttons, focused elements         |
| `--action`         | `#0A0A0A` | Primary buttons, links                      |
| `--action-hover`   | `#262626` | Button hover                                |
| `--action-inverse` | `#FFFFFF` | Text on primary buttons                     |
| `--picked`         | `#D92B1A` | The picked country, and only that           |
| `--picked-text`    | `#FFFFFF` | Label on the picked country                 |
| `--success`        | `#15803D` | Confirmation messages                       |
| `--warning`        | `#B45309` | Deadline approaching                        |
| `--error`          | `#DC2626` | Form errors, always with an icon and a message |

### Map tones

The darker the country, the more upcoming events it has.

| Token          | Value     | Upcoming events | Label color |
|----------------|-----------|-----------------|-------------|
| `--map-0`      | `#FFFFFF` | None            | `#0A0A0A`   |
| `--map-1`      | `#CDD2D0` | 1–2             | `#0A0A0A`   |
| `--map-2`      | `#9CA3A0` | 3–6             | `#0A0A0A`   |
| `--map-3`      | `#666C6A` | 7–15            | `#FFFFFF`   |
| `--map-4`      | `#363A39` | 16–40           | `#FFFFFF`   |
| `--map-5`      | `#0A0A0A` | More than 40    | `#FFFFFF`   |
| `--map-seam`   | `#A9B1AE` | Cut line between two pieces | — |

On the dark footer map, every country is `#3A3F3D` with `#060706` seams.

### Rules for red

- Red is used for a picked country, the continent under the pointer and the dot of the planet flag.
- Never for buttons, links, badges, backgrounds or decoration.
- A cancelled event is black with its title struck through, so that it is never mistaken for a picked country.
- `--error` is close to `--picked`: it stays inside forms and never appears next to the map.

### Dark Mode

Not designed yet: the map tones have to be reversed and tested first. Ship light mode only until then.

---

## 3. Typography

**Headings and logo:** `National Park` Bold, inspired by the routed wooden signs of the US national parks. Rounded, sturdy, readable from afar.
**Everything else:** `Inter`
**Fallback:** `system-ui, -apple-system, sans-serif`

Both are open source and available on Google Fonts. Serve them from our own domain.

| Token            | Font          | Size | Weight | Line Height | Letter Spacing | Usage                          |
|------------------|---------------|------|--------|-------------|----------------|--------------------------------|
| `--text-hero`    | National Park | 60px | 700    | 0.98        | -0.025em       | Home headline                  |
| `--text-closing` | National Park | 72px | 700    | 1           | -0.02em        | Footer headline                |
| `--text-h1`      | National Park | 48px | 700    | 1.1         | -0.02em        | Page titles, section headings  |
| `--text-h2`      | National Park | 44px | 700    | 1.2         | -0.01em        | Main featured event            |
| `--text-h3`      | National Park | 26px | 700    | 1.2         | -0.01em        | Event names in lists           |
| `--text-h4`      | National Park | 24px | 700    | 1.2         | -0.01em        | Small featured events, logo |
| `--text-body`    | Inter         | 15px | 400    | 1.6         | 0              | Body text, metadata            |
| `--text-strong`  | Inter         | 15px | 600    | 1.6         | 0              | Dates, prices                  |
| `--text-sm`      | Inter         | 13px | 400    | 1.5         | 0              | Map legend, notes              |
| `--text-map`     | Inter         | 12px | 600    | 1.25        | 0              | Country names on the map (count in 400) |

Sentence case everywhere. No uppercase labels.

---

## 4. Spacing & Layout

**Base unit:** 4px

| Token    | Value | Usage                              |
|----------|-------|------------------------------------|
| `--s-1`  | 4px   | Title to metadata                  |
| `--s-2`  | 8px   | Inline gaps, button groups         |
| `--s-3`  | 12px  | Input inner gaps                   |
| `--s-4`  | 16px  | Input padding, gap between featured events |
| `--s-6`  | 24px  | Map piece to its caption           |
| `--s-8`  | 32px  | Navigation links, flag to event text |
| `--s-10` | 40px  | Section heading to content         |
| `--s-12` | 48px  | Page side margins                  |
| `--s-14` | 56px  | Between event rows                 |
| `--s-18` | 72px  | Between columns                    |
| `--s-28` | 112px | Between sections                   |

**Border radius:**

| Token         | Value | Usage                               |
|---------------|-------|-------------------------------------|
| `--radius-sm` | 3px   | Legend swatches                     |
| `--radius-md` | 8px   | Buttons, inputs, zoom controls      |
| `--radius-lg` | 12px  | Map windows, logo plates, country panel          |

**Container:** the hero, the region band and the footer are full width. Content is `1344px` wide at most, with `48px` side margins (`24px` on tablet, `16px` on mobile).

**Alignment:** everything is aligned to the left edge. Titles are never centered.

---

## 5. Shadows

Shadows say how high a piece is. They are not decoration: buttons, rows and sections have none.

| Token             | Value                            | Usage                          |
|-------------------|----------------------------------|--------------------------------|
| `--shadow-board`  | `0 2px 3px rgba(10,20,16,0.28)`  | The land lying on the sea      |
| `--shadow-lifted` | `0 16px 12px rgba(10,20,16,0.40)`| The picked piece               |
| `--shadow-panel`  | `0 8px 24px rgba(0,0,0,0.12)`    | Country panel, dropdowns, modals |

---

## 6. Components

### 6.1 Puzzle Map

The centerpiece of the site.

**At rest**
- Flat world map, each country cut as its own piece with slightly rounded corners and a thin seam
- Tone by number of upcoming events (see Map tones)
- Name and count written on the countries that are large enough
- Legend at bottom left: the six tones, `860 upcoming events in 74 countries. Darker countries have more.`
- Fills the width of the window and the height left under the headline, so that it can be used without scrolling. A low window crops the far north and south
- Zoom controls (+ / −) at bottom right, parts of the world at bottom center: `World`, `Europe`, `Africa`, `Middle East`, `Asia`, `North America`, `South America`, `Oceania`. One click flies there
- Finer outlines (`map-detail.json`) replace the simple ones from a zoom of 1.6

**With a mouse**
1. The piece under the pointer rises at once: it grows slightly, moves up, gets `--shadow-lifted` and turns `--picked`
2. Its empty slot stays visible underneath
3. A label above it shows the flag, the name and the number of events
4. One click opens the page of the country, already loaded while the pointer was on it

The arrow keys and `Enter` do the same. The search and the list of countries also lead straight to the page.

**With a finger**, which cannot hover, a tap lifts the piece and opens the country panel. Another country, the sea or `Escape` puts it back.

**Country panel**

```
┌──────────────────────────────┐
│ Algeria                      │  ← National Park
│ 7 upcoming events            │  ← text-secondary
│                              │
│ NEXT213 Summit               │  ← next two events
│ Oran, 14 January             │
│ Algeria Mobile Summit 2027   │
│ Algiers, 27–30 January       │
│                              │
│ [     See all in Algeria   ] │  ← goes to /country/dz
└──────────────────────────────┘
```

A country without events opens the same panel with `No upcoming events yet` and a `Submit an event` button.

**Technical notes**
- One SVG path per country, from Natural Earth (public domain), with the ISO code as id
- Pieces have to be drawn last to rise above their neighbors
- MENA is Middle East plus North Africa: a North African country belongs to both Africa and MENA
- Small countries (Singapore, Malta, Bahrain...) attract the pointer when it is near, and are always reachable by search
- While the map moves, only the transform of its layer changes: nothing is drawn again before it stops

### 6.2 Featured Event

- The most famous events, the biggest first: one large card and up to four small ones
- The official logo of the event, on its own color. Logos and their order are in `frontend/src/lib/brands.ts`
- A logo that carries dates is only used for that year. Without a logo, a window on the map with the country in red
- Below: event name, then flag, city and dates. The large card adds the price and a `Register` button

### 6.3 Event Row

Events are listed in two columns of rows. No cards, no borders.

```
 ▟█▙    Sat 26 Dec                              ← text-strong
 ███▌   AWS Community Day Lahore 2026           ← h3
 ▜█▛    Conference in Lahore, Pakistan          ← type and place, text-secondary
        By invitation                           ← who can attend, text-secondary

        Free                       [ Register ] ← price, secondary button
```

- Flag of the country, `104 × 78`, also for an online event run from one country
- Without a country, the flag of the planet: a white globe on black with one red dot
- Price in plain words: `Free`, the amount (`£1,050`), `Paid` when the amount is unknown, `Price not specified` when nothing is known
- Who can attend: `Open to everyone`, the condition (`High school students`), or `Audience not specified`
- **Cancelled:** title struck through, `Cancelled` instead of the price, no button
- **To confirm:** `To confirm, check the official site` instead of the price
- The whole row is clickable and leads to the event page
- Hover: the title is underlined

### 6.4 Continent

- One row per continent, with a thin black line above: its name in National Park `64px`, the number of events, the flags of its five most active countries
- The name leads to its events, each flag to its country
- Hover: the name turns `--picked` and moves by `12px`
- In this order: Europe, Americas, Asia, Africa, Middle East & North Africa, Oceania

### 6.5 Buttons

Height `44px`, padding `0 20px`, `--radius-md`, Inter 500, transition `150ms ease`.

| Style     | Look                              | Usage                                   |
|-----------|-----------------------------------|-----------------------------------------|
| Primary   | Black, white text                 | Login, featured `Register`, `See all`   |
| Secondary | White, `1px` black border         | `Register` in lists                     |
| Inverse   | White, black text                 | On the dark footer                      |

- Primary hover: `--action-hover`. Secondary and inverse hover: `--bg-tertiary`
- Active: scale `0.98`
- Buttons are never red

### 6.6 Inputs & Search

- Height: `44px` (`56px` for the search bar on the map)
- Border: `1px solid var(--border)`; none on the map, where the field is white on the sea
- Radius: `var(--radius-md)`
- Focus: border `var(--border-strong)`
- Search input: magnifier on the left, clear button on the right
- Typing a country name offers to pick it on the map

### 6.7 Filter Bar

Horizontal row of dropdowns, below the page title.

```
[ Event type ▼ ]  [ Price ▼ ]  [ Tags ▼ ]  [ Level ▼ ]  [ Dates ]  [ Search... ]
```

- Active filter: bold label with a count, for example `Tags (2)`
- Mobile: hidden behind a `Filters` button that opens a panel

### 6.8 Navigation Bar

- Height `80px`, on the sea color on the home page, white elsewhere
- Logo on the left: black dot and `HackGlobe` in National Park
- On the right: `Explore`, `Map`, `Submit`, then the `Login` button
- Active link: underlined, offset `4px`
- Mobile: menu button, panel sliding from the right

### 6.9 Footer

- `--bg-night`, with a dark map of South America on the right
- One piece is missing from the map and lies next to it in red: `Know an event we missed?`
- `Submit an event` button, then the navigation links

### 6.10 Bookmark Button

- Outlined bookmark icon, filled when active
- On the event page, next to `Register`

---

## 7. Page Layouts

### 7.1 Home

```
┌──────────────────────────────────────────────┐
│ ● HackGlobe         Explore Map Submit [Login]│  sea
│                                               │
│ Discover tech events                          │
│ happening around the world.     [ Search... ] │
│                                               │
│                 PUZZLE MAP                    │
│                                               │
│ legend   [World|Europe|Africa|...]     [−][+] │
├──────────────────────────────────────────────┤
│ Featured events                               │  white
│ ┌──────────────────────┐ ┌───────┐ ┌───────┐  │
│ │                      │ │ logo  │ │ logo  │  │
│ │                      │ └───────┘ └───────┘  │
│ │      large logo      │ ┌───────┐ ┌───────┐  │
│ │                      │ │ logo  │ │ logo  │  │
│ └──────────────────────┘ └───────┘ └───────┘  │
├──────────────────────────────────────────────┤
│ Browse by continent                           │  sea
│ Europe               396 events   ⚑ ⚑ ⚑ ⚑ ⚑   │
│ Americas             323 events   ⚑ ⚑ ⚑ ⚑ ⚑   │
│ ...                                           │
├──────────────────────────────────────────────┤
│ Upcoming events                               │  white
│ row                     row                   │
│ row                     row                   │
│ row                     row                   │
│ [ Explore all 860 events ]                    │
├──────────────────────────────────────────────┤
│ Know an event                    dark map     │  night
│ we missed?            missing piece           │
└──────────────────────────────────────────────┘
```

### 7.2 Country Page (`/country/dz`)

```
┌──────────────────────────────────────────────┐
│ Navbar                                        │  sea
│ ← World map                                   │
│                              real map,        │
│ Algeria                      country lifted   │
│ North Africa                 in red among     │
│ 7 upcoming events            its neighbors    │
│ [ Submit an event ]                           │
├──────────────────────────────────────────────┤
│ Upcoming events                               │  white
│ [ Filters ]                     [ Search ]    │
│ 14 Jan   row            26–28 Jan  row        │
│ 27–30 Jan row           23 Mar     row        │
├──────────────────────────────────────────────┤
│ Elsewhere in Africa                           │  sea
│ Nigeria   South Africa   Egypt    Morocco     │
├──────────────────────────────────────────────┤
│ Footer                                        │  night
└──────────────────────────────────────────────┘
```

- Country name at `120px`, on the empty side of the map. The map window is `720px` high, below the navigation bar
- Neighbors show their name and count, and can be clicked to move from one country to another
- Event rows start with the date (National Park, `26px`) instead of the flag: it would be the same on every row
- `Restricted access` when the event is not open to everyone and the condition is unknown
- `Elsewhere in {region}`: the four other countries of the region with the most events
- More than 20 events: `Load more` button under the rows
- Mobile: map on top, rows below, filters collapsed

### 7.3 Event Page (`/event/{slug}`)

Example of address: `/event/algeria-mobile-summit-2027-74ebc6`.

```
┌──────────────────────────────────────────────┐
│ Navbar                                        │  sea
│ ← Algeria                                     │
│                              real map,        │
│ Algeria Mobile               country lifted   │
│ Summit 2027                  in red, pin on   │
│ Conference in Algiers, dates the city         │
│ [ Register ] [ Bookmark ]                     │
├──────────────────────────────────────────────┤
│ Dates            27–30 January   About this   │  white
│ Registration ends Not specified  event        │
│ Place            SAFEX, Algiers  Description  │
│ Price            Free            Organizer    │
│ Who can attend   Everyone        Official site│
│ Level, places, language          Report       │
├──────────────────────────────────────────────┤
│ Also in Algeria                               │  sea
│ 14 Jan   row            23 Mar     row        │
│ [ See all 7 events in Algeria ]               │
├──────────────────────────────────────────────┤
│ Footer                                        │  night
└──────────────────────────────────────────────┘
```

- Event name at `72px`, on the empty side of the map. Long titles go down to `48px`
- The city is marked with a black pin, on its real position. No pin when the city is unknown
- An online event has no lifted country: the whole world stays flat, and the place is `Online`
- Facts: one line each, label on the left in `--text-secondary`, value on the right in Inter 600
- Unknown information is written `Not specified` in regular weight, never left blank or guessed
- Fields read automatically from the official site show a small `Check on the official site` note
- `Team size` only appears for events with teams. Prizes and sponsors come under the description, when known
- Sponsors are names, not logos: sources do not provide them
- `Report a mistake` opens a short form
- **Cancelled:** title struck through, `Cancelled` under it, no `Register` button, country not lifted

---

## 8. Motion & Transitions

The lift is the one memorable movement of the site. Everything else stays quiet.

| Element            | Property              | Duration | Easing                       |
|--------------------|-----------------------|----------|------------------------------|
| Piece lifted       | position, scale, shadow, fill | 160ms | ease-out                     |
| Flight to a part of the world | zoom, position | 420ms | ease-out                       |
| Piece put back     | same                  | 160ms    | ease-out                     |
| Country panel      | opacity               | 200ms    | ease-out                     |
| Button hover       | background            | 150ms    | ease                         |
| Button active      | scale                 | 100ms    | ease-in                      |
| Filter dropdown    | opacity               | 150ms    | ease-out                     |
| Bookmark           | scale                 | 300ms    | ease-out                     |

With `prefers-reduced-motion: reduce`, the piece changes color and shadow without moving.

---

## 9. Responsive Breakpoints

| Name    | Min Width | Event columns | Map behavior                                          |
|---------|-----------|---------------|-------------------------------------------------------|
| mobile  | 0px       | 1             | Pinch to zoom, tap to pick, panel slides from the bottom |
| tablet  | 768px     | 1             | Zoom controls, panel next to the country              |
| desktop | 1024px    | 2             | Full map                                              |
| wide    | 1440px    | 2             | Mockup size; the map grows with the window            |

The headline goes from `60px` on desktop to `52px` on tablet and `40px` on mobile.

---

## 10. Iconography

`Lucide` icons, only where a word is not enough: search, zoom, bookmark, external link, menu, close, dropdown arrow.

Size: `20px`. Stroke width: `1.75px`. No emoji, no icon in front of dates, places or prices: the text is clear on its own.

---

## 11. Accessibility

- Minimum contrast: `4.5:1` for text, `3:1` for large text
- `--text-tertiary` reaches only `4.07:1` on the sea color: use `--text-secondary` there
- Red is hard to tell from the mid greys for color-blind users (`1.1:1` on `--map-3`): the picked country must always also have the shadow, the empty slot and the open panel
- All interactive elements: visible focus ring (`2px solid var(--action)`, `2px` offset)
- Map: `Tab` to enter, arrow keys to move between countries, `Enter` to pick, `Escape` to close
- The map always has a text alternative: the list of countries with their number of events
- Skip-to-content link on every page
- Click areas of at least `44px` on touch screens
