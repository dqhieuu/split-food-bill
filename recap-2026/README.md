# Chia tiền ăn · Năm 2026 có gì?

A standalone [Remotion](https://www.remotion.dev/) project that renders a ~58-second, 1080p
year-in-review video for one member of a **Chia tiền ăn** group. It is modelled after
[remotion-dev/github-unwrapped](https://github.com/remotion-dev/github-unwrapped), rebuilt for the
bills, meals, companions, spending calendar and royal leaderboard of this app.

> **In-app playback:** the site also ships an on-device version (landscape + 9:16 portrait, Remotion
> Player) inside `src/lib/recap-2026/`. See `src/lib/recap-2026/README.md`. This folder remains the
> independent CLI/offline renderer.

Everything lives in this folder. It does not import from the main application and the main
application does not import from it, so the whole `recap-2026/` directory can be deleted after the
2026 season.

## Quick start

```powershell
cd recap-2026
npm install

# 1. Compute stats for a member from the local PostgreSQL snapshot (cutoff: min(today, 31/12/2026))
npm run data -- --member "Dạ"

# 2. Render the MP4 (also synthesises the original soundtrack)
npm run render
```

Output: `recap-2026/out/recap-2026.mp4` (H.264, 1920×1080, 30 fps, 57.9 s with audio).

Other useful commands:

| Command                                 | What it does                                                     |
| --------------------------------------- | ---------------------------------------------------------------- |
| `npm run data -- --list`                | Prints active members and their yearly stats so you can pick one |
| `npm run studio`                        | Opens Remotion Studio for live preview / tweaking                |
| `npm run poster`                        | Renders `out/poster.png` at frame 120                            |
| `node scripts/dev-stills.mjs [frames…]` | Bundles once and renders review stills into `out/stills/`        |
| `npm run typecheck`                     | Type-checks the Remotion project                                 |
| `npm run build`                         | `npm run data` followed by `npm run render`                      |

## Data source and cutoff

`scripts/build-recap.mjs` supports two sources:

- **Local PostgreSQL (default)** — reads `groups/<group>/members`, `bills`, `ledger` and
  `settlements` documents from `app_data.documents`. Default URL:
  `postgresql://postgres:postgres@127.0.0.1:5433/split_food_bill_dev`
  (or `SUPABASE_DATABASE_URL`). This is the same local snapshot used by `pnpm restore:local`.
- **Backup JSON** — pass `--backup "C:\path\to\bill-splitting-backup.json"` with a file exported
  from the app (**Dữ liệu & lưu trữ → Tải bản sao JSON**). The app backup does not store the group
  name, so pass `--group-name "Tên nhóm"` if you want it on screen.

The recap window is **1 January of `--year` through the end of `--cutoff`, inclusive, in
`Asia/Ho_Chi_Minh`**. `--year` defaults to `2026`; `--cutoff` defaults to
**min(today, 31 December of `--year`)** in Vietnam time (so it updates daily during the year and
freezes at year end). Pass `--cutoff yyyy-mm-dd` to pin a specific day.

- Bill shares use the same rule as the app (`individualAllocations`): stored line amounts are
  authoritative, with equal split fallback only when lines do not add up to the bill total.
- Bills after the cutoff and undone bills (`undoneAt`) are ignored.
- Ledger entries after the cutoff are ignored; entries cancelled by a reversal are excluded from
  payment counts, while reversals still cancel out in the net-balance calculation.
- The year-end royal rank/net balance includes all ledger history up to the cutoff, matching the
  app's leaderboard logic (`courtRanking`).

Options:

```text
--member <name|discord id>   Member to build the recap for (default: active admin with most bills)
--group <id>                 Group document id in the local database (default: local)
--year <yyyy>                Recap year (default: 2026)
--cutoff <yyyy-mm-dd>        Last included local day (default: min(today, 31/12 of --year))
--db <url>                   PostgreSQL connection string (overrides env/default)
--backup <file>              Read a backup JSON instead of PostgreSQL
--group-name <name>          Group name when using --backup
--out <file>                 Also save a standalone JSON copy to this path
--list                       Print member stats alongside the recap build
```

The script bundles the data into `src/data/recap.json` (used as default props by Remotion Studio and
`npm run render`). Pass `--out <file>` if you also want a standalone JSON copy. The in-app version
(`src/lib/recap-2026/`) does not read this JSON — it computes the same stats live from `appState`.

## What the video shows

| #   | Scene           | Content                                                                                                             |
| --- | --------------- | ------------------------------------------------------------------------------------------------------------------- |
| —   | Opening         | Member name, group, date range and cutoff date                                                                      |
| 01  | Meals           | Meals joined, one plate per meal, rank among members                                                                |
| 02  | Spending        | Your share of all bills, average per meal, bills you organized and total advanced                                   |
| 03  | Monthly         | 12-month spending bars for the year, peak month highlighted                                                         |
| 04  | Dishes & places | Top 3 dishes (line descriptions) and top returning places (text after “ở”/“tại”)                                    |
| 05  | Companions      | Top 3 people you shared the most bills with, plus an orbit diagram                                                  |
| 06  | Calendar        | 2026 day-by-day heatmap, active days, longest streak, favourite weekday, peak day and most expensive personal share |
| 07  | Royal standings | Year-end leaderboard title, podium, net balance and QR transfer count/total                                         |
| 08  | Persona         | Deterministic food persona derived from organizing/meal/spending stats                                              |
| 09  | End card        | Summary tiles and a look ahead to 2027                                                                              |

## Customisation and notes

- **Data**: rebuild after changing anything with `npm run data -- --member "…"`.
- **Text/copy**: all Vietnamese copy lives in `src/scenes/*.tsx` and `choosePersona()` in
  `scripts/build-recap.mjs`.
- **Theme**: shared colours and font stacks are in `src/theme.ts` (matches the app's brand green,
  paper background and gold accents, with Playfair Display + Inter loaded locally through
  `@fontsource-variable`).
- **Timeline**: scene lengths and overlap live in `src/timeline.ts`; per-scene choreography lives in
  the scene files.
- **Audio**: `scripts/make-soundtrack.mjs` synthesises an original upbeat 57.9 s stereo WAV
  (124 BPM, four-on-the-floor drums, claps, bouncy bass and a plucky hook) into
  `public/soundtrack.wav`. No third-party audio or samples are used; the audio from
  github-unwrapped is **not** copied. The in-app soundtrack is the 128 kbps MP3 at
  `static/recap-2026/soundtrack.mp3`.
- **Narrator**: Japanese narration for every scene is generated with
  [chibi-tts](https://github.com/simulacra-inc/chibi-tts) (`mio` voice, speed 1.08). Lines live in
  `scripts/narration.json`; `npm run narration -- --chibi-dir <chibi-tts clone> --model <checkpoint>
--yomi <chibi-yomi checkpoint> --yomi-words <words.tsv>` (also configurable through
  `CHIBI_TTS_DIR`, `CHIBI_TTS_MODEL`, `CHIBI_TTS_YOMI`, `CHIBI_TTS_WORDS`) runs `uv run chibi-tts
speak`, encodes each clip with ffmpeg and writes `public/voice/*.mp3` plus
  `../static/recap-2026/voice/*.mp3`. `Recap.tsx` plays the clips at each scene's start frame and
  lowers the music under them.
- **Avatars** are drawn from member initials and the app's chart palette; no external Discord
  images are fetched during render.
- **Isolation**: only files under `recap-2026/` are added. `node_modules/`, `out/`,
  `public/soundtrack.wav` are git-ignored inside this folder. To remove the event after 2026,
  delete `recap-2026/`.

## Credits

- Structure and concept inspired by [remotion-dev/github-unwrapped](https://github.com/remotion-dev/github-unwrapped)
  (MIT). This folder is a fresh, much smaller Remotion implementation tailored to Chia tiền ăn and
  shares no assets, audio or upstream code with it.
- Built with [Remotion](https://www.remotion.dev/). Check Remotion's licence terms for company use.
