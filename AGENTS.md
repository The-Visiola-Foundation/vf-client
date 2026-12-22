# AGENTS.md — VF MIS Dashboard

React 18 + TS + Vite SPA for the Visiola Foundation MIS (ASCG, CBC, STEM Camps). Backend is a separate service configured via `VITE_API_BASE_URL`.

## Commands

- `npm run dev` — Vite dev server
- `npm run build` — `tsc --noEmit && vite build` (strict TS, `noUnusedLocals`/`noUnusedParameters`)
- `npm test` — `vitest run --config vite.config.ts` (no test files currently)
- `npm run extract-data` — regenerates `public/data/mis-dashboard.json` from `scripts/VF_MIS_Dashboard (3).html` (legacy, rarely needed)
- No lint script.

## Toolchain quirks

- `vite.config.ts` is the config actually used by dev/build/test (React + Tailwind + Vitest jsdom).
- `vitest.config.ts` is stale: it defines the `@` alias and `/api -> localhost:3000` proxy, but no script references it. Do not assume `@/` imports or the dev proxy work. Use relative imports.
- `.env` is gitignored. Current local `.env` points `VITE_API_BASE_URL` at `http://localhost:3000`; the app needs that backend running to load data.
- With `VITE_API_BASE_URL` empty, auth falls back to demo personas (any password, demo emails in `src/lib/api/auth.ts`). `VITE_SKIP_AUTH=true` bypasses login as admin.
- `getOrFallback()` in `lib/api/shared.ts` always calls the backend despite its name/comments; snapshot fallback is effectively gone. `public/data/mis-dashboard.json` is only used by local CSV export and legacy code.
- `README.md` and `handover.md` are partly stale (page count, UI-only mode, no student page). Trust code and scripts.

## Architecture

- `src/routes.tsx` is thin. `src/components/layout/AppLayout.tsx` is the real router: reads `:page`/`:studentId`, resolves role from `useSession()`, enforces `canAccess`, switches on page id to `*Route` wrappers, each in `QueryShell` (skeleton / error+retry / refetch bar).
- Access model lives in `src/lib/access.ts` (`PageId`, `ACCESS`, `PAGES`). To expose a new page: add to `PageId`, `ACCESS`, and `PAGES` (PAGES entries with `hidden: true` are routable but omitted from the sidebar). `isPage()` checks `PAGES`, so a page absent from `PAGES` is not routable even if in `ACCESS` (`quality`, `proposed` are currently commented out of `PAGES`).
- Data flow: page -> hooks in `src/queries/usePages.ts` / `useRegister.ts` -> `queryOptionFactories` in `queries/options.ts` -> `fetch*` functions in `src/lib/api/*`. Query keys are centralized in `src/queries/keys.ts`; add keys/option factories there rather than inline keys.
- QueryClient defaults (`main.tsx`): `staleTime`/`gcTime` Infinity, focus refetch off; per-query overrides. Devtools opens by default.
- `src/lib/api/client.ts` owns auth tokens (memory + `sessionStorage`), refresh/401 handling, and `onUnauthorized` (AppLayout logs out on it). Auth endpoints: `/auth/login`, `/auth/me`, `/auth/logout`.
- Backend envelopes are inconsistent: e.g. `/schools` returns `{ json: [School[], count] }`; `normalizeSchools()` is duplicated in `pages/Student.tsx` and `pages/Filters.tsx`. Keep normalization at page level when consuming such endpoints.
- Student detail/editing is in `pages/Student.tsx` (large) with mutations in `queries/useRegister.ts` and section endpoints in `lib/api/studentSections.ts`.
- STEM Camps UI is composed from `components/ssc/*`; its types in `types/ssc.ts` carry a spec-gap TODO — confirm shapes before changing endpoints.
- Year selectors for ASCG/CBC/SC live in `AppLayout` route wrappers and are stored in URL search params.
- Deploy target: Vercel SPA rewrites (`vercel.json`).
