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
5. The recap plays immediately with **Remotion Player**, the upbeat **124 BPM** soundtrack
   (`/recap-2026/soundtrack.mp3`) and Japanese narration on every scene (`/recap-2026/voice/*.mp3`).
   The narrator clips are generated with [chibi-tts](https://github.com/simulacra-inc/chibi-tts)
   (`mio` voice, scene-generic lines so they fit every member's live stats) and scheduled by
   `player/Narration.tsx` at each scene's start.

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
| `player/RecapExperience.tsx`                | Orientation switch, fitted `<Player>`, music/narration mix      |
| `player/Narration.tsx`                      | Schedules the ten chibi-tts Japanese clips at scene starts      |
| `player/desktop/`                           | Landscape composition, scenes, shared components/theme/motion   |
| `player/mobile/`                            | Portrait 9:16 composition and mobile scenes                     |
| `../../../static/recap-2026/soundtrack.mp3` | Upbeat 124 BPM soundtrack (~0.9 MB, 128 kbps)                   |
| `../../../static/recap-2026/voice/*.mp3`    | chibi-tts Japanese narration, one clip per scene                |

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
- **Narration / music regeneration:** the generator scripts live in `recap-2026/scripts/`
  (`make-narration.mjs`, `make-soundtrack.mjs`); see `recap-2026/README.md`.
- **Removing after the season:** delete `src/lib/recap-2026/`, `static/recap-2026/`, the two
  integration lines in `Overview.svelte` / `+page.svelte`, and the Remotion/React dependencies from
  `package.json` (the CLI `recap-2026/` folder can be removed independently).
