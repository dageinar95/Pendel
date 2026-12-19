# Pendel: requirements and decisions

Living document for product requirements and decisions. Technical working instructions live in CLAUDE.md.

## Decisions
- 2026-12-17: Norway only, with Entur as the only data source.
- 2026-12-17: The app is named "Pendel" (previously "RaskesteVei").
- 2026-12-17: Stack: TypeScript + Svelte 5 + Vite, vite-plugin-pwa, Vitest, hosted on GitHub Pages. No backend or database for the MVP.
- 2026-12-17: Starting point is a specific stop (train, metro, bus, tram, etc.); "current location" was dropped on 2026-12-17, see "Stations only". It is chosen in a search bar at the very top of the screen and saved in `localStorage`. Whether the bar stays there or moves (e.g. into settings) is TBD.
- 2026-12-17: Destination is chosen the same way (a stop), in a "Til" bar under "Fra". Both are saved in `localStorage`. A flip button swaps them. Choosing the place already on the other side swaps the two, so a trip never goes from a place to itself.
- 2026-12-17: "Nylig brukt" (recently used): the search dropdown offers up to 3 recently chosen stops before you type, saved in `localStorage`. The current from and to are left out, since showing them would be redundant.
- 2026-12-17: Settings page behind a ⚙︎ button in the top-right corner. First settings: the stop near home and the stop near work (stops only, never street addresses), saved in `localStorage` with coordinates. Once set, they appear as "🏠 Hjem" / "💼 Jobb" shortcuts in the Fra/Til lists.
- 2026-12-17: Automatic direction (option C). When the app opens, or returns after a break of at least 30 minutes, it sets Fra/Til to home -> work or work -> home. With the setting "Velg retning ut fra hvor jeg er" on (the default) and location permission already granted: from whichever of the home/work stops is within 2 km (the nearer one if both), and by the clock if far from both or if home/work has no saved coordinates (2026-12-19; earlier: no change if far from both). Otherwise by the clock: home -> work before 12:00, work -> home from 12:00. It never prompts for location by itself: the prompt only comes when the user turns the setting on, or taps "Gi tilgang til posisjon" in settings. It is skipped when home or work isn't set, for 30 minutes after the user changed Fra/Til by hand (1 hour until 2026-12-19), and when the route is anything other than home/work. A short note explains an automatic change. Since 2026-12-19 the clock decides at once on opening, so trips show without waiting; when the position arrives (within 5 seconds, or it is not used), it corrects the direction if the user is near home or work. A route changed by hand meanwhile is kept.
- 2026-12-17: Stations only. The app is about departures from stops, not door-to-door trips: Fra, Til and the home/work places are always stops. "Min posisjon" and street-address search were removed, and the app never stores a private address (addresses and "Min posisjon" saved by earlier versions are wiped). "Om X min" counts down to the first vehicle, skipping a walk at the start (e.g. Oslo S over to the bus terminal); the clock times and duration on the cards are measured from that departure too. Location is used only for choosing the direction.
- 2026-12-17: Delays. Clock times on the main card, in its step-by-step view and on the "Senere avganger" rows already include real-time delays. The hours and/or minutes that differ from the timetable are shown in orange (e.g. 08:10 delayed to 08:13 colours "13"; 07:58 to 08:01 colours both), for departure and arrival alike, next to the existing orange delay text. The delay text ("+X", "X min forsinket") counts minutes as the clock shows them (seconds dropped), so it always matches the orange digits and a delay of under a minute that leaves the shown time unchanged is not shown.
- 2026-12-17: Scrollable departures. The selected departure is the main card; the one before it is shown above as a small row, and later ones fill the rest of the screen as rows. Dragging moves one departure per ~90 px (about 1.6 cm), measured from where the last step happened, so a small wobble can't undo a step and going back takes a full step the other way; between steps the list follows the finger at 40% of its movement (eased), so each step meets slight resistance (2026-12-19: eased from 140 px and 15%, then 120 px and 25%, then 100 px and 35%, which felt too stiff for moving several departures with precision; 100 px felt too fast earlier only because the flick added steps). Letting go never adds steps: the flick was removed because ordinary swipes triggered it and made one scroll move two departures (earlier tuning: 56 px with flicks of up to 10 steps, then 100-115 px with flicks of up to 3, were too fast); each step visibly scrolls the whole list over 0.45 s with a gentle ease-out (slow, like the iPhone contacts list): every entry slides to its new place together, and the row becoming the main card unfolds from row size to card size as it moves (so it never covers the rows below, which looked like cards melting together). One extra row is kept hidden just above the top edge, so the top row scrolls up into it instead of fading out (fading made the small card above the main card snap into place late); rows have a fixed height (4.5rem) for this; no animation with Reduce Motion; tapping a row selects it (mouse wheel on desktop). Departures load an hour at a time (Entur `searchWindow`), the next hour when 6 or fewer are left; empty hours (night) are skipped, up to 6 in a row. The minute refresh reloads everything loaded so far in one request. Opening the app or changing the route goes back to the first departure. Returning after a break of under 30 minutes keeps the selected departure (2026-12-19), unless it has left or the direction changed. Haptics: a light tick per step via `navigator.vibrate`, which only Android supports. iPhone: none. Safari gives web pages no haptics; the hidden iOS 18 switch workaround gave no ticks on the owner's iPhone (recent iOS, System Haptics on), even from a test button, so it was removed on 2026-12-17.
- 2026-12-19: Trips are sorted by departure, not arrival: by when the first vehicle leaves (the time "Om X min" counts down to, with real-time delays). Two trips leaving at the same time are ordered by arrival, earliest first. The main card is therefore the next departure, not necessarily the one that arrives first.
- 2026-12-17 (planned, details later): a very brief start-up wizard that asks for the user's preferences on first launch.

