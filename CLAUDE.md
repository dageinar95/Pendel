# Pendel

A PWA for iPhone that shows the fastest public-transport trip between saved places in Norway the moment it opens.
Product requirements and decisions: @REQUIREMENTS.md

## Owner context
The owner is an experienced Java backend engineer who is new to frontend work. Keep code explicit and readable:
- Prefer plain, well-named functions and small modules over clever abstractions or one-liners.
- Add short comments where Svelte/TypeScript syntax might confuse a Java developer (runes, reactivity, CSS tricks).
- Don't add dependencies without asking.

## Stack
- TypeScript (strict), Svelte 5 (runes: `$state`, `$derived`, `$props`), Vite.
- PWA: `vite-plugin-pwa` (manifest + Workbox service worker, configured in `vite.config.ts`).
- Data: Entur Journey Planner GraphQL API, called directly from the browser with `fetch`. Every request must send an `ET-Client-Name` header.
- Storage: `localStorage` only. No backend, no database.
- Tests: Vitest. Hosting: GitHub Pages via `.github/workflows/deploy.yml` (push to `main` deploys).

## Commands
- `npm run dev`: dev server with hot reload (desktop browser).
- `npm run check`: type-check the Svelte and TypeScript code.
- `npm test`: run unit tests once (`npm run test:watch` to keep watching).
- `npm run build`: production build into `dist/`.
- `npm run icons`: regenerate app icons from `public/icon.svg`.
Run `check` and `test` before saying a change is done.

## Structure
- `src/App.svelte`: root component.
- `src/lib/components/`: UI components (`*.svelte`).
- `src/lib/`: plain TypeScript logic (Entur client, settings, time helpers). Keep logic here, out of components, so it can be unit-tested.
- `tests/`: unit tests as `*.test.ts`, one per module (`src/lib/entur.ts` -> `tests/entur.test.ts`), kept apart from the code like Maven's `src/test`.

## Conventions
- The UI is in Norwegian (bokmål). Code, comments and commit messages are in English.
- The app is served under `/Pendel/` (Vite `base`, matching the GitHub repo name). Never hard-code root-relative URLs in code.
- Target iOS Safari 16.4+. Respect safe areas (`env(safe-area-inset-*)`) and test standalone (home-screen) mode.
- Update REQUIREMENTS.md when a product decision is made.

## Windows note
If `node`/`npm` are not found in a shell that started before Node.js was installed, reload PATH:
`$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')`
