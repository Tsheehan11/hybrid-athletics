# Hybrid Athletics

**Try it:** [tsheehan11.github.io/hybrid-athletics](https://tsheehan11.github.io/hybrid-athletics/)

A phone-first training tracker for people who do more than one kind of training, with a pixel pet that grows as you train. Bodyweight work at home, gym sessions and up to ten sports (climbing, running, cycling, swimming, field, court, racket, hockey, martial arts, skiing) share one fatigue model, so a hard climbing day changes what it suggests in the gym the next day, and the reverse.

It started as *Cali & Climb Log*, a single-file calisthenics + climbing log. Version 2 is a rebuild: a typed React app with a local-first database, row-level sync and a Tamagotchi-style pet.

- [What it does](#what-it-does)
- [How it's built](#how-its-built)
- [Data and sync](#data-and-sync)
- [Moving from v1](#moving-from-v1)
- [How suggestions work](#how-suggestions-work)
- [The pet](#the-pet)
- [Running it](#running-it)
- [Roadmap](#roadmap)

---

## What it does

**Today.** Your pet (mood, energy, XP), the suggested workout with a reason ("Pull is still tired from yesterday's climb"), a verdict for each sport ("Go", "Easy", "Rest"), and a short list of daily quests: a few simple stretches picked from your profile (wrist circles, deep squat, and a shoulder stretch for climbers or a hip flexor stretch otherwise, plus a calf stretch for leg sports and two longer stretches for the mobility goal), then any dailies you added yourself. The swap button on a stretch replaces it with another from the stretch list (`STRETCHES` in `engine/quests.ts`); the swapped list is kept in settings (`dailyStretches`) and can be put back to the suggested one. Held stretches have a timer (ported from v1's checklist timer) that counts down each side and round, beeps between holds and ticks the stretch off when it finishes (beeps play through an `<audio>` element, `ui/sound.ts`, so iPhone home-screen apps keep them on silent mode; Web Audio is the fallback); every stretch has a how-to sheet from the library guides. Workouts and sport sessions are not quests because they earn XP on their own. Ticking quests and finishing workouts feeds the pet.

**Workouts.** Routines you can reorder by dragging. Each routine is a list of exercises with sets, rep or time range and rest. Add exercises from a search sheet, swap one for another, remove, or drag to reorder. Edits save as you go.

**Live workout.** Hevy-style set rows: previous numbers from last time, weight and reps (or seconds), and a tick. Ticking an empty set fills in last time's numbers. Ticking starts a rest timer (−15 / +15 / skip, with a beep and vibration). Swap an exercise mid-workout and the sets you've logged stay. Targets rise automatically when you outgrow them.

**Exercise search.** 362 exercises with how-to guides and easier/harder versions, plus your own. Search ranks exact and prefix matches first, and with no search text it shows what you actually do. Filter by equipment, muscle group, recent or custom. Creating a custom exercise is one tap from any search.

**History.** This week at a glance, then every workout and sport session by week. Log a sport session with minutes, grade or distance, effort and notes.

**Pet.** Evolution stage and level, mood and energy, a stat bar per muscle group (7 or 30 days) with a lifetime level each, and tank backgrounds you unlock with streaks and workout counts.

**Setup.** Sports and experience with each, whether to get better at each sport or train around it, home, gym or both, equipment, training experience, workouts a week and minutes per session. It builds starting routines from the template library.

**Themes.** Ocean (light) and Dark Ocean, or follow the system.

---

## How it's built

| | |
| --- | --- |
| UI | React 19, TypeScript, Vite. Hash routes, so GitHub Pages serves every screen from one page |
| Drag to reorder | dnd-kit (mouse, touch long-press, keyboard) |
| Local store | IndexedDB through Dexie. Every change saves here first, so logging never waits on the network |
| Sync | Supabase Postgres, one table per kind of record, row-level security (`supabase/schema-v2.sql`) |
| Offline | PWA via vite-plugin-pwa: installs to the home screen and opens offline; checks for a new deploy each time it comes to the front and hourly, then reloads into it. Asks for persistent storage at start-up so the browser doesn't clear IndexedDB |
| Tests | Vitest, with fake-indexeddb for the data layer |

```
src/
  types.ts            data shapes (everything is plain JSON rows)
  data/               exercise library, templates, guides, sports (library.json is generated)
  engine/             pure functions, no database: load + fatigue, suggestions, sport verdicts,
                      progression + timing, starting routines, quests, pet
  db/                 Dexie schema and every write (repo.ts stamps rows for sync)
  sync/               Supabase auth and push/pull
  legacy/             v1 importer (backup file, old localStorage, old docs table)
  ui/                 screens and shared parts
scripts/
  build-library.mjs   builds src/data/library.json from scripts/legacy/legacy-data.json
  legacy/             the one-off extraction from the v1 app.js
```

The engine only reads a `History` index built from the rows, so it is easy to test and has no hidden state: correcting a log corrects everything derived from it, the pet included.

---

## Data and sync

Tables (local and server use the same names): `routines`, `exercises` (custom only), `sessions`, `sets`, `sport_sessions`, `days` (quest ticks), `meta` (profile and settings).

Every row carries `id`, `updatedAt` (ms) and `deleted` (soft delete). Local rows also carry `dirty` while a change hasn't reached the server.

**Sync** runs on open, after changes (2.5 s debounce), when the app comes back to the foreground and when the connection returns:

1. push every dirty row (upsert by `user_id, id`), and clear the flag only if the row wasn't changed again meanwhile. Optional fields a row doesn't have take the column's default, and fractional reps, seconds or session minutes are rounded to fit their whole-number columns;
2. pull rows with `updated_at` newer than the last pull, per table;
3. on conflict, the copy with the later `updatedAt` wins, per row.

`sets` are real rows (`session_id`, `entry_id`, `idx`, `weight`, `reps`, `seconds`, `done`), so training data can be queried across sessions.

**Backup** (Settings → Your data) downloads `{ app: "hybrid-athletics", v: 2, routines, exercises, sessions, sets, sport_sessions, days, meta }`. Restoring merges by row, newest copy wins.

---

## Moving from v1

Old data comes across three ways, and importing twice never duplicates anything (ids are deterministic, e.g. `v1-2026-11-02-home`):

- **Same browser:** on first open, the app reads the old `cali-climb-log-v1` localStorage blob. It reads it and never changes or removes it.
- **Old account:** on first sign-in it reads the v1 `docs` table once. That table is left alone as a backup.
- **Backup file:** Settings → Restore or import takes a v1 backup (`{ app: "hybrid-athletics", v: 1, program, months }`).

The importer (`src/legacy/importV1.ts`) turns:
- program templates into routines;
- each day's home sets (`ex`/`mx`) and gym lifts (`gym`) into sessions and set rows;
- each day's main sport, plus anything in `also`/`sx`, into sport sessions;
- the checklist into the stretch quest;
- the profile into the v2 profile. With no profile, it uses the sports you actually logged.

Exercise names match the library where they can; anything else becomes a custom exercise.

---

## How suggestions work

The engine is a port of v1's, in its "flow" mode (no fixed weekdays). Each routine has a **kind** (strength, skill, conditioning, light, recovery) and a **load** on push, pull, legs, core, grip, fingers and wrists. Each sport has a load too; climbing is pull 2, fingers 2, grip 1, core 1, wrists 1.

**Daily load** sums each session's load, scaled by effort (easy ×0.6, normal ×1, hard ×1.3).

**Fatigue** on group *g* for day *d* is `load(d−1)[g] + 0.5 · load(d−2)[g]`.

**Score** (lowest wins):

```
score(r) = gymMul · ( Σg F[g]·r.load[g]  +  overlap(r.load, tomorrowSportLoad)/gymMul )
         − min(daysSinceDone, 8)          // rotation
         + kindBase                       // strength 0, skill/cond 1, light 4, recovery 6
         + context                        // tired: recovery −9, light −4, strength +3; behind: recovery +4
         + 10 if done yesterday
         − 1.5 · preference[r]            // learned from taking or swapping suggestions, −1..1
         − sportPriority                  // sport-specific work not done enough this week
```

with `gymMul = 1.5` for gym routines.
- **Tired** means 3+ hard days in a row, 6+ active days, or the weekly target already met.
- **Behind** means two or more workouts short of the weekly target, with recent history.
- **Tomorrow's sport** is predicted from your usual gap between sessions (60 days of logs), blended toward the frequency you set until there are 4 gaps.

**Progression.** Hitting the top of the range on every set in 2 sessions running (3 when a harder version exists) raises the range by about 15%. An average below the bottom twice running lowers it. Hitting the top twice suggests the harder version.

**Suggestion log.** The first time Today opens each day, the app saves that day's suggestion to a device-only table, `suggestion_log` (Dexie version 2): the home and gym picks with their scores, every home routine's score in order, tired and behind, and each sport's verdict. The first workout started that day is added as the outcome: the home pick, the gym pick, another routine, or an empty workout. It is never synced and not in backups, and "Delete data on this device" in Settings clears it. The code is `engine/suggestLog.ts` and `logSuggestion` in `db/repo.ts`.

**Safety rules are hard-coded and never learned:**
- No max hangs under a year of climbing. Gym days get a bodyweight edge hang instead, and home days get feet-on hangs if there's a hangboard.
- No climbing the day after a climb, unless you've climbed 1–3+ years, and then only easy.
- A day off after other hard sports, and an easy session after a heavy day on the same muscles.
- Beginners get one set fewer.

Templates follow a review of the strength and conditioning literature for each sport:
- **Climbing:** antagonist and shoulder work to train around it.
- **Running:** heavy strength plus plyometrics for running economy.
- **Field sports:** Nordic curls and Copenhagen adductions.
- **Swimming and racket sports:** rotator cuff work.

---

## The pet

Everything is derived from the logs; nothing extra is stored.

| | |
| --- | --- |
| XP | 40 per workout + 2 per set (up to 30 sets), 40 per sport session, 10 per daily quest |
| Level | `floor(1 + √(XP / 40))` |
| Stages | Egg (1), Sprout (3), Junior (7), Adult (12), Elder (20) |
| Mood | Starts at 100, drops 15 a day after a day off (never below 10), +5 per quest today |
| Energy | 100 − 9 × total fatigue, so it dips after hard days |
| Stats | Load per muscle group over 7 or 30 days, plus a lifetime level per group |
| Tanks | Backgrounds unlocked by best streak, workout count and level |

**Sprites:** drop `stage-1.png` … `stage-5.png` into `public/sprites/` (see the README there). Until then every stage shows `placeholder.png`.

---

## Running it

```
npm install
npm run dev        # http://localhost:5173/hybrid-athletics/
npm test           # engine, importer, data layer, sync mapping
npm run build      # type-check + production build into dist/
```

**Deploying.** `.github/workflows/deploy.yml` tests and builds every PR, and deploys `main` to GitHub Pages. In the repo, set Settings → Pages → Source to **GitHub Actions** (the old "deploy from branch" setting would serve the unbuilt source).

**Accounts and sync.** `src/config.ts` holds the Supabase URL and publishable key (both are meant to be public; row-level security keeps rows private). Run `supabase/schema-v2.sql` once in the Supabase SQL editor to create the v2 tables. Leave the config empty and the app keeps everything on the device.

**Rebuilding the library:** `npm run library` regenerates `src/data/library.json` from `scripts/legacy/legacy-data.json`.

---

## Roadmap

Ported from v1 now: fatigue, scoring, sport verdicts and safety rules, rising targets, preference learning, starting routines, sport add-ons, guides and version ladders.

Not yet back from v1:
- per-group recovery multipliers (the ridge regression);
- set-week mode with weekday habits;
- learned pace for time estimates (the function exists, not yet wired in);
- the replay harness.

The AI workout helper is gone for now, rather than a button that only half-worked.

Next:
- [ ] Recovery multipliers and pace learning back on, behind the same `History` interface
- [x] Log every suggestion (context, candidates, scores, outcome) so changes to the engine can be measured (device only for now; see below)
- [ ] Server-side AI adjust (Claude API behind a Supabase function), if it earns its place
- [ ] Sprite sheets with idle, happy and tired frames per stage
- [ ] Split the library's guides out of the main bundle (load on demand)
- [ ] Phase 2 from the v1 roadmap: opt-in pooled learning with cohort priors

## License

[MIT](LICENSE). Use it, fork it, build on it.
