# Năm 2026 có gì? (in-app, rendered on device)

Seasonal **“Năm 2026 có gì?”** popup for the current group. Everything is computed and rendered
**on the visitor's device** from the group state already loaded by the SPA — there is no server
render, upload, database write, or stored video.

## How it works

1. A floating **“Năm 2026 có gì?”** button is shown across the app for active members (and an inline
   button stays in the Overview heading). The floating button hides after its first click and stays
   hidden on that device (`localStorage` key `split-food-bill:recap-2026:floating-dismissed:<actor>`).
2. Clicking computes the recap locally with `buildRecap(appState, actor, groupName)` (`compute.ts`).
   The window is **2026-01-01 → min(today, 2026-12-31) inclusive, Asia/Ho_Chi_Minh** (so it
   updates daily during 2026 and freezes at the end of the year); undone bills and later entries
   are ignored. The rules mirror the app's domain functions (`individualAllocations`,
   `courtRanking`, `cancelledEntryIds`) and produce the exact same JSON as
   `recap-2026/scripts/build-recap.mjs`.
3. A modal opens and lazily imports `player/entry.tsx` (React + Remotion Player only load when the
   popup is first opened, so the main Svelte bundle is unaffected).
4. The React island picks the layout by viewport (`max-width: 48rem`):
   - **Desktop:** `1920×1080` `DesktopRecap` (10 scenes)
   - **Phone:** `1080×1920` `MobileRecap` (10 portrait scenes)
5. Before playback, `player/narration-client.ts` generates a **personalised Japanese narration track in
   the browser** with [chibi-runtime](https://github.com/simulacra-inc/chibi-runtime) (WASM
   chibi-tts + chibi-yomi, `mio` voice). The lines in `player/narration-script.ts` are built from
   the live recap data (meals, rank, bills organized, peak month, top place visits, companions,
   calendar days, royal rank/title and persona). Each clip is fitted to its scene window (tempo
   adjustment, then a safe trim), encoded to WAV on-device and scheduled by `player/Narration.tsx`.
   No narration files are stored in the repo. Model files come from chibi-runtime's pinned Hugging
   Face revision and are cached in Cache Storage by the runtime (set `VITE_CHIBI_MODELS_BASE` to
   self-host the same `chibi-tts/…` + `chibi-yomi/…` layout). If the browser cannot run WASM SIMD or
   loading fails, the recap still plays with the upbeat **124 BPM** soundtrack
   (`/recap-2026/soundtrack.mp3`) only.

The popup closes on `Esc`, backdrop click or the close button, unmounts the React root (stopping
playback) and restores body scrolling.

## Files

| Path                                        | Purpose                                                         |
| ------------------------------------------- | --------------------------------------------------------------- |
| `config.ts`                                 | Year, cutoff date, soundtrack URL                               |
| `compute.ts`                                | Browser-side recap statistics from `AppState`                   |
| `types.ts`                                  | Zod schema / `RecapData` types                                  |
| `Recap2026Launcher.svelte`                  | Floating/inline buttons, accessible overlay, lazy mount/unmount |
| `player/entry.tsx`                          | React root entry (`mountRecap`)                                 |
| `player/RecapExperience.tsx`                | Orientation switch, fitted `<Player>`, narration load state     |
| `player/narration-script.ts`                | Builds personalised Japanese lines from `RecapData`             |
| `player/narration-client.ts`                | chibi-runtime WASM synthesis, tempo fitting, on-device WAVs     |
| `player/Narration.tsx`                      | Schedules generated clips at scene starts                       |
| `player/desktop/`                           | Landscape composition, scenes, shared components/theme/motion   |
| `player/mobile/`                            | Portrait 9:16 composition and mobile scenes                     |
| `../../../static/recap-2026/soundtrack.mp3` | Upbeat 124 BPM soundtrack (~0.9 MB, 128 kbps)                   |

Only small hooks live outside this folder:

- `src/routes/[[section]]/+page.svelte` mounts the floating launcher and passes `groupName` to
  `Overview`.
- `src/lib/components/views/Overview.svelte` renders the inline launcher in the page heading.
- Plus dependency entries in `package.json`, `"jsx": "react-jsx"` in `tsconfig.json`, and the
  static soundtrack file. `recap-2026/` remains the independent CLI/server-render project.

## Notes

- **Cutoff:** computed by `getRecapCutoffDate()` in `config.ts` as `min(today in Vietnam, 31 December
of RECAP_YEAR)`. Pass `cutoffDate` / `now` to `buildRecap()` to override it.
- **Remotion licensing:** this app embeds Remotion Player. See <https://remotion.dev/license>.
- **Narration / music regeneration:** narration is generated live in the browser using
  `chibi-runtime`; edit `player/narration-script.ts` to change wording. The upbeat soundtrack
  generator lives in `recap-2026/scripts/make-soundtrack.mjs`; see `recap-2026/README.md`.
- **Removing after the season:** delete `src/lib/recap-2026/`, `static/recap-2026/`, the two
  integration lines in `Overview.svelte` / `+page.svelte`, and the Remotion/React dependencies from
  `package.json` (the CLI `recap-2026/` folder can be removed independently).
