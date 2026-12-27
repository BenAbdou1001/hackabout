# DESIGN.md — Hackabout

**Mockup:** page "new-ui" of [the Figma file](https://www.figma.com/). It is the base of the look; the globe with
real countries, the hackathon row, the event cards and the region cards have moved on from it. It has the home, explore,
country, event, login and submit pages, "Near me", and the phone versions of home, explore and event. The other pages
follow the same rules. Tokens live in `frontend/src/app/globals.css`.

## 1. Principles

- One strong blue, with large soft dots, opens the pages. White carries the content. Pastels sort it.
- Large titles in a serif, everything else in a quiet sans.
- The world is the heart of the site: a globe with its real countries on the home page, a map everywhere else.
  A pressed country rises.
- Hackathons come first: right after the globe, before the large conferences.
- No red and no pink in our own colors.
- What we do not know is written "Not specified", or left out of the cards. Nothing is made up.

## 2. Colors

| Token | Value | Use |
| --- | --- | --- |
| `blue` | `#2457f5` | Main button, links, dates, pins, top and bottom of pages |
| `ink` | `#101828` | Text, chosen option, "Log in" |
| `soft` | `#475467` | Secondary text |
| `faint` | `#667085` | Counts, placeholders |
| `pale` | `#edf2fc` | Facts card, topics, country cards, sea |
| `window` | `#e3eaff` | Frame of the weekend list |
| `land` | `#c9d5ec` | Land of the maps |
| `line` | `#e4e7ec` | Borders of cards |
| `field` | `#8a94a6` | Borders of fields |
| `alert` | `#94284a` | Errors |

Type tags (`TypeTag.tsx`): conference green, hackathon and CTF blue, meetup yellow, workshop and bootcamp violet, others grey.
Region cards (`Regions.tsx`) are shades of blue, deeper with more events, under the white shape of the region. The big events keep their own colors (`lib/brands.ts`).
The globe and the world map darken from white to deep blue with the number of events (`lib/tones.ts`).

## 3. Type

- **Newsreader** for titles, with its optical size: hero 84, page 56, part 42, sub-part 29. Phones: 56 or 36, then 31.
- **Geist** for the rest: 15/22 by default, 16/24 for prose, 19/28 for leads, 20/26 semibold for card titles.

## 4. Layout

- 1440px wide, side margins of 48px (20px on phones).
- Radii: fields 14, cards 20, panels and maps 24, posters and regions 26, buttons and pills round.
- The menu floats over the page: a glass pill, centered, 24px from the top. On phones it takes the width and opens a panel.
- The footer is the top of a very large blue circle.

## 5. Components

| Component | Notes |
| --- | --- |
| `Globe` | Real countries from `src/data/globe.json` (`scripts/build_map.py`), projected in the browser (`lib/globe.ts`). It turns when dragged; a pressed country comes to the front, rises and shows its next events. Five names at most, three on phones. `still` is the picture alone. |
| `Hackathons` | Eight you can still join, taken in turn from each part of the world: date, flag, registration deadline, prizes when known. |
| `SearchBox`, `ScopeSwitch` | "Near me" or "Everywhere", then suggestions of countries and events. |
| `Weekend` | Four choices on the left, the list on the right. Contests open for weeks come after what happens that day. |
| `Posters` | Five featured events at most, by fame, then by date. |
| `EventCard` | Date in large and flag first, then title, place, type, and price if known. Same card everywhere. |
| `FilterBar` | One pill per filter; one panel on phones. The filters live in the address. |
| `AreaMap`, `CityMap` | Tall map next to the lists. The size of a pin follows the number of events; a pin filters the list. |
| `CountryMap` | A country in white among its neighbors, on top of its page and of the events without a brand. |
| `PuzzleMap` | The world map of `/map`: the picked country lifts off, with its next events. |

## 6. Motion

The globe rises and its names appear one after the other when the home page opens. Buttons shrink slightly when pressed, logos
of posters grow slightly on hover. Nothing moves with `prefers-reduced-motion`.

## 7. Accessibility

- Text contrast of 4.5:1 at least. Focus is always visible: ink on white, white on blue.
- Targets of 40px at least, pins of small countries have a larger invisible area, and `/map` also has a list.
- Maps are decoration for the lists: every filter they offer is also in the filter bar.
