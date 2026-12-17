# RaskesteVeien: requirements and decisions

Living document for product requirements and decisions. Technical working instructions live in CLAUDE.md.

## Decisions
- 2026-12-17: Norway only, with Entur as the only data source.
- 2026-12-17: Stack: TypeScript + Svelte 5 + Vite, vite-plugin-pwa, Vitest, hosted on GitHub Pages. No backend or database for the MVP.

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
  - Start from current physical location vs. a fixed chosen station.
  - "Realistic" trips only: e.g. a fixed "I'm always 5 min away" buffer, so trips you can't catch are hidden.

## Open questions / technical notes
- Data source: Entur Journey Planner API (Norway, free, no key, GraphQL; needs ET-Client-Name header). Covers all Norwegian public transport.
- Widgets: iOS does not support home-screen widgets for PWAs. Possible workaround later: an iOS Shortcut widget.
- Device support depends on iOS version, not hardware: target iOS 16.4+ (the last 5 iPhone generations all run iOS 17+).
- Choosing a direction automatically: time of day, current location, or both.