## Vision
Open the app -> instantly see the fastest way from A to B. No buttons, no menus.

## Requirements (as stated 2026-12-17)
- PWA for iPhone; support roughly the last 5 iPhone generations.
- No server, no database for now (free to run). Backend may come later.
- User stores a start location and a destination; support both directions (to/from work).
- Main card: fastest trip, visible immediately on open.
- Scroll down: the next available departures/trips.
- Covers trips with transfers (e.g. one direct train vs. two trains with a connection).
- Aim: works for anyone in Norway (not only the owner's commute). DECIDED: Norway only, Entur as the sole data source.
- Widget, if a PWA can provide one.
- Settings page (details to come).
- Ideas to consider:
  - Main card collapse, ideas not yet tried (2026-12-19): fade the card's content out in the first ~0.1 s of a step, then shrink the empty card background to row height while the row's text fades in. Two attempts were rejected: clipping the card from the bottom while fading it over the row (looked like melting), and a copy of the card shrinking into its row (still did not look good, and too complex).
  - ~~"Realistic" trips only (a walking-time buffer, fixed or from location)~~: DROPPED 2026-12-17. The app shows departures from the stop as they are.

## Open questions / technical notes
- Data source: Entur Journey Planner API (Norway, free, no key, GraphQL; needs ET-Client-Name header). Covers all Norwegian public transport.
- Widgets: iOS does not support home-screen widgets for PWAs. Possible workaround later: an iOS Shortcut widget.
- Device support depends on iOS version, not hardware: target iOS 16.4+ (the last 5 iPhone generations all run iOS 17+).
- Choosing a direction automatically: DECIDED, see Decisions (2026-12-17).
- Possible future backend (tentative, not planned for the MVP):
  - GitHub Pages is static-only and Actions cannot serve requests, so a backend would need a separate host. The frontend stays on Pages and settings stay in `localStorage`.
  - Let the backend own the Entur integration (the PWA would call the backend instead of Entur).
  - Language: owner prefers Kotlin but is open to others if that gives faster cold starts and easier free hosting. Leading option: TypeScript on Cloudflare Workers (near-instant cold starts, generous free tier, same language and shared types as the frontend). Fallbacks: Go on Cloud Run (fast startup) or Kotlin on Cloud Run as a GraalVM native image.
  - Reasons that would justify it: push notifications (needs stored subscriptions), caching/aggregation, shared data across devices.
  - Hosting candidates for Kotlin/JVM with a free tier: Google Cloud Run (scales to zero; JVM cold starts are slow unless built as a GraalVM native image), Render (free instances sleep when idle). Cloudflare Workers is free and fast but does not run the JVM.
  - To keep the switch cheap: all Entur calls go through one module in `src/lib/`, so it can later be replaced by calls to the backend.
