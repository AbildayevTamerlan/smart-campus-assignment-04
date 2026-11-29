# Smart Campus Room Availability Checker

A small React + TypeScript + Vite + Tailwind prototype. You choose how many people are coming and what equipment you need. The page lists only the matching rooms. You pick one, enter the current time and a start and end time, and the page says **Available** or **Unavailable**, with the reason.

All data is fictional and lives in the browser. There is no login, backend, database, external API or payment.

Started as a Bolt.new export (commit `d809e10`). It was then refactored, extended with a room catalog and filters, and covered by tests (see [Commit history](#commit-history)).

## Rules

| ID | Rule |
|---|---|
| AC1 | Times are integer minutes after midnight, `0 <= start < end <= 1440`, and start must be strictly after now |
| AC2 | Maximum duration is 120 minutes (120 is allowed, 121 is not) |
| AC3 | A blocked room rejects every request |
| AC4 | No overlap with existing bookings; touching at an endpoint (e.g. 600–660 and 660–720) is not an overlap |
| AC5 | Clear Available / Unavailable result; existing bookings are never modified |
| AC6 | Understandable validation messages; layout works on a narrow screen |
| F1 | Room capacity must be at least the number of attendees |
| F2 | Room must have **all** selected equipment |
| F3 | A blocked room is never reported as available (it stays in the list with a "Blocked" badge) |
| F4 | A clear empty state when no rooms match |
| F5 | Switching rooms refreshes the result and uses that room's own bookings |

## Requirements

- **Node.js 18.18 or newer** (ESLint 9 needs ≥ 18.18; Vite 5 and Vitest 2 need `^18 || >=20`). Tested with Node 22.23.5 and npm 10.9.9 locally; CI uses Node 22.
- npm (comes with Node).

## Setup and commands

```sh
npm ci              # install exact dependency versions from package-lock.json
npm run dev         # start the dev server (http://localhost:5173)
npm test            # run all 171 tests once (Vitest + jsdom)
npm run build       # production build into dist/
npm run preview     # serve the production build
npm run typecheck   # TypeScript check of src/, tests/ and the Vite/Vitest configs (three tsc passes)
npm run lint        # ESLint
npm run check       # the full gate: test, typecheck, lint, build (stops at the first failure)
```

Run `npm run check` before every commit; it must exit 0.

## CI and agent rules

- **CI:** [.github/workflows/check.yml](.github/workflows/check.yml) runs `npm ci` and `npm run check` on every push.
- **AGENTS.md:** [AGENTS.md](AGENTS.md) holds the rules for AI coding agents: architecture, safe commands, coding conventions, the acceptance criteria AC1–AC5, forbidden actions and the review gates a change must pass before it is accepted.

## Project structure

```
src/
  main.tsx                  React entry point
  App.tsx                   State and wiring only: filters, selected room, times, result
  data/
    rooms.ts                Room type, EQUIPMENT list, 5 fictional rooms (1 blocked)
  domain/                   Pure TypeScript, no React
    time.ts                 toHHMM / fromHHMM, MINUTES_PER_DAY, MAX_BOOKING_MINUTES
    availability.ts         validateTimes + checkAvailability: integer minutes, time window, duration, blocked,
                            invalid booking data (fails closed), overlap (AC1–AC5, F3)
    roomFilter.ts           parseAttendees, hasCapacity (F1), hasAllEquipment (F2), filterRooms
  components/               Presentation only
    AppHeader, RoomFilters, RoomList, TimeField, TimeReadout, ValidationWarnings,
    CheckActions, ResultCard, BookingsPanel, BookingTimeline, BookingList, RulesPanel
tests/
  setup.ts                  jest-dom matchers, cleanup
  unit/                     availability (49), roomFilter (24), rooms (10: catalog data is valid), time (10)
  ui/                       App.regression (33: written against the original), features (21: F1–F5, end-to-end),
                            ruleDisplay (9: rule texts, duration chip, timeline overlay),
                            a6-common (8: TC1–TC8, the cases shared with the Power Apps version),
                            timeFieldErrors (7: invalid time fields marked and linked to their warnings)
test-results/               Saved test output: baseline, after-refactor, final, a5-baseline, a5-final, a6-*
.github/workflows/check.yml CI: npm ci + npm run check on every push
AGENTS.md                   Rules for AI coding agents
docs/                       Evaluation, diagrams, screenshots (A4/A5 and A6), screenshot scripts
```

"Is this room free at this time?" (`availability.ts`) and "Does this room fit my needs?" (`roomFilter.ts`) are deliberately separate modules.

## Documentation and results

- [docs/EVALUATION.md](docs/EVALUATION.md): before/after module diagrams, design decisions, the quality comparison with how each value was measured, limitations
- [docs/diagrams/](docs/diagrams/): Mermaid sources and PNGs
- [docs/screenshots/](docs/screenshots/): the app in six states, including 390 px mobile width
- [docs/measurements.txt](docs/measurements.txt): raw output of the commands behind the comparison
- [test-results/baseline.txt](test-results/baseline.txt): 30/30, regression tests on the **original** code
- [test-results/after-refactor.txt](test-results/after-refactor.txt): 33/33, after refactoring and the stale-result fix
- [test-results/final.txt](test-results/final.txt): 113/113, Assignment 4 final suite (59 unit + 54 UI)
- [test-results/a5-baseline.txt](test-results/a5-baseline.txt): 113/113, all four checks at tag `a5-baseline` (`534eeca`)
- [test-results/a5-final.txt](test-results/a5-final.txt): 137/137 (74 unit + 63 UI), all four checks and `npm run check` after the Assignment 5 fixes

### Assignment 6: code-based vs low-code comparison

The same feature (room availability check) was also built in Power Apps. Eight common test cases, TC1–TC8, were run on both versions through the UI.

- [tests/ui/a6-common.test.tsx](tests/ui/a6-common.test.tsx): TC1–TC8 as automated UI tests
- [docs/scripts/a6-screenshots.cjs](docs/scripts/a6-screenshots.cjs): runs TC1–TC8 in headless Chrome and saves the screenshots
- [docs/a6-screenshots/](docs/a6-screenshots/): one screenshot per test case (TC8: one per step a–d)
- [test-results/a6-common.txt](test-results/a6-common.txt): 8/8 (jsdom); [test-results/a6-browser.txt](test-results/a6-browser.txt): 11/11 steps (headless Chrome); [test-results/a6-check.txt](test-results/a6-check.txt): 145/145, `npm run check` before the fixes
- [test-results/a6-fix-c1.txt](test-results/a6-fix-c1.txt): fix C1, new tests failing before, TC1–TC8 unchanged, 162/162 after
- [test-results/a6-fix-c9.txt](test-results/a6-fix-c9.txt): fix C9, new tests failing before, TC1–TC8 unchanged, 171/171 after

Two findings from the A6 code review were fixed, each test-first:

- **C1:** a booking with invalid times (reversed, empty, fractional, NaN or outside 0–1440) never overlapped, so the slot was reported Available. The check now fails closed with "Booking data invalid".
- **C9:** time-field errors were visual only. An invalid time field now has `aria-invalid`, is described by its warning, and the warnings sit in a polite live region.

## Known limitations

- The page can't enter an end time of 24:00 (1440). The rules accept it, but `<input type="time">` stops at 23:59; in Chrome, typing 2400 silently becomes 23:00.
- `npm audit` reports 25 advisories in the dev-only tooling, 2 of them critical (`vitest` 2.1.9); the shipped app has none (`npm audit --omit=dev`).
- At 390 px the timeline's hour labels overlap.
- "Now" is not range-checked in the domain functions, and `toHHMM` wraps out-of-range values (e.g. 1500 → "01:00"). The page can't produce such values.
- The duration warning hard-codes "(2 hours)" next to `MAX_BOOKING_MINUTES`.
- "Now" is typed by the user, so the "start after now" rule can be bypassed. Fine for a prototype, not for real bookings.

The full list is in [docs/EVALUATION.md](docs/EVALUATION.md#remaining-limitations).

## Commit history

| Commit | Step |
|---|---|
| `d809e10` | Original Bolt.new export |
| `3f5b819` | UI regression tests on the untouched original (30/30) |
| `263c2b8` | Pure time/booking logic moved to `src/domain/` |
| `a77bd21` | One validation function for warnings and result |
| `273f13b` | Fix: editing a time clears the stale result |
| `f7ed8ec` | Page split into components |
| `2cdb696` | Room catalog, filters F1–F5, per-room blocked |
| `1688fc5` | Housekeeping: Supabase removed, labels linked, title |
| `1543f39` | Full test suite (113/113) |
| `31e3237` | Evaluation docs |
| `d7a9678` | AGENTS.md: rules for AI coding agents |
| `d14c05a` | Shared AC1/AC2 rule helpers for validation and the UI |
| `a92c3f0` | Check output at `a5-baseline` |
| `eabf370` | Fix: reject non-integer minutes (AC1) |
| `748253b` | Typecheck covers tests, `npm run check`, CI workflow |
| `9ff3f69` | Check output after the fixes (137/137) |
| `2bcbf1d` | A6: TC1–TC8 as UI tests, headless-browser screenshots (145/145) |
| `18e39b5` | A6 fix C1: reject invalid booking data (162/162) |
| `5486fc4` | A6 fix C9: invalid time fields marked, linked and announced (171/171) |
| *(this commit)* | A6: README and AGENTS.md updated |
