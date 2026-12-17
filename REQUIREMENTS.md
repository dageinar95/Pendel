# Pendel: requirements and decisions

Living document for product requirements and decisions. Technical working instructions live in CLAUDE.md.

## Decisions
- 2026-12-17: Norway only, with Entur as the only data source.
- 2026-12-17: The app is named "Pendel" (previously "RaskesteVei").
- 2026-12-17: Stack: TypeScript + Svelte 5 + Vite, vite-plugin-pwa, Vitest, hosted on GitHub Pages. No backend or database for the MVP.
- 2026-12-17: Starting point is either a specific stop (train, metro, bus, tram, etc.) or "current location". It is chosen in a search bar at the very top of the screen and saved in `localStorage`. Whether the bar stays there or moves (e.g. into settings) is TBD.
- 2026-12-17: Destination is chosen the same way (a stop or "current location"), in a "Til" bar under "Fra". Both are saved in `localStorage`. A flip button swaps them. Choosing the place already on the other side swaps the two, so a trip never goes from a place to itself.
- 2026-12-17: "Nylig brukt" (recently used): the search dropdown offers up to 3 recently chosen stops before you type, saved in `localStorage`. The current from and to are left out, since showing them would be redundant.
- 2026-12-17: Settings page behind a ⚙︎ button in the top-right corner. First settings: a home and a work place (a street address or a stop), saved in `localStorage` with coordinates. Once set, they appear as "🏠 Hjem" / "💼 Jobb" shortcuts in the Fra/Til lists.
- 2026-12-17: Automatic direction (option C). When the app opens, or returns after a break of at least 30 minutes, it sets Fra/Til to home -> work or work -> home. With the setting "Velg retning ut fra hvor jeg er" on (the default) and location permission already granted: from whichever of home/work is within 2 km (the nearer one if both), and no change if far from both. Otherwise by the clock: home -> work before 12:00, work -> home from 12:00. It never prompts for location by itself: the prompt only comes when the user turns the setting on, taps "Gi tilgang til posisjon" in settings, or picks "Min posisjon". It is skipped when home or work isn't set, for 1 hour after the user changed Fra/Til by hand, and when the route is anything other than home/work. A short note explains an automatic change.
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
  - "Realistic" trips only: e.g. a fixed "I'm always 5 min away" buffer, so trips you can't catch are hidden.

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
