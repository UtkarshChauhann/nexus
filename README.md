# NEXUS

V1 includes mission planning, XP/streaks, placement targets, background Focus,
explicit distraction capture, Parking Lot, recovery, daily/weekly reviews,
heatmap/analytics and configurable defaults. Focus Shield is optional; its real
Chrome website blocking remains unreliable and deferred.

Personal Mission Control: a premium, local-first placement preparation workspace for
a final-year B.Tech Computer Science student. The long-term question is simple:
**“What exactly should I study RIGHT NOW?”**

This repository implements **Phase 1, Checkpoint A — Foundation** and
**Checkpoint B — Persistent Daily Mission Engine**, and
**Checkpoint C — XP, Levels, Streaks & Placement Targets**. Phase 1 is complete.
**Phase 2, Checkpoint A — Focus Mode & Persistent Focus Sessions** adds an
immersive mission timer with conservative server-side duration accounting.
**Phase 2, Checkpoint B — Distraction Tracker & Parking Lot** adds quick capture
inside Focus and a small thought-management page.
**Phase 2, Checkpoint C — Save My Day & Daily Review** adds explicit recovery
previews, atomic mission replacement and a short persistent daily reflection.
**Focus Shield — a bounded Phase 2 extension** adds optional local Chrome/Edge
website blocking. Its real-browser blocking issue remains unresolved and is not
part of the analytics checkpoint.
**Phase 3, Checkpoint A — Consistency Heatmap & Weekly Analytics** adds read-only
views of persisted study activity. **Phase 3B — Weekly Planning & Weekly Review**
adds explicit pending-mission decisions and short weekly reflections.
**Phase 3C — Final V1 Stabilization** adds settings, consistent local backups,
safe manual restore guidance and focused readability/accessibility improvements.

## Product philosophy

- Prioritize actual study and execution over planning.
- Keep each day small: at most 3 Must-Do missions and 2 Optional missions.
- Record real progress; never fabricate productivity.
- Support recovery after difficult days and reward consistency.
- Keep the interface focused, fast, and uncluttered.
- Support configurable placement targets without coupling the architecture to IBM
  or any other company.

Daily mission limits are enforced on the server, including completed missions.
See [THREE-PHASES.md](THREE-PHASES.md) for the three-phase roadmap.

## Technical stack and dependencies

Next.js App Router, React Server Components, strict TypeScript, Tailwind CSS,
Prisma ORM 7 with SQLite and the `better-sqlite3` adapter, Lucide React, and ESLint.
No UI kit, authentication, remote backend, or global state library is included.
System fonts avoid network font requests and keep local startup self-contained.

Exact installed direct dependency versions are listed below.
The project `package-lock.json` fixes the complete dependency tree. `tsx` runs
the database connection smoke check; `dotenv` loads CLI environment configuration;
`server-only` prevents database imports from Client Components.

| Dependency | Version |
| --- | --- |
| `next`, `eslint-config-next` | 16.4.3 |
| `react`, `react-dom` | 19.3.1 |
| `typescript` | 6.0.3 |
| `tailwindcss`, `@tailwindcss/postcss` | 4.3.3 |
| `prisma`, `@prisma/client`, `@prisma/adapter-better-sqlite3` | 7.10.1 |
| `lucide-react` | 1.61.0 |
| `eslint` | 9.39.5 |
| `dotenv` | 18.0.9 |
| `server-only` | 0.0.1 |
| `tsx` | 4.23.15 |
| `zod` | 4.6.7 |
| `vitest` | 5.0.5 |
| `@types/node` | 22.20.5 |
| `@types/react`, `@types/react-dom` | 19.3.0 |
| `tldts` | 7.4.19 |
| `esbuild` | 0.28.2 |
| `@types/chrome` | 0.3.7 |

Focus Shield uses `tldts` for offline DNS/public-suffix validation, `esbuild` for
one small extension build, and Chrome types for strict extension checks. The
public suffix data is bundled; domain validation performs no network lookup.

ESLint 9.39.5 is the newest compatible release for Next.js's bundled React, import,
and accessibility plugins. npm reports its upstream end-of-support deprecation;
ESLint 10 currently creates peer-dependency conflicts with those plugins. No peer
overrides or forced installs are used. The SQLite driver's transitive
`prebuild-install` dependency also reports an upstream maintenance deprecation.
These are install-time notices, not application build warnings.

## Prerequisites

- Node.js 22.13 or newer within Node 22 LTS, or Node.js 24 LTS or newer.
- npm (validated locally with npm 10.9.3).
- Network access for the initial package installation and Prisma engine download.
- A writable local project directory. SQLite requires no separate database service.
- If a `better-sqlite3` prebuilt binary is unavailable for your Node/OS combination,
  its upstream native build may require Python and the platform C++ build tools.

Run all commands from the project root.

## Environment setup and installation

```powershell
Copy-Item .env.example .env
npm ci
npm run db:generate
npm run db:deploy
npm run db:check
npm run dev
```

Open <http://127.0.0.1:3000>. `/` redirects to `/today`.

The safe example configuration is:

```dotenv
DATABASE_URL="file:./prisma/nexus.db"
```

The development server binds to loopback, so the initial application stays on your
computer. `.env`, SQLite database/journal files, generated Prisma Client, build
outputs, and dependency directories are ignored by Git. Commit the schema,
configuration, lockfile, and tracked migrations, not your local database.
Environment variables already set in your terminal take precedence over `.env`;
avoid conflicting database values in `.env.local` or other machine-specific files.

## Database workflow

| Command | Purpose |
| --- | --- |
| `npm run db:generate` | Generate Prisma Client into `src/generated/prisma` |
| `npm run db:validate` | Validate Prisma schema and configuration |
| `npm run db:prepare` | Open/create the local SQLite file through the configured adapter; no schema or activity writes |
| `npm run db:deploy` | Apply committed migrations; also creates a fresh SQLite database |
| `npm run db:migrate -- --name descriptive_change` | Create and apply a tracked development migration after a schema edit |
| `npm run db:status` | Inspect migration status |
| `npm run db:check` | Query all eleven migrated tables through the actual server-only Prisma singleton; writes no data |
| `npm run xp:rewards -- path/to/rewards.json` | Validate and persist category rewards; no retroactive XP changes |

Prisma 7 places the connection URL in `prisma.config.ts`, not in the schema.
The `prisma-client` generator has an explicit output directory. Runtime queries use
`PrismaBetterSqlite3` and a development singleton in `src/lib/prisma.ts`. Prisma is
never imported by browser components. Generation runs explicitly because Prisma 7
does not implicitly generate the client during migrations. The production build
also generates it automatically.

`db:migrate` and `db:deploy` automatically run `db:prepare` first through npm
lifecycle scripts. This avoids an observed Prisma 7 native-engine failure when the
SQLite file does not yet exist on Windows. Preparation runs only `SELECT 1`; all
table/schema changes are still performed by tracked migrations. Prisma CLI paths
are normalized to an absolute path in configuration so that the CLI and runtime
adapter both resolve the example URL from the project root.

The original `AppSettings` table is preserved. Checkpoint B adds `Mission` through
`20261026171121_daily_missions`: a cuid ID, title, optional description/notes,
category, study-date key, priority, status, estimated/actual minutes, completion
timestamp, creation/update timestamps, and a nullable soft-delete timestamp.
The composite `(dateKey, deletedAt, priority)` index supports day/week reads and
capacity checks. Priority, status, and category use stable Prisma enums.
Only reward configuration is initialized; no activity or target is seeded. There is no settings UI. `actualMinutes` remains null unless a
later explicitly-authorized feature records real duration; it is never copied
from the estimate. Progress totals and percentages are computed, not stored.

Checkpoint C adds `XpTransaction`, `PlacementTarget`, and `PlacementStage` through
`20261026180328_progression_and_targets`. It preserves existing mission fields,
timestamps, and AppSettings. Existing nondeleted completed missions receive one
auditable migration award using their category, study date, and completion instant.
Pending/deleted missions receive none. Replaying migrations cannot duplicate awards.
The SQLite partial unique index enforces one nonarchived active target; retain this
custom index and the XP sign checks in future migrations. Back up an existing file
before upgrading; this checkpoint does not reset it.

Checkpoint 2A adds `FocusSession`, acknowledged `FocusInterval` slices, and optional
`AppSettings.focusTemplate` in `20261028064605_focus_sessions`. It does not alter
existing missions, ledger entries, targets, stages, or reward settings. No focus
activity is seeded. Apply it with `npm run db:generate` then `npm run db:deploy`.

Checkpoint 2B adds `Distraction` and `ParkingLotItem` through
`20261028101945_distractions_and_parking_lot`. It only creates tables/indexes;
existing tables and their custom focus/XP constraints remain intact. No activity
or thoughts are seeded. Use `npm run db:generate`, `npm run db:deploy`, then
`npm run db:check` when upgrading. Keep a backup of your SQLite file first.

The connection smoke check reads all eleven tables to verify that the adapter and
migrations refer to the same database.
Do not replace migrations with `db push`. Do not reset or delete a populated
database during future upgrades; create a migration and back up the SQLite file.

## Local commands

```powershell
npm run dev           # Local development with hot reload (Webpack)
npm run lint          # ESLint; any warning fails the check
npm run typecheck     # Generate Next.js route types, then strict TypeScript
npm test              # Deterministic unit and temporary-SQLite integration tests
npm run test:watch    # Watch tests during development
npm run build         # Generate Prisma Client and create a production build
npm run start         # Serve the production build on loopback
```

Run `db:generate` before a standalone `typecheck` on a fresh checkout.
Stop a server with Ctrl+C before starting another on the same port.
The dev and production commands use Next.js's supported Webpack mode because
Turbopack's CSS worker failed to start on the validation machine. This choice does
not alter the App Router or the server-component architecture.

## Structure

```text
prisma.config.ts
prisma/
  schema.prisma
  migrations/
scripts/
  check-database.ts
  prepare-database.ts
  set-xp-rewards.ts
src/
  app/
    layout.tsx
    page.tsx
    globals.css
    icon.svg
    (dashboard)/
      layout.tsx
      today/page.tsx
      week/page.tsx
      targets/page.tsx
      parking-lot/page.tsx
      reviews/page.tsx
    (immersive)/focus/page.tsx
  components/
    layout/
      app-sidebar.tsx
      app-header.tsx
      mobile-navigation.tsx
    ui/
      button.tsx
      card.tsx
    missions/
      mission-card.tsx
      mission-form.tsx
      mission-section.tsx
      mission-progress.tsx
    progression/progression-panel.tsx
    targets/              # Target/stage dialogs, cards, active-target summary
    focus/                # Launcher, timer lifecycle, summary, mission start action
    distractions/         # Two-interaction picker with optional note
    parking-lot/          # Quick/page capture, editing, status and deletion controls
    recovery/             # Explicit preview, capacity and retained replacement history
    reviews/              # Short form and live persisted objective summary
  features/missions/
    mission-schemas.ts
    mission-service.ts
    mission-actions.ts
  features/progression/   # Validated rewards/policies, append-only accounting
  features/targets/       # Schemas, service, actions, optional starter template
  features/focus/         # Schemas, server state machine, bounded timer policy/actions
    capture-context.ts    # Validates paused-work state and current controller
  features/distractions/  # Validated event capture and derived session counts
  features/parking-lot/   # Thought validation, persistence, filters and actions
  features/recovery/      # Validated defaults, atomic activation, snapshot and actions
  features/reviews/       # Short review validation, upsert, persisted summaries/actions
  lib/
    dates.ts
    prisma.ts
    transactions.ts
  generated/prisma/      # Generated locally, ignored
tests/                   # Validation, dates, service/actions, temporary SQLite
vitest.config.ts
```

## Current capabilities

- Root redirect and request-rendered Today page.
- Obsidian Violet CSS variable palette with Tailwind utilities.
- Desktop sidebar, active Today link, branding, and local workspace indicator.
- Mobile navigation using a native `<details>` disclosure: Enter/Space or a tap
  opens and closes it. The expanded panel remains in document flow, without a modal,
  focus trap, overlay, or obstructive fixed sidebar.
- Today, Week, Focus, Placement Targets, Parking Lot, and Reviews navigation are enabled.
  Three future destinations remain disabled and marked Soon.
- Semantic landmarks, skip link, visible keyboard focus, touch-friendly controls,
  restrained transitions, and reduced-motion support.
- Create/edit mission dialogs with useful defaults, strict server validation,
  visible errors, retained inputs on failure, and pending submission protection.
- One-click completion, idempotent reopen/complete transitions, confirmed soft
  deletion, and explicit rescheduling. Completed missions remain visible.
- Must-Do/Optional sections, real completion counts, and Must-Do-only percentage.
  Empty or optional-only days show 0%; optional work does not dilute the percentage.
- Monday–Sunday Week view with previous/current/next controls, date selection,
  day summaries, and the same mission board for the selected day.
- Working empty-state Add Mission action. No fabricated statistics or records.
- Persisted XP awards/corrections, derived level progress, daily classifications,
  current/longest streaks, and small daily XP labels in Week.
- Generic placement targets, one active target, ordered editable assessment stages,
  progress and notes, confirmed archival, and an explicit optional IBM starter.
- Start Focus from a pending Today/Week mission, or today's small launcher list.
  Immersive work/break/work sessions persist across refresh, with explicit pause,
  resume, interval advancement, early ending, and a compact saved summary.
- Today's focus card shows only persisted work duration, allocated to the actual
  Kolkata calendar day; mission estimates and breaks never contribute.
- Focus distraction picker and quick thought input pause before opening and
  require explicit Resume afterward. Session summaries show persisted distraction
  count and the most common type, without charts or estimated interruption time.
- Parking Lot capture/editing, fixed categories, reviewed/unreviewed states,
  reversible archival, soft deletion, and simple status filters.
- Optional Focus Shield presets/custom domains, revocable extension pairing,
  authenticated local synchronization, leases and five-minute domain overrides.
  Real Chrome/Edge blocking still requires the manual verification below.
- Thirteen-week consistency heatmap with keyboard/touch day details, historical
  periods and XP intensity derived from the actual ledger.
- Weekly focus/mission/XP/distraction analytics, category distribution, finalized
  day summaries and explicit previous-week comparisons.
- Reusable card/button primitives and server-only database access.

## Dates and future data modeling

`src/lib/dates.ts` formats a supplied UTC instant with `Intl.DateTimeFormat` using
the IANA timezone `Asia/Kolkata`. It returns a local study-date key (`YYYY-MM-DD`)
and a readable date. The server captures the date once per request using
`connection()` to avoid a build-time date; there is no client clock that could
disagree during hydration. An open tab refreshes its date on the next server render
(for example, a reload), not automatically at midnight. No recurring scheduling is implemented.

Mission event timestamps represent UTC instants. `dateKey` is stored separately
as a calendar-valid study date; it is not a UTC timestamp. Week/date arithmetic
uses calendar keys without grouping by the UTC event date. Historical incomplete
missions stay on their original dates until explicitly rescheduled.
`AppSettings.studyTimezone` is retained; study-date policy remains explicitly Asia/Kolkata.

## Known limitations

The application intentionally has no predictive analytics, IBM sprint
generation, AI, authentication, cloud deployment, or external APIs.
There is no offline service worker or installable PWA: local-first means the app
and SQLite file run on your own machine. A local Node.js server is still required.

Disabled navigation destinations do not have routes yet. “SYSTEM ONLINE” identifies
the running shell; it is not a live database/network health monitor. UI accessibility
features are included, but comprehensive assistive-technology and device testing
remain later work. Deleted missions are retained in SQLite, but there is no trash
or restoration UI. Archived targets retain their stages but have no restoration UI.
There is no automated rollover, recurring scheduling, or weekly
mission generation. This is a single-user loopback application; authentication and
cloud/multi-user operation are outside this checkpoint.
The timer needs the local server to acknowledge time. An open timer, visible or
backgrounded, is not proof of attention: no activity surveillance is performed.
Browser throttling and OS suspension vary; uncertain gaps are deliberately excluded. There
are no sounds, browser notifications, offline recording, focus XP bonuses, or
dedicated focus-session history editor. A tab with regular acknowledgments
can still be unattended; V1 measures acknowledged timer activity, not cognition.

## Focus Mode: templates and lifecycle

Start Focus on a pending mission in Today or Week, or open `/focus`. The launcher
recommends the first pending Must-Do today; its selection stays limited to today's
pending missions (at most five). Empty days link to mission creation and Week.
There is no automatically generated backlog. An existing session for another
mission produces an explicit conflict and a link to that session.

Presets are **10/3/10**, **20/5/20** (initial default), **30/5/30**, and
**45/10/45** minutes. Custom work is 1–90 whole minutes and break is 1–30 minutes.
Starting from the launcher saves this simple template in AppSettings. Mission
card starts use the saved template. Each session snapshots its ordered three-part
plan and mission title/description; later settings or mission edits cannot change it.

The `/focus` route lives beside the dashboard route group and shares the root
theme. Active sessions have no sidebar, backlog, XP panel, or charts.

| State | Meaning and allowed next steps |
| --- | --- |
| PAUSED / NEW | Session created with no credited time; the timer document claims it and starts work, including when hidden |
| RUNNING | Server checkpoints acknowledge the current work or break interval; Pause or End are available |
| PAUSED | Explicit pause or recovery; Resume explicitly starts a new accounting run |
| READY | Current interval fully acknowledged; Start break / Start work 2 advances exactly once |
| COMPLETED | Final work interval fully acknowledged; terminal summary |
| ENDED_EARLY | Explicit early termination; legitimate partial work is retained |
| INTERRUPTED | Terminated from stale, navigation, refresh or a retained legacy background pause without resuming; partial work is retained |

No interval advances automatically. Finishing the final work interval completes
the focus session only. Mission status, `actualMinutes`, earned XP, levels, and
streak policies remain independent. Focus never grants XP in this checkpoint.

## Focus time accounting and recovery

- **Background focus is the default.** Switching tabs, opening VS Code/PDFs,
  losing window focus or minimizing the browser never requests Pause. Keep the
  Focus document and local NEXUS server running. The countdown uses the server's
  persisted checkpoint timestamp plus a browser wall-clock display prediction;
  it does not persist a client-decremented counter or client-reported duration.
  Visibility/focus/pageshow events reconcile immediately on return. Wall-clock
  prediction can jump if the system clock changes; only server validation credits time.
- A RUNNING timer requests a checkpoint every **15 seconds**, including when
  hidden. Browser scheduling can reduce this to approximately once per minute.
  The server
  computes elapsed milliseconds since its previous checkpoint, caps at the current
  interval's remaining duration, and atomically stores acknowledged slices and the
  current interval cursor. Work and break slices have distinct kinds.
- A gap over **120 seconds**, or a backwards server clock, earns **zero** for that
  gap and changes the session to PAUSED / STALE. There is no arbitrary shutdown,
  catch-up, or late-request credit. The displayed countdown is held after 120
  unconfirmed seconds. Normal Pause/End may acknowledge the final short bounded
  tail when their request arrives; late requests instead trigger stale recovery.
- Only WORK slices contribute to focused seconds, rounded down after summing
  milliseconds. Breaks, paused periods, and READY waiting periods count as zero.
  Slices crossing Asia/Kolkata midnight split between real study-date keys; moving
  the linked mission never moves recorded focus history.
- Pause is idempotent. Resume starts a new server checkpoint baseline. Every state
  request carries its controller identity and expected revision, so duplicate or
  delayed requests cannot credit twice or advance another interval accidentally.
- Refresh claims the same persisted session with a new document identity and
  pauses it. Its previously acknowledged work survives; the unacknowledged tail
  is discarded. Manual Resume is required. Reading/prefetching a route does not
  mutate the timer; recovery is an explicit client-triggered Server Action.
- Each document gets an ephemeral controller identity, not a storage-based lock.
  Opening a duplicate tab safely pauses and transfers control; the former tab
  cannot keep recording and is told to reload. SQLite write serialization plus
  the unique open slot enforce one open session globally. Terminal sessions free
  that slot and cannot be resumed.
- Visibility never implies loss of attention. A hidden tab continues work/break
  checkpoints. Explicit Pause, I Got Distracted and Park a Thought still pause
  through the same server transition. Returning never resumes an explicit pause.
  Today and Shield-configuration navigation wait for a confirmed pause; actual
  document `pagehide` makes a best-effort navigation/close pause. Browser unload
  delivery is best-effort; unexpected closure records no extra tail on recovery.
- Persistence errors remain visible and stop further acknowledgments from that
  view. Recover saved session reclaims the persisted state and requires Resume;
  the app never silently assumes a failed request succeeded.

### Background limits, sleep and extension independence

The two-minute bound replaces the old five-second heartbeat/twelve-second cutoff,
which was incompatible with ordinary laptop background study. Chrome documents
[once-per-minute intensive background timer scheduling](https://developer.chrome.com/blog/timer-throttling-in-chrome-88)
and that [frozen pages suspend tasks](https://developer.chrome.com/docs/web-platform/page-lifecycle-api).
Two minutes allows normal throttling plus scheduling/network slack; it is not a
promise that a frozen/discarded browser tab can run indefinitely.

After laptop sleep, tab freeze or disconnection exceeding that bound, the next
checkpoint pauses for recovery and excludes the entire gap since the previous
confirmation. Saved slices remain intact. No time is inserted just because a
session remained open. The database may still say RUNNING until a transition
arrives, but reads and Shield polling never increase recorded time. Refresh or
browser-crash recovery transfers document ownership, discards its uncertain tail
even for a short gap, and requires manual Resume. A brief sleep/abandonment under
two minutes is indistinguishable from studying in another app and can be credited;
this is an explicit bounded tradeoff, not a claim of verified attention. Regular
heartbeats can still record unattended timer activity, capped at the current
interval; the next interval always requires an explicit action.

Focus works without Focus Shield. An extension heartbeat was considered but is
not used: it could keep crediting after the actual timer document was closed and
would need a new controller/authentication lifecycle. The existing extension
independently synchronizes blocking against server-side open sessions. Work,
breaks, explicit pauses and stale recovery keep protection eligible; visibility
does not disable it. Its existing two-minute disconnected blocking lease remains
separate from the focus accounting grace window. No extension rebuild or new
permission is needed for this background correction.

For an existing checkout, stop the local server, back up the database, run
`npm run db:generate` and `npm run db:deploy`, then restart NEXUS and reload the
Focus page. Existing sessions recover paused and can be resumed. Migration
`20261029100000_background_focus` changes only the SQLite FocusInterval duration
check from 12,000 to 120,000 milliseconds; its row IDs, indexes, foreign key,
positive-duration check and unique session/revision/date key are retained. No
records, totals, settings, XP or session ownership are reset.

Background-fix validation: **295 tests across 20 files passed**, including simulated
visibility/blur/minimize events, once-per-minute checkpoints over eight minutes,
return reconciliation, explicit pause/resume, work/break boundaries, sleep/crash
recovery, duplicate heartbeats, midnight slicing, optional Shield and existing
mission/XP regressions. Populated migration replay preserves all eleven tables,
including Shield pairing/preferences and ledger IDs, and rejects invalid durations
and duplicates. Prisma generation/validation, ESLint, strict app/extension TypeScript
and the production build passed. The personal upgrade was backed up; a read-only
comparison confirmed every column/row across all eleven application tables exactly
matched the pre-migration backup, with valid SQLite integrity and foreign keys.

Production browser QA used only `.qa/background-focus-ui.db`: start, resume,
timer continuation while another in-app tab was used, explicit pause, refresh
recovery and early ending worked, with no console warnings/errors. The 142 seconds
of QA work remained recorded, mission status stayed pending, actualMinutes stayed
null and no XP/distractions were created. QA tabs/server were closed and that
disposable database removed; screenshots and pre-upgrade backups remain ignored.
The in-app browser did not establish native Chrome minimization/OS sleep behavior;
those states are covered by deterministic event/clock tests, not physical OS tests.
Screenshot: `.qa/background-focus-qa.png` (explicit pause controls, isolated QA).

`FocusInterval` contains small acknowledged spans with interval index/kind,
UTC start/end, actual milliseconds, request revision and Kolkata date key. Its
unique session/revision/date identity prevents duplicate slices. `FocusSession`
stores the snapshot, current cursor, controller, revision and lifecycle timestamps.
Totals come from work slices rather than estimates. Foreign keys retain history
when a linked mission is completed, rescheduled, or soft-deleted. All write
entrypoints use the existing serialized SQLite transaction helper.
Preserve the migration's SQLite duration/state checks and unique indexes when
evolving these tables; direct external SQL remains an unsupported mutation path.

## Distraction capture and timer semantics

Inside a work interval, select **I Got Distracted**, then Phone, YouTube,
ChatGPT / research, Random thought, Tired, Social media, or Other. Selecting a
type saves immediately. Add note is optional, trimmed, and limited to 500
characters. Successful capture closes the picker, returns keyboard focus to its
trigger, and briefly confirms the save without navigating away.

Both **I Got Distracted** and **Park a Thought** first call the existing
authoritative Pause action. The interactive panel opens only after the returned
state is confirmed PAUSED on a work interval with the current controller. Failed
pause/recovery leaves the panel closed and displays an error. Already-paused
work can be captured without resuming. Cancelling or saving leaves work paused;
Resume is always explicit. Both controls are disabled during active/paused
breaks and while a finished interval waits for advancement.

Distraction creation validates the session, controller identity, revision,
paused-work state, type and note on the server, within the existing serialized
SQLite transaction. It never calls duration accounting itself. The UTC
`occurredAt` and Asia/Kolkata `dateKey` come from the server clock, not the
client or linked mission's scheduled date. Each event references its FocusSession;
the mission is obtained through that relation. No interruption duration is
invented, estimated, subtracted, or converted to XP.

Every capture creation has a unique UUID request identity. Duplicate/concurrent
requests with the same normalized payload return the original row. Reusing that
identity for a different payload/session is rejected. A confirmed distraction
save may be retried after session termination by the same controller; new events
on terminated sessions are rejected. A stale controller is rejected even for a
retry. Unconfirmed network saves keep their original payload/key for Retry save;
the form is held until retry or cancellation rather than silently submitting a
new record. A refresh never automatically replays a capture.

Completed/ended/interrupted Focus summaries derive their distraction count and
most common label directly from persisted records. Empty sessions show zero and
no most-common label. Ties use the fixed type order listed above. There are no
stored count totals, trends, durations, or advanced analytics. Session termination
and mission soft deletion preserve historical events and their relationships.
The primary timer now says: “One mission. Everything else can wait.” Detailed
accounting policy remains here instead of occupying the concentration screen.

## Parking Lot workflow

**Park a Thought** opens one autofocus input inside Focus after a confirmed work
pause. Type a short thought and press Enter to save, or Escape to cancel. Quick
capture uses Other as its category and stores the source FocusSession. It does
not navigate away, create a mission, schedule work, open a URL, or resume the timer.

On `/parking-lot`, Add thought and Edit support a required trimmed title of at
most 200 characters. Category is optional and defaults to Other. Fixed choices
are Learning idea, Research, Job opportunity, Personal, and Other. Standalone
page captures have no source FocusSession and do not manipulate another tab's
timer. Captured titles render as plain text, including anything resembling a link.

- Unreviewed is the initial filter, sorted newest first; Reviewed contains
  nonarchived reviewed thoughts, Archived contains all archived thoughts, and
  All thoughts includes every nondeleted thought.
- Mark reviewed/unreviewed sets or clears `reviewedAt`. Repeated requests preserve
  the first review timestamp. Archive/unarchive sets or clears `archivedAt` and
  preserves review state. Archival does not delete a thought.
- Delete requires confirmation and sets `deletedAt`. All normal filters exclude
  deleted thoughts; the row remains in SQLite. There is no deleted-item restore
  control in this checkpoint. Deleted thoughts reject edits/status changes.
- Creation retries use the same UUID protection as distraction capture. Edits
  cannot reassign source sessions or change creation time. Focus-associated new
  thoughts require the same paused-work/controller checks as distraction events.
- No thought operation awards XP, changes mission status, adds due dates or
  priorities, or creates a mission. The reminder “Capture now. Decide during your
  weekly review.” is guidance only; weekly-review integration is not implemented.

`Distraction` stores type, optional note, UTC occurrence/creation timestamps,
Kolkata date key, session FK and unique request ID, with session/date/type indexes.
`ParkingLotItem` stores title/category, creation/update and nullable review/archive/
deletion timestamps, optional source-session FK, and unique creation request ID.
Existing focus-duration policy and work/break accounting are unchanged.

## Mission service and write safety

`mission-schemas.ts` defines strict Zod schemas for create, update, ID, complete,
reopen, delete, and reschedule. Titles are trimmed and limited to 120 characters;
description and notes allow 2,000 and 4,000 characters. Estimates are integer
minutes from 1 through 480. Calendar dates and supported enum values are checked
on the server. Updates cannot assign status, timestamps, actual minutes, or
arbitrary fields.

Server Components read persisted records through `mission-service.ts`. Each
Server Action delegates to a validated service entrypoint, converts expected
errors to useful results, and revalidates both `/today` and `/week` after success.
Moving to another day navigates to that destination in Week. No API endpoints,
localStorage source of truth, global state library, or optimistic mutation layer
is introduced.

Every mutation uses a short Prisma transaction. Before any count/read, a no-row
`UPDATE AppSettings SET id = id WHERE 0` acquires SQLite's write lock through the
shared `withWriteTransaction` helper. Mission, XP configuration, and target writes
use this same helper. The adapter
serializes transactions on its connection, and SQLite arbitrates independent
processes, so the capacity read and write cannot race. Completed records count;
soft-deleted records do not. Edits exclude the edited ID from destination capacity.
Busy/timeout conflicts return a safe retry message rather than an unguarded write.
All application writes must continue to use this service. Direct external SQL is
not a supported mutation path and does not enforce these application rules.

Repeated completion retains the first `completedAt`; reopening clears it. Repeated
reopening and deletion are idempotent. Completion and its XP award, as well as
reopening/deletion and their corrections, commit or roll back together. No mutation
invents study duration.

## XP, daily performance, levels, and streaks

`AppSettings.missionRewards` stores a validated complete category-to-integer map.
Each value must be 0–10,000; unknown/missing categories are rejected. Defaults:

```json
{
  "DSA": 100,
  "CORE_CS": 50,
  "DEVELOPMENT": 50,
  "PROJECTS": 50,
  "INTERVIEW": 50,
  "SPOKEN_ENGLISH": 50,
  "BEHAVIORAL_HR": 50,
  "JOB_APPLICATIONS": 25,
  "COLLEGE": 25,
  "OTHER": 25
}
```

Save a complete map as a UTF-8 JSON file, then run
`npm run xp:rewards -- ./rewards.json`. This is a small validated administrative
command, not a settings UI. Configuration changes only affect subsequent awards.

- Creating missions earns nothing. Completion captures the category/reward amount.
- Duplicate or concurrent completion cannot duplicate an active award. Source ID,
  reward sequence, entry kind, and unique reversal linkage provide database guards.
- Reopening or deleting a completed mission appends an equal negative correction
  linked to its award and clears the active pointer. Repeated requests do nothing.
  Corrections only cancel existing credit; missed days never incur penalties.
- Recompletion captures the current category/configuration as a new sequence.
- Editing a completed category keeps the captured original reward. Reopen and
  complete again to apply the new category's reward.
- Moving a completed mission reverses the old date's credit and appends the same
  captured amount/category on the destination study date. Total XP and completion
  time stay unchanged. Capacity failure rolls back the entire move.
- Ledger rows are appended, never rewritten/deleted by application services.
  Zero rewards/corrections are permitted. No separately editable XP totals exist.
- A future-dated completion contributes to total XP, but does not contribute to
  today's XP or either streak until its assigned date arrives. Week labels future
  dates Scheduled rather than declaring a final performance tier.

Net persisted XP is grouped by study-date key, not UTC event timestamp. The central
validated policy classifies 0–99 as Lost Day, 100–199 Saved Day, 200–299 Productive
Day, and 300+ Strong Day. Today below 100 shows **In progress**, with the remaining
XP toward its next tier; historical dates can show final Lost Day.

Level is `floor(totalXP / 500) + 1`. Level 1 starts at zero; the bar shows
`totalXP % 500` toward the next 500 XP. Names remain restrained: Beginner,
Consistent Learner from level 5, Interview Practitioner from level 10.

A streak day requires at least 100 net XP. Current streak counts backward from
today when qualified, otherwise from yesterday (today's grace period). A fully
missed intervening day resets it. Longest streak uses all qualifying dates through
today. Future dates are excluded. Reversals immediately recalculate both; there
are no mutable streak counters. Kolkata calendar boundaries apply throughout.

## Placement targets

Targets store company, role, optional local expected-date key, priority, status,
notes and soft archival. Status is Preparing, Assessment, Interview, Offered, or
Closed. Selecting one active target atomically clears the previous selection;
SQLite also enforces the invariant under independent concurrent writers.

Each target owns ordered stages with name, notes, status and UTC completion time.
Use Add stage, Edit, status select, and Up/Down controls. Server validation checks
parent ownership and order; swaps use a transaction and unique positions. Repeated
Completed status preserves its first completion time; leaving Completed clears it.
Skipped stages are excluded from the required-stage denominator and listed
separately. Assessment stages award no XP. Today shows the active target's first
In progress stage, otherwise its next Pending stage.

**Add IBM starter** explicitly creates Associate System Engineer, HIGH priority,
no expected date, and five editable stages: Online Assessment (Completed), Coding
Assessment, SHL Spoken English, Knockri Behavioral Assessment, Technical / HR
Interview (all Pending). The recorded OA completion time is the template insertion
instant, not a fabricated historical assessment date. It becomes active only when
no target is active. A unique template identity prevents repeat insertion even
after editing/archiving; repeating does not overwrite or restore it. No startup
seed, missions, XP, eight-day sprint, or company-specific schema is introduced.

## Automated tests and safe verification

Run `npm run db:generate` and then `npm test`. Vitest covers validation, progress,
Kolkata boundaries/calendar arithmetic, CRUD/status transitions, destination
limits, concurrent submissions, and Server Action route revalidation. Integration
tests create a uniquely named directory under the OS temporary directory, replay
all five tracked migrations, and construct their own Prisma client using that file.
They never import the real database URL. Cleanup validates the absolute temporary
target before removing it. Concurrency checks include two independent Node
processes writing to that same disposable file.

Additional tests cover every category reward, duplicate/concurrent rewards,
configuration capture, category/date corrections, forced database failures and
retry rollback, exact level/tier boundaries, streak grace/gaps/future dates and
reversals, target activation constraints, stage ownership/order/status, and
idempotent edited/archived starter templates. An upgrade test builds the old
two-migration schema with real fixture records and verifies preservation/backfill
after applying Checkpoint C twice.

Strict TypeScript checks include application code, tests, and production route
validators. The stale development-only `.next/dev/types/validator.ts` is excluded:
Next.js generates unused imports there for routes without API handlers. Production
validators generated by `next typegen` remain checked; strict mode and unused-code
checks stay enabled for the project.

## Manual verification

1. Run `npm run db:generate`, `npm run db:deploy`, and `npm run dev`.
2. Add a mission on Today. Refresh; it should remain. Edit its title/notes, save,
   and refresh again.
3. Complete it with the circular control; refresh and check the percentage. Click
   the check to reopen; completion and percentage should reset appropriately.
4. Fill three Must-Do slots. A fourth submission must show a server error and
   retain the form values. Two Optional slots are available independently.
5. Use Reschedule to move a mission to another date. Week should show the
   destination and both daily summaries should change. A full destination rejects
   the move while preserving the original assignment.
6. Navigate previous/current/next weeks, choose a date, and add a mission there.
   Existing incomplete missions should not move automatically.
7. Delete a mission: Keep mission cancels; Delete mission removes it from active
   views and progress and frees a slot. Refresh to verify persistence.
8. Complete a DSA mission: total/today XP increase by 100, the day is Saved, and
   today's streak qualifies. Reopen: the credit disappears. Complete again, edit
   its category, and verify the captured reward stays fixed. Reschedule it and
   inspect Week's date-specific XP; deletion corrects its credit.
9. Add two placement targets and switch the active one. Refresh Today to check
   the active summary. Add/edit stages, change status, reorder, and inspect progress.
   Archive with confirmation. The previous target is not automatically reactivated.
10. In a disposable database, click Add IBM starter twice. There should be one
    editable target with five stages and no generated missions or stage XP.
11. Start Focus on a pending Today mission; its title/description should appear
    without dashboard navigation. Pause, wait, and Resume: paused time must not
    increase recorded work. Refresh during work and verify paused recovery of
    the same session before manually resuming.
12. Open `/focus` in a second tab. Recover the existing session; a stale controller
    must not keep recording. Attempt Start Focus on a different mission and check
    the explicit conflict/link rather than a second session.
13. End early and refresh its summary. Today should show persisted work while the
    mission remains pending and XP stays unchanged. Repeat a start from Week.
14. On `/focus`, choose custom 1/1/1 in a disposable database. Each interval must
    wait for explicit advancement. A full session records 120 seconds of work,
    excluding its 60-second break. Switch tabs during work: returning should
    require Resume. Check the same controls at 390px and 320px.
15. During running work, select I Got Distracted. The picker must open only after
    the timer pauses. Select YouTube; the panel closes and the timer stays paused.
    Leave a picker open for a while: recorded work must remain unchanged. Resume
    explicitly. Test Add note and verify the session summary after ending.
16. Park a Thought, type a title, and press Enter. Capture must preserve the mission
    and leave work paused. Escape cancels another draft without creating a row.
    Refresh, then open Parking Lot from Today to verify persistence/provenance.
17. Edit a parked title/category, mark reviewed/unreviewed, archive/unarchive, and
    inspect each status filter. Change status and immediately select its destination
    filter. Confirm that delete cancellation keeps the thought and confirmation
    excludes it from every normal view. Mission state and XP must stay unchanged.

Use a separate `DATABASE_URL` for disposable manual QA if you do not want test
missions retained in your personal database. No examples are saved automatically.

## Checkpoint A validation history

The following historical results describe Checkpoint A. Checkpoint B and C
results follow this section.

Validated on Windows with Node.js 22.19.0 and npm 10.9.3:

| Check | Actual outcome |
| --- | --- |
| npm installation | Passed; zero reported vulnerabilities |
| Prisma generation | Passed with Prisma 7.10.1 |
| `npm run db:validate` | Passed |
| `npm run db:migrate -- --name foundation` | Created and applied `20261026164115_foundation` |
| `npm run db:deploy` | Passed on the main database and a separate fresh SQLite file; the temporary file was removed afterward |
| `npm run db:status` | Schema up to date |
| `npm run db:check` | Passed through the actual adapter/singleton; no application records written |
| `npm run lint` | Passed with zero warnings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed in Webpack mode; no application build warnings |
| `npm run start` | Production server started and served requests |
| `npm run dev -- --port 3001` | Development server started and served requests |
| HTTP smoke checks in both modes | Root returned 307 with `Location: /today`; Today returned 200; all enabled internal links/assets succeeded |
| Date boundary checks | Passed Kolkata midnight, year rollover, leap day, and UTC/Los Angeles/Kolkata host-timezone cases |
| Ignore checks | `.env`, SQLite file, and generated Prisma Client are ignored |

Browser QA in the in-app Chromium browser inspected desktop views at 1280 and
1440 pixels and phone views at 390 and 320 pixels. No horizontal overflow was
observed. The mobile disclosure opened and closed with keyboard interaction,
its summary measured 44 CSS pixels high, and future navigation was disabled.
No browser console warnings, errors, or hydration errors were observed. The final
desktop composition was inspected again after the layout adjustment. Screenshots
and one-off smoke scripts are local QA artifacts in ignored `.qa/`.

Real phone hardware, other browser engines, screen-reader workflows, and a full
accessibility audit were not tested. The in-app viewport tool was inconsistent
when reapplying phone emulation after restarting the production server, so the
final screenshot artifact is the desktop view; the earlier phone checks are the
mobile verification evidence.

The execution sandbox blocked network access for npm/HTTP checks and hit Windows
permissions on generated build files. Installation, local-server access, and the
final build were verified using the host execution path. Turbopack's worker error
and Prisma's missing-file issue are addressed by the documented Webpack commands
and SQLite preparation lifecycle, respectively. No later checkpoint was started.

Next.js also generated the root `AGENTS.md` with its standard version-specific
agent guidance during the first development run.

## Checkpoint B validation

- Added Zod 4.6.7 and Vitest 5.0.5; installation reported zero vulnerabilities.
- Prisma Client generation and schema validation passed with Prisma 7.10.1.
- The additive `daily_missions` migration applied without resetting the existing
  database. Both migrations replayed successfully in fresh isolated test/QA files.
- The personal database passed SQLite `integrity_check`; `AppSettings` matched
  the pre-migration backup, and the personal `Mission` table remained empty.
- `npm test`: **41 tests passed across 3 files**, including independent-process
  concurrency checks and persistence reads through a separate Prisma connection.
- `npm run lint`, `npm run typecheck`, and `npm run build` passed. The build has
  request-rendered Today/Week routes and uses the existing Webpack configuration.
- Development and production HTTP checks passed for the root 307 redirect, Today/Week 200
  responses, all enabled calendar/navigation links, and invalid-date feedback.
- In-app Chromium browser checks, using only a separate QA database, confirmed
  create, edit, complete, reopen, reschedule, and soft-delete persistence after
  refresh; rejected fourth Must-Do submissions; validation with retained fields;
  week/day navigation; delete cancellation/confirmation; and menu closure on
  navigation. No console warnings/errors or hydration errors were observed.
- The built production Week page was also inspected against the personal database:
  the board remained empty, and the production browser console was clear.
- Desktop (1440px), phone (390px/320px), and narrow-dialog checks showed no
  horizontal overflow. Native dialogs focused the title, supported Escape, and
  restored focus. A phone alignment issue found during QA was corrected.

Browser checks were performed manually through the in-app browser; they are not
an automated browser regression suite. Real phone hardware, screen readers, and
other browser engines remain untested. The sandbox still requires host execution
for npm network access, browser-reachable servers, and the production build.
Existing upstream installation deprecation notices remain documented above.
At the end of Checkpoint B, no Checkpoint C or Phase 2 features had been started.

## Checkpoint C validation

- No dependencies added or upgraded; the installed stack above is retained.
- Prisma generation, schema validation, and migration status passed. The tracked
  `progression_and_targets` migration applied to the existing database without a
  reset. All three migrations replayed on fresh test/QA databases. The upgrade
  fixture preserved old completed/pending/deleted records and AppSettings, with
  exactly one eligible completion backfill after repeated deploys.
- The personal database's preexisting fields/rows match its pre-migration backup.
  SQLite `integrity_check` passed. Browser activity, targets, and reward-setting
  experiments used only an explicitly separate disposable database, subsequently
  removed; no QA activity was saved in the personal database.
- `npm test`: **96 tests passed across 6 files**, including the 41 prior tests,
  accounting rollback/retry, independent-process concurrency, target constraints,
  and preserving migration coverage.
- `npm run lint`: passed with zero warnings. `npm run typecheck`: passed under
  strict TypeScript. `npm run build`: passed using Webpack with no build warnings;
  Today, Week, and Targets are request-rendered routes.
- `npm run xp:rewards -- .qa/rewards.json`: passed against the disposable database.
- Development and production HTTP checks passed: root 307 to `/today`, all three
  enabled pages 200, all enabled internal/calendar links reachable, invalid-date
  feedback intact. The route smoke script initially used the wrong case for the
  `TOTAL XP` label; its assertion was corrected and both final runs passed.
- In-app Chromium browser QA confirmed completion/reopen/recompletion XP and
  streak updates, retained captured reward after a completed-category edit,
  explicit starter initialization/repeated no-op, target creation/editing/active
  switching, archive cancellation/confirmation, stage creation/editing/notes,
  status updates and ordering, persisted refreshes, and Today's active summary.
- Inspected 1440px desktop and 320px/390px phone viewports: no horizontal overflow.
  Narrow stage controls wrapped into usable rows. Stage dialogs focused the name;
  target dialogs supported Escape. Mobile navigation closed after selection.
  No console warnings/errors or hydration errors were observed. Production was
  also visually inspected with the preserved personal missions and real zero XP.
  A production reload across Kolkata midnight changed the displayed study date
  from 26 to 27 October, without moving existing missions to the new day.

These were manual in-app browser checks, not an automated browser suite. Real
phone hardware, other browser engines, screen readers, and a full accessibility
audit remain untested. The existing Windows sandbox host-execution requirement
for reachable servers/builds remains. There are no known blocking issues.
At Checkpoint C completion, Phase 1 was complete and Phase 2 had not started.

## Phase 2 Checkpoint A validation

- Retained every installed dependency/version; no new packages were needed.
- Baseline: the existing **96 tests across 6 files** passed before changes.
- Prisma generation, schema validation, migration status and connection checks
  passed. `20261028064605_focus_sessions` applied without a reset. All four
  migrations replayed successfully on fresh isolated files. A populated Phase 1
  upgrade fixture preserved every old field/row across repeated migration deploys.
- The personal database was backed up before migration. All five Phase 1 tables
  match that backup, including settings, timestamps and XP. SQLite integrity and
  foreign-key checks passed; no QA focus records were created in the personal file.
- Final `npm test`: **124 tests passed across 9 files**. New deterministic-clock
  coverage includes start races across independent processes, the database open
  slot guard, duplicate/concurrent checkpoints and termination, pause/resume,
  stale/refresh/controller recovery, all interval transitions, break exclusion,
  midnight splitting, preserved deleted/completed mission history, no XP/estimate
  writes, invalid inputs, forced-write rollback/retry, and migration preservation.
- Final ESLint passed with zero warnings, strict TypeScript passed, and the
  production Webpack build passed with no build warnings. `/focus`, `/today`,
  `/week`, and `/targets` remain request-rendered routes. The final build includes
  the guard requiring explicit recovery after a persistence failure.
- Development HTTP checks passed for the root redirect, all enabled internal
  routes/calendar links, Focus's separate immersive shell, and invalid query
  feedback. Browser QA used only `.qa/checkpoint-2a-ui.db`.
- The same HTTP checks passed against the final production build. Its Focus
  empty launcher and Today page were also inspected without creating personal
  records; recorded focus correctly remained 00:00. The production console was
  clear. Owned validation servers were stopped and the disposable QA database
  removed afterward; the personal backup and screenshot remain in ignored `.qa/`.
- In-app Chromium verified Today and Week mission starts, custom 1/1/1 launch,
  countdown, pause/resume, refresh during running work, safe Today navigation,
  different-mission conflict/link, duplicate-tab recovery/controller rejection,
  background pause with manual resumption, early summary, and completed summary.
  A full real-time custom session saved exactly **120 seconds of work**, excluding
  its **60-second break**. Database checks confirmed mission status, actualMinutes,
  and XP were unchanged by those sessions.
- Desktop 1440px and phone 390px/320px layouts were visually inspected. No
  horizontal overflow or dashboard sidebar was present in Focus. Browser console
  inspection found no warnings, errors, or hydration errors on the tested pages.

These were manual browser checks, not an automated browser suite. Real phone
hardware, other browser engines, assistive technology, actual OS suspension/crash,
and browser-level network outage simulation were not tested. Stale/closure,
backwards-clock, rollback, and reconnection accounting were exercised by
deterministic service/policy tests. Visible timer activity is not proof of
attention, and lost unacknowledged time is deliberately not reconstructed.

At Checkpoint 2A completion, Checkpoint 2B had not started. Save My Day, reviews,
focus XP bonuses, notifications and audio remained outside its scope.

## Phase 2 Checkpoint B validation

- Baseline: all **124 tests across 9 files** passed before changes. No dependency
  or lockfile updates were needed; Prisma remains stable **7.10.1**. Its CLI
  printed an optional 8.0.0 release-candidate update notice during generation;
  no prerelease upgrade was performed.
- Prisma generation, schema validation, migration status and nine-table connection
  checks passed. The additive `distractions_and_parking_lot` migration applied
  without rebuilding old tables or resetting the database. All five migrations
  replayed in fresh isolated files. A populated 2A upgrade fixture preserved all
  seven existing tables, including focus slices, XP, targets and settings.
- The personal database was backed up before migration. Every preexisting field
  and record across those seven tables matches the backup. Integrity and foreign
  keys passed; no personal distraction or thought records were created for QA.
- Final Vitest: **156 tests passed across 11 files**, including all previous 124.
  New coverage includes all seven event types, validation, pause-first workflow,
  picker/writing time exclusion, failed pauses, work/break policy, stale owners/
  revisions, concurrent and independent-process retries, failed-insert rollback,
  UTC/Kolkata boundaries, deterministic summaries, complete-session summaries,
  thought lifecycle/filtering/provenance, and preserving upgrades. Neither new
  feature changes mission state, actualMinutes or XP.
- ESLint passed with zero warnings, strict TypeScript passed, and the production
  Webpack build passed. Development HTTP checks passed for the root redirect,
  five enabled routes and internal links, all thought-status filters, invalid
  filter feedback and the immersive Focus shell.
- In-app Chromium used only `.qa/checkpoint-2b-ui.db` for mutations. Verified
  running-work capture, explicit pause, type selection, optional note, quick
  thought autofocus/Enter, Escape cancellation, no automatic resume/navigation,
  refresh persistence, source relationships, and saved session counts. Leaving
  the picker open retained exactly **01:13** recorded work throughout the check.
  An injected SQLite pause failure kept the picker closed and required recovery;
  the fixture was removed before continuing.
- Verified thought editing/category changes, reviewed/unreviewed states,
  archive/unarchive, filters, editable whitespace-validation errors, standalone
  creation, and delete cancellation/confirmation. A redundant client refresh
  discovered during rapid status/filter navigation was removed; the same rapid
  sequence then passed using Server Action revalidation alone.
- Inspected Focus and Parking Lot at 1440px, 390px and 320px, with no horizontal
  overflow. Native dialog contents, modal state, focus, Enter/Escape and narrow
  widths were checked through DOM/accessibility inspection. The in-app screenshot
  surface did not reliably include native dialog overlays, so pixel-level modal
  verification is limited. Desktop/page screenshots are retained in `.qa/`.

Changing the custom hook during development produced transient Fast Refresh hook
signature warnings, resolved by a full reload; these were editing-time artifacts.
The final production HTTP smoke check also passed across every enabled route,
status filter and internal link. A fresh production browser session verified the
empty Parking Lot, opening/cancelling Add thought, status navigation and a clear
console, without saving personal records. Its first browser approval check timed
out; the permitted retry succeeded. Validation servers were stopped and the
disposable QA database removed afterward; the personal backup and screenshot
remain in ignored `.qa/`.
Real devices, other browser engines, screen readers and browser-level network-loss
simulation were not tested. Retry/concurrency/rollback behavior was exercised with
isolated integration tests. Deleted thoughts have no restore UI; archived thoughts
can be restored with Unarchive. There is no distraction editing/deletion UI or
automatic conversion of thoughts into missions.

At Checkpoint 2B completion, Checkpoint 2C and Phase 3 had not started: no Save My
Day, recovery scheduling, reviews, heatmap, advanced analytics, AI, focus XP bonus,
notifications, calendar integration, authentication or deployment was added.

## Save My Day: explicit recovery

Open **Save My Day** on Today. Loading, editing or cancelling the preview writes
nothing. It displays completed missions, all pending candidates, remaining
Must-Do/Optional capacity, editable starter missions and the selected estimated
total. The active placement target supplies optional context only; no employer
is coupled to recovery logic.

Defaults are validated by `recoveryDefaultsSchema`: DSA / familiar problem (20m),
Core CS / important topic (20m), Interview / answer aloud (10m). Each selected
recovery mission becomes an ordinary Must-Do. Titles are at most 120 characters,
minutes are whole numbers from 1–480, and categories use the existing mission
enum. Optional JSON `AppSettings.recoveryDefaults` can override the 1–3 starter
entries; null uses the initial 50-minute configuration. There is no settings UI
or template-management system. Invalid stored configuration fails visibly.

Pending replacements are unchecked initially. Choose replacements explicitly,
then include only the recovery missions that fit. Completed missions still
consume slots: two completed Must-Do missions leave one slot; three completed
Must-Do missions leave none. No empty activation is saved. Replacing an Optional
mission does not free a Must-Do slot. Unselected pending and completed missions
stay untouched, and nothing moves to tomorrow. Selected missions with an open
or paused Focus session cannot be replaced until that session is resolved in
Focus. Recovery itself never starts a timer.

**Confirm recovery plan** takes the existing SQLite write lock before reads.
The server validates today's Asia/Kolkata date, hashes the complete current
board against the preview, rechecks selected pending IDs and open Focus,
validates capacity, saves a plan, marks selected missions as replaced and inserts
new missions in one transaction. A concurrent edit requires a fresh preview.
Any failure rolls back everything. A unique study-date constraint plus the lock
makes one activation per day: repeated/concurrent submissions and confirmed
retries return the original plan, including retries after midnight. A new
activation from an old date is rejected. Later edits/deletion do not unlock a
second plan that day.

Replaced missions keep their original fields/date/status and receive
`droppedAt` and `replacedByRecoveryId`. This deliberate replaced state is separate
from soft deletion and completion. They leave active Today/Week/launcher lists,
capacity and completion denominators, and cannot be edited, completed, reopened,
rescheduled or newly focused through the services. Existing focus slices and
sessions, distractions and thoughts remain intact. Generated missions carry
`recoveryPlanId` and a subtle Recovery label. A plan snapshots the generated drafts
and original replacement context; Today exposes replaced titles in its history.
No restoration UI is provided. Future restoration must revalidate daily limits.

Activation awards no XP and does not reverse completed rewards or manipulate
streaks. Recovery missions earn normal configured category rewards on explicit
completion and retain ordinary reversal rules. Default completion yields 200 XP
under initial rewards, so it can produce Productive Day. Recovery Mode does not
force Saved Day classification; the existing ledger thresholds and today's
In progress treatment remain authoritative. Estimates never become focus time.

## Daily Review

Open **Daily Review** on Today or **Reviews** in navigation. The page first derives
Must-Do/Optional completion, acknowledged work duration, net XP (including ledger
corrections), and distraction count from persistence for the selected study date.
Replaced/deleted missions are excluded from completion counts. Historical work
and event counts survive mission replacement. These are live totals, not frozen
review-time snapshots or duplicated analytics counters.

The form asks what went well, the biggest distraction and what should change
tomorrow, with an optional note. All responses can be empty; reflection/note
fields allow 1,000 trimmed characters, distraction 200. For a new review, the most
frequently recorded distraction is suggested from actual events for that day;
ties use the existing fixed type order. Correcting or clearing it saves only the
review text and never creates/changes a distraction event. Saved empty answers
stay empty on reload.

There is one `DailyReview` per unique date. Saving upserts under the SQLite write
lock; identical retries return the same record/timestamps. Editing preserves ID
and creation time. Separate tabs use last successful save for differing text.
Inputs remain on failure, with a clear retry message. Today and past dates are
editable; future dates are rejected. Use the date field to browse any previous
day, or the recent 60 saved-date links. Timestamps remain UTC and calendar keys
Asia/Kolkata. Reviews award no XP, create no missions and never interrupt Focus.
There is no automatic prompt, scheduled notification, weekly review or mood score.

## Checkpoint 2C database upgrade

Migration `20261028140000_recovery_and_daily_reviews` adds `RecoveryPlan`,
`DailyReview`, nullable recovery defaults and three nullable mission audit fields.
Both new tables have unique date keys. Mission-to-plan relations use restrictive
foreign keys and indexes. It uses additive ALTER/CREATE statements, without
rebuilding old tables or changing old activity/timestamps/custom constraints.
There are now eleven models. Back up the local SQLite file, then run:

```powershell
npm run db:generate
npm run db:validate
npm run db:deploy
npm run db:check
```

Fresh replay and populated prior-schema upgrade tests use disposable SQLite
files. Never reset the personal database to test recovery or reviews.

## Checkpoint 2C manual verification

1. On a disposable test day, complete one Must-Do and leave another pending.
2. Open Save My Day: inspect completed work, capacity and unchanged XP. Cancel
   once, reopen, explicitly select the pending replacement, edit drafts, and
   select at most two new Must-Do missions. Confirm.
3. Verify Recovery Mode, preserved completed/Optional missions and the retained
   replacement history. Reload: no second activation or duplicate tasks appear.
4. Start Focus from a recovery mission, pause/end, and confirm the timer remains
   independent. Complete that mission on Today: ordinary category XP is awarded.
5. Open Daily Review. Check persisted totals, enter a short reflection, correct
   the distraction suggestion, save, edit, and reload. Only one review remains.
6. Open an older review by date and return to today; invalid/future dates show
   feedback. Inspect 390px/320px layouts, menu links, keyboard focus and console.

Phase 3 and Focus Shield are outside this checkpoint.

## Phase 2 Checkpoint C validation

- Baseline: 156 tests across 11 files passed before changes. No dependencies or
  lockfile versions changed.
- Prisma Client generation, schema validation, six-migration status, and the
  eleven-table connection check passed. Fresh migration replay and a populated
  2B upgrade fixture passed, including repeated deployment, original-column
  comparisons, SQLite integrity and foreign keys. Legacy upgrade fixtures now
  explicitly select only columns available in the old schema while seeding.
- A consistent pre-upgrade personal backup is retained in ignored
  `.qa/checkpoint-2c-backup.db`. Every original column/row in all nine preexisting
  tables matches that backup. The personal RecoveryPlan/DailyReview tables remain
  empty; no personal activity was generated for QA.
- Final Vitest: **192 tests passed across 13 files**. The 36 added tests cover
  explicit recovery, independent-process races, retries, forced partial rollback,
  completed/capacity/focus protection, preserved history, Kolkata midnight, normal
  XP/streak behavior, defaults/validation, review create/edit/retry/concurrency,
  failed edits, real objective totals and preserving migrations.
- ESLint passed with zero warnings, strict TypeScript passed, and the final
  production Webpack build passed. One test run overlapped the build and two
  migration fixtures exceeded their existing 20-second limits. The complete
  rerun without build contention passed all 192 tests; timeouts were not relaxed.
- Development and final production HTTP checks passed: root 307 to Today,
  all six enabled pages and internal links, review dates/invalid-date feedback,
  Parking Lot filters, and the immersive Focus shell.
- In-app Chromium browser mutations used only `.qa/checkpoint-2c-ui.db`. Verified
  preview cancellation without writes, explicit replacement, title/category/time
  edits, over-capacity disabling, activation from a partially completed day,
  preservation of completed/Optional missions and XP, Recovery labels, and one
  persisted plan. A generated mission started Focus, recorded 37 acknowledged
  work seconds, saved a Phone distraction and ended early; mission completion
  separately awarded its normal 100 XP, bringing the day from 100 to 200 XP.
- Verified the live review summary (2/3 Must-Do, 0/1 Optional, 37s work, 200 XP,
  one distraction), the Phone suggestion, manual correction, optional note,
  save confirmation, editing, refresh persistence and a cleared answer staying
  empty. Browsed a previous study date. A database check confirmed one review,
  two recovery missions, one retained replacement, unchanged event count and no
  open Focus session.
- Visually inspected the desktop page and narrow 390px/320px layouts, including
  the 320px recovery dialog and review form. No horizontal overflow was observed.
  The recovery dialog was visible in screenshots in this checkpoint. A fresh
  production browser confirmed persisted review/recovery data and a clear console;
  no warnings, runtime errors or hydration errors were observed on tested pages.
  Screenshot: `.qa/checkpoint-2c-daily-review.jpg` (isolated QA data).
- Owned validation servers were stopped, browser viewport overrides reset and
  the disposable UI database removed afterward. The backup and screenshot remain.

These are manual in-app Chromium checks, not an automated browser suite. Real
phone hardware, other browser engines, screen readers and browser-level network
loss were not tested. Concurrency/retry/rollback policies have isolated service
tests. Replaced missions have no restore UI; recovery has one activation per date,
and different-text review edits in separate tabs use last successful save. No
known blocking issues remained. **At Checkpoint 2C completion, Phase 2 was complete;
Phase 3 and Focus Shield had not started.**

## Focus Shield: build and manual setup

Focus Shield targets Chrome 120+ and current Chromium-based Microsoft Edge on
Windows. It is optional: NEXUS Focus starts and records time without an installed,
paired or reachable extension. It does not block other browsers, devices or apps.

1. Apply the tracked upgrade and build the unpacked extension:

   ```powershell
   npm run db:generate
   npm run db:deploy
   npm run extension:build
   npm run dev
   ```

2. In Chrome open `chrome://extensions`; in Edge open `edge://extensions`.
   Enable **Developer mode**, click **Load unpacked**, and select the absolute
   project folder `C:\Users\utkar\Documents\ChatGPT\Nexus\extension\dist`.
   Keep that folder in place. After changing extension source, rebuild and click
   the extension card's Reload button. Do not select the source `extension/` folder.
3. Open the extension popup from the browser toolbar. Copy its extension ID.
4. Open NEXUS `/focus` → **Configure websites and extension**. Paste the ID into
   **Approved extension ID**, then **Generate / replace pairing**. Copy the
   one-time secret and the displayed NEXUS origin into the extension popup and
   select **Pair / reconnect**. Hide the app's secret afterward. A changed port,
   localhost/127.0.0.1 hostname, browser profile or extension ID needs a new pairing.
5. In NEXUS select **Enable Focus Shield**, choose optional presets/custom domains,
   and **Save Shield preferences**. No websites are selected initially. Preferences
   can also be edited at `/focus/shield` while a session exists. Opening it using
   the timer's small status control first confirms a pause through the existing
   Focus transition; returning uses ordinary paused-session recovery.
6. Start a Focus session from Today, Week or Focus. In the extension choose
   **Sync now**, or allow approximately 30 seconds for its next alarm. Check the
   popup's connection/protection state before attempting a new navigation to
   `https://youtube.com` when YouTube is selected. A native browser blocked-page
   error is expected. There is no custom redirect page.
7. Open the extension popup for **Allow selected website for 5 minutes**. Choose
   a configured domain: it and its subdomains are allowed temporarily. Other
   selected domains remain blocked. Pausing, a break, or an interval boundary
   does not end protection. End the overall Focus session and synchronize; new
   navigation should be allowed. Test both a custom domain and a disabled preset.
8. **Disable blocking** removes this extension's rules locally while retaining
   pairing. **Disconnect** removes rules and its saved secret. In NEXUS,
   **Revoke extension pairing** invalidates the server credential; connected
   workers clear at their next sync. For immediate browser-level release, disable
   the extension in Chrome/Edge's extensions page. To uninstall, choose **Remove**
   there. No uninstall action touches NEXUS missions, XP or focus history.

### Source and build separation

```text
extension/
  manifest.json
  background/controller.ts       # Serialized, testable reconciliation
  background/service-worker.ts   # Chrome API adapter and top-level events
  shared/csp.ts                  # Zod jitless mode before schema construction
  popup/popup.html
  popup/popup.css
  popup/popup.ts
  tsconfig.json
  dist/                          # Generated, ignored; load this folder unpacked
scripts/build-extension.mjs
src/features/shield/             # Shared policy, server service/actions/HTTP handlers
src/components/shield/           # Small configuration, status hook, timer indicator
src/app/api/focus-shield/route.ts
src/app/(immersive)/focus/shield/page.tsx
```

`npm run extension:build` strictly checks and bundles local TypeScript plus the
validation libraries; it fetches no remote scripts. It is separate from Next.js's
production build. `npm run typecheck` checks both application and extension;
`npm test` includes Chrome mocks and a worker-bundle CSP test. Generated extension
assets and credentials must not be committed. No Chrome content scripts, injected
page scripts, externally-connectable messages or remote backend are used.

### Domain and permission policy

Presets cover YouTube (`youtube.com`, `youtu.be`), Instagram, Reddit (`reddit.com`,
`redd.it`), X/Twitter, Facebook (`facebook.com`, `fb.com`) and LinkedIn. All are
optional. Custom inputs accept ASCII/punycode hostnames or HTTP(S) root URLs;
normalization trims whitespace, lowercases and removes one trailing DNS dot.
Paths, non-default ports, credentials, Unicode inputs, wildcards, IPs, local/reserved names,
bare public/private suffixes and duplicate/overlapping selections are rejected.
At most 40 custom and 50 total domains are accepted. An explicit subdomain is
not broadened to its parent. Domains resolving to private IPs are not detected
by DNS inspection; the app's own origin is restricted separately to loopback.

The fixed rule builder uses `requestDomains` and `resourceTypes: ["main_frame"]`:
selected hosts and their subdomains match DNS boundaries; `notyoutube.com` does
not match `youtube.com`. Only extension code constructs rules. Neither local API
nor popup messages accept rule objects, regexes, redirects or executable code.

Permissions are **declarativeNetRequest**, **storage**, **alarms**, with host access
only to `http://127.0.0.1/*` and `http://localhost/*` (Chrome host patterns cover
ports). DNR's block permission provides blocking without broad website host
access. Native errors avoid permissions needed for decorative redirects. There
are no history, cookies, tabs-reading, all-page-content or notification permissions.
See [Chrome's DNR reference](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest).

### Local API, pairing and current protection

Migration `20261028180000_focus_shield` only adds nullable AppSettings JSON columns:
`focusShield` (validated preferences and UTC updatedAt), `shieldPairing` (approved
ID/origin, SHA-256 token hash and UTC creation time), and `shieldReceipt` (the most
recent applied-state report). No domain/activity model or existing row is rebuilt.
There is one pairing per local workspace. Replacing it revokes the previous token.

The trusted local app UI generates a cryptographically random 32-byte secret,
shown once. App setup Server Actions require a matching loopback Host/Origin
and Next.js's origin protections. The extension keeps its secret in
`chrome.storage.local`, restricted to trusted extension contexts. NEXUS stores
only its hash and compares hashes in constant time. Keep the browser profile,
SQLite file and OS account trusted; this is not multi-user authentication or
protection against local malware, profile theft, developer tools or app-origin XSS.

`GET /api/focus-shield` requires Bearer authentication plus the approved extension
ID, exact paired local origin/port and an approved browser Origin when supplied.
It returns only protocol/enabled/domains, an open session ID/status/revision,
state version and issue/expiry instants. Mission titles, owner tokens, XP,
distractions, review contents and browsing URLs are not exposed. The extension
validates the complete response again. `POST` accepts only bounded application
receipts after successful rule application; it cannot change preferences, start/
end sessions, add distractions or award XP. Stale receipts are rejected. CORS
preflight allows only the approved extension origin, fixed methods and headers;
wildcard CORS is never enabled. Unauthorized calls write nothing.

The server queries the persisted open-session slot. RUNNING, PAUSED and READY
all keep Shield eligible; breaks and refresh recovery therefore stay protected.
Ending/terminating the overall session clears eligibility. Protection versions
identify the session and effective settings without churning on timer heartbeats.
No Focus service duration logic was changed. The app reports **last confirmed**
extension state only after a matching receipt less than 45 seconds old; missing,
stale or failed checks display unconfirmed status, not a claim of active blocking.

### Reconciliation, leases and overrides

The worker registers startup/install/message/alarm listeners synchronously,
restores local storage and reconciles dynamic rules on every wake. It recreates
the periodic 30-second alarm when missing; no permanent worker or keep-alive
loop is required. Duplicate requests are serialized and equal rules are not
rewritten merely because Chrome changes property order. The API is authoritative,
so activation, ending and settings changes have a normal mismatch window of
approximately 0–30 seconds plus request time. **Sync now** requests an immediate
check. Browsers can delay alarms; this is not a real-time enforcement deadline.

Each successful state response grants at most a two-minute local lease. On a
brief outage the last rules remain, while the popup says **Connection lost** and
does not claim synchronization. Failed requests and restarts never renew that
lease. Expired cached rules are removed before any new network request. Browser
restart restores only an unexpired lease; server restart reconciles against the
persisted session. Revoked/invalid authentication clears protection immediately
when received. Backwards clocks invalidate cached protection rather than extending it.

Chrome alarms may run late, especially across sleep/hibernation. Dynamic DNR rules
have no native TTL, so a strict wall-clock release guarantee while the browser
does not run the worker is impossible with these permissions. Expiry is enforced
at the next delivered alarm/worker wake; normal awake operation aims for the
two-minute lease plus alarm/request delay. Browser-level Disable is always the
immediate escape hatch. See [Chrome alarms behavior](https://developer.chrome.com/docs/extensions/reference/api/alarms).

Overrides are explicit five-minute exceptions for one configured domain and its
subdomains, bound to the current session. They survive worker restarts, expire
on the next delivered reconciliation after their deadline, and do not carry to
another session. They do not end Focus or alter duration/XP. Separate alias
domains in a preset need separate overrides. Other extensions' rules are outside
this extension's control. A popup disable/disconnect removes local rules without
waiting for the server; failed Chrome/storage operations are reported, not
acknowledged as active protection.

### Focus Shield limitations and validation

Already-loaded pages, same-document SPA navigation, existing playback, embedded
iframes/media, some cached/service-worker responses and restored browser pages
may remain usable until a fresh network navigation. HTTPS subresources on other
sites are intentionally unaffected. Incognito and profiles without the extension
are not protected by default. No URLs visited or browsing history are collected,
no data goes to a third party, and blocked requests never fabricate Distraction
records. This is a voluntary focus aid; the user can disable/remove it at any time.

Real Chrome/Edge unpacked loading and actual website blocking have **not** been
verified in this environment. The user approved a Chrome test, but native app
access approval timed out twice before any Chrome interaction. No extension was
installed and the Chrome profile was unchanged. Follow the manual steps above
to verify native blocking, override and release in your browser.

### Focus Shield checkpoint validation

- Baseline: **192 tests across 13 files** passed before implementation. Final:
  **270 tests across 18 files** passed, including all existing regressions and
  78 new policy/controller/API/migration/CSP cases. Five migration fixtures now
  allow 60 seconds for three Prisma CLI launches: their former 20-second limit
  intermittently expired on Windows. All preservation assertions remain intact.
- Prisma generation, validation, seven-migration status and connection checks
  passed. Fresh replay and populated 2C upgrade checks passed, including repeated
  deployment, every old column/row, SQLite integrity and foreign keys.
- The personal database was backed up before deployment to ignored
  `.qa/focus-shield-backup.db`. All original fields and records across its eleven
  tables match the backup; no personal Shield preferences or pairing were created.
- ESLint passed with zero warnings; strict application and extension TypeScript,
  the production Webpack build, and `npm run extension:build` passed. The actual
  worker bundle also booted in a locked-down VM test with runtime eval forbidden
  and no Function probes. This is a CSP/runtime test, not a real Chrome install.
- Development and final production HTTP checks passed for all enabled routes,
  internal links and the new configuration page. A real authenticated loopback
  state/receipt exchange passed on both QA ports. Missing credentials, foreign
  Origins, raw non-loopback Hosts and unapproved preflights were rejected without
  wildcard CORS. A live-route issue caused by comparing Next's synthesized URL
  authority was fixed by checking the canonical incoming loopback Host; a
  regression test covers it.
- In-app Chromium used only `.qa/focus-shield-ui.db`. Verified opt-in presets,
  local/overlapping-domain rejection, normalization, custom-domain removal and
  persistence, one-time pairing display without logging its secret, revocation,
  and starting Focus with no installed/paired extension. Configuration navigation
  used the existing pause transition; return restored a paused session. Early
  ending retained 125 acknowledged work seconds, left the mission pending and
  actualMinutes null, and created no XP or distraction records.
- Desktop 1440px, 390px Focus and 320px configuration layouts were inspected
  without horizontal overflow. Browser-restored native disclosure state caused
  a hydration warning during QA; the new configuration uses a controlled,
  accessible toggle instead. Fresh development and final production reloads had
  clear consoles and no hydration warnings. Screenshot:
  `.qa/focus-shield-configuration.jpg` (configuration only; isolated QA data).
- Real Chrome/Edge blocking, native popup interaction, browser restart and actual
  emergency override remain manually unverified because native Chrome access
  approval timed out twice despite user approval. These policies have Chrome API
  mocks, deterministic tests and real local HTTP coverage, not end-to-end browser
  blocking coverage. Real devices, screen readers and other browser engines were
  not tested. Validation servers were stopped, temporary pairing revoked, browser
  viewport overrides reset and the disposable UI database removed. The personal
  backup and screenshot remain.

The bounded Phase 2 Focus Shield extension introduced no Phase 3 feature,
device-wide blocker, browsing surveillance, cloud service, focus XP reward or
fabricated distraction event. Its real-browser blocking issue remains unresolved.

### Focus Shield 1.0.1: blocking diagnostics and rule ownership

This bug investigation confirmed enabled YouTube preferences, an open paused
session and previous successful two-rule receipts. The local server was initially
unreachable; after restarting it on the paired port, the installed extension
successfully fetched state and posted new two-rule receipts. An unavailable server
releases protection after the existing two-minute lease. That observation alone
does **not** explain the reported fresh-tab navigation while the popup said Active.
Real Chrome navigation remains unverified: computer-use was stopped because it
could not determine the browser URL safely.

Version 1.0.1 fixes two verified reconciliation defects: desired rules were reported
without a subsequent Chrome read-back, and every dynamic rule was removed during
replacement. Rules now use reserved IDs 1000001–1000050. Recognizable legacy rules
for cached/configured domains are migrated, while unrelated rules are preserved.
After installation, `getDynamicRules()` must match the desired rules before any
successful receipt or Active status is returned. Mismatch/rejection leaves
protection unconfirmed. The popup shows **Blocking rules installed: N**, counting
confirmed Shield rules, and displays unconfirmed rather than a stale count on error.

The condition remains `requestDomains: ["youtube.com"]` with
`resourceTypes: ["main_frame"]` and action `block`. Chrome documents that this
matches the exact request hostname and its subdomains, including `www` and `m`,
without matching `notyoutube.com` or `youtube.com.evil.com`. No `urlFilter` or
additional website host permissions are required with the existing
`declarativeNetRequest` permission. See the
[Chrome API reference](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest).
Only IDs changed; domain semantics, focus accounting and XP did not.

To update and retest without resetting data or pairing:

1. Run `npm run extension:build`; keep `npm run dev` running on the paired origin
   (including its exact hostname and port).
2. Open `chrome://extensions`, locate NEXUS Focus Shield, and click Reload. Confirm
   version **1.0.1** and that its unpacked path ends in `extension/dist`.
3. Open the popup, click **Sync now**, and check **Blocking rules installed: 2**
   for the YouTube preset with no overrides and an open session.
4. Try new navigations to `https://youtube.com`, `https://www.youtube.com` and
   `https://m.youtube.com`. Repeat during pause/break. End the overall session and
   sync: the confirmed Shield count should become zero and navigation be allowed.
5. If a fresh navigation still loads, inspect **service worker** from the extension
   card. The console logs pairing status (no secret), active-session detection,
   configured domains, generated count, read-back confirmation and sanitized Chrome
   API errors. Do not paste storage contents or pairing credentials into reports.

For unpacked extensions Chrome also provides a synthetic matching diagnostic in
that worker console; it makes no website requests:

```js
await chrome.declarativeNetRequest.getDynamicRules();
for (const host of ["youtube.com", "www.youtube.com", "m.youtube.com", "notyoutube.com", "youtube.com.evil.com"]) {
  console.log(host, await chrome.declarativeNetRequest.testMatchOutcome({
    url: `https://${host}/`, type: "main_frame"
  }));
}
```

With only YouTube selected, the first three should match its Shield rule and the
last two should not. These are manual verification steps, not a claim that real
Chrome blocking or this synthetic Chrome diagnostic has been executed here.
Automated coverage includes no-op/partial rule installation, rejected Chrome API
calls, unrelated-rule preservation, legacy migration, safe diagnostics, paired
worker execution under MV3 CSP and authenticated API-to-controller session lifecycle
integration using a disposable SQLite database.

## Phase 3A: consistency heatmap and weekly analytics

The read-only "/heatmap" and "/analytics" pages aggregate existing records. They
create no missions, reviews, focus slices, XP, distraction logs or cached totals.
There are no new dependencies, models, schema changes or migrations. The timer,
background-focus policy and optional Focus Shield are unchanged. The Shield
real-browser blocking issue remains unresolved and is outside this checkpoint.

### Heatmap and calendar

- The default period contains 13 Monday–Sunday weeks (91 dates), ending on this
  week's Sunday. Earlier nonoverlapping 13-week blocks, forward return and Current
  period navigation use calendar date keys. Future periods beyond the current
  week are rejected; future days in the current week remain neutral and Scheduled.
- All dates use the existing Asia/Kolkata utilities. UTC timestamps and local study
  date keys retain their distinct meanings. Server-loaded dates are passed to the
  client so hydration does not depend on the browser's date/timezone.
- Heatmap intensity is controlled by HEATMAP_THRESHOLDS in analytics-policy.ts:
  below 100 net XP = level 0 (neutral charcoal); 100–149 = 1, 150–199 = 2,
  200–299 = 3 (restrained emerald); 300+ = 4 (violet). Negative corrections also
  remain level 0. Intensity is not mission completion or the daily XP tier.
- Buttons provide a persistent day detail panel, not hover-only information.
  Touch targets are 44px; the grid alone scrolls on narrow screens, opens at the
  recent end and retains sticky weekday labels. Tab enters at
  the selected date; arrows move vertically by day/horizontally by week, Home/End
  select Monday/Sunday, and Enter/Space also select. Details include date, net XP,
  actual focus, mission ratios/titles/categories, distractions and classification.

### Mission, XP and day semantics

- Mission totals reuse getMissionProgress: exclude deletedAt and droppedAt records.
  Replacement recovery missions are ordinary active missions; replaced pending
  records retain their history but leave the denominator. Completion comes from
  persisted COMPLETED status on the currently attributed study date. A rescheduled
  completed mission moves its completion to its new date; it is not counted twice.
  A zero Must-Do denominator means 0%, and optional ratios also use 0% for no plan.
- Planned missions include the full selected week, including scheduled future
  days. Completed counts exclude future dates even if a future mission was marked
  completed. Weekly ratios are completed/total over that full board, rounded to
  whole percentages; they are not averages of individual daily percentages.
- Net XP is SUM(amount) across AWARD and REVERSAL entries on their stored dateKey.
  Corrections, deletion and rescheduling follow the existing XP ledger policy;
  transaction occurredAt is not substituted for the study date. Future study-date
  XP is excluded until that date arrives. No reward/level/streak formula changes.
- Daily tiers reuse the established thresholds: 100 Saved, 200 Productive, 300
  Strong, below 100 Lost. Only dates before today are finalized in weekly counts.
  Today is always In progress (with a tier-so-far where applicable). Future days
  are Scheduled and never Lost. All elapsed dates in the selected week, including
  dates without records, participate in finalized day counts.
- Current streak uses calculateStreaks and the net daily ledger across history,
  as of today, independently of the week currently being viewed.

### Focus, sessions, categories and distractions

- Focus is SUM(FocusInterval.activeMilliseconds) for kind WORK on its persisted
  dateKey, including already acknowledged work in ongoing/paused/early-ended
  sessions. Slices ending after the report's server time are excluded. No timer
  estimates, planned work, visible-tab duration, breaks, READY waits, pause time
  or unacknowledged tail are counted. Existing split-at-Kolkata-midnight slices
  keep their own dates even if the mission is rescheduled/deleted/replaced.
- Average work/session = this week's acknowledged WORK milliseconds divided by
  distinct sessions with positive WORK in this week. It includes partial/ongoing
  sessions and only this week's portion of cross-week sessions. No work means
  an unavailable average, not a fabricated session or duration. Completed session
  count is separate: status COMPLETED with endedAt inside the selected local week,
  no later than report time. A completed session need not complete its mission.
- Category distribution joins those work contributions to the linked mission's
  CURRENT category, including deleted/replaced missions. The schema snapshots
  titles, not categories: editing a category therefore reattributes its historical
  focus distribution. This limitation is stated on the page. Mission links are
  currently required; a defensive Unassigned bucket retains any contribution
  whose category lookup is unavailable. No unlinked-session feature was added.
- DSA completion is labeled DSA missions completed. Missions are not individual
  LeetCode problems; no solved-problem count is inferred.
- Distractions group only explicit Distraction rows by their stored Kolkata
  dateKey and enum type. No browsing history, Shield requests or blocked attempts
  are read. Most common types show ties honestly. Daily counts appear alongside
  work time; no unsupported uninterrupted-focus statistic is generated.
- Milliseconds are summed before display rounding. Displays floor to whole
  seconds below one hour; hour-long totals show hours/minutes. Source aggregates
  retain milliseconds; rounding never changes accounting or XP.

### Comparisons, data access and limits

- Analytics defaults to this Monday–Sunday week and compares the full previous
  Monday–Sunday week. The current partial week is explicitly labeled week so far
  versus a full prior week. Future weeks show plans but exclude activity and
  disable activity comparisons. Previous/Next/Current week links preserve scope.
- Differences are absolute current minus previous values. Completion changes use
  percentage points; percentage increases are never computed from zero. A previous
  week without any persisted plan, XP entry, work, completed session or distraction
  has no comparable baseline. Ratio comparisons require that priority's prior
  denominator; average comparisons require work sessions in both weeks.
- Six batched Prisma reads in one read transaction load missions, daily XP, work
  grouped by date/session, distraction counts, linked categories and completed
  session dates. No per-cell requests or raw heartbeat-slice downloads. Heatmap
  reads one 91-day range; weekly reports read the selected and previous weeks.
  The weekly streak uses one grouped historical XP read, matching existing rules.
- These are current-state historical views, not immutable daily snapshots: mission
  edits, rescheduling, deletions and XP corrections can revise past totals. No
  analytics totals are persisted. Pages refresh on navigation/reload and do not
  live-poll a running Focus timer. No Shield modifications, AI predictions,
  readiness scores, weekly planning/reviews, backup UI or Phase 3B/3C features.

### Phase 3A validation and manual verification

Checkpoint A is complete. Final validation ran sequentially, with each command
finishing successfully before the next began: Prisma generate, Prisma validate,
full Vitest suite (**341 tests / 22 files**, including 46 new analytics tests),
ESLint (zero warnings), strict app/extension TypeScript, and production build.
There is no migration for this checkpoint. Existing isolated migration regression
fixtures still replay all eight tracked migrations as part of the full suite.

Production in-app Chromium QA covered empty and populated persisted data, heatmap
previous/current periods, pointer day selection, arrow-key day/week movement,
weekly previous/next/current navigation, future-week exclusion and the no-prior-data
comparison state. Both pages were inspected at 1440px, 390px and 320px. Mobile
header/navigation labels, summary cards, day details, focus/category charts and
scroll containment were verified; only the heatmap container scrolls horizontally.
Recent-week initial scroll and sticky weekday labels were confirmed after rebuild.
No console warnings, hydration errors or other browser errors were observed.
Root redirect, every enabled route, invalid-date fallbacks and a future week
returned expected HTTP statuses. Native Chrome/Edge, real devices and screen-reader
software were not tested in this checkpoint; no extension interaction was attempted.

All writable browser QA used the disposable .qa/phase3a-ui.db, populated through
existing services with clearly labeled QA missions. No fake activity was added to
the personal database. Separate read-only checks on the actual configured database
matched weekly focus/XP/session counts and heatmap focus totals against independent
aggregates. Checksums confirmed every column/row in all eleven personal application
tables unchanged, with valid integrity/foreign keys. Focus, Shield, extension,
schema and migration file checksums also remained unchanged. QA server/tabs and
viewport overrides were cleaned up; the disposable UI database was removed.
Screenshots remain ignored in .qa/phase3a-heatmap-1440.png and
.qa/phase3a-analytics-1440.png. Their numbers are disposable QA data only.

To verify locally:

1. Start NEXUS with npm run dev (or npm run build, then npm run start). No database
   migration, pairing change or extension rebuild is required for Phase 3A.
2. Open /heatmap; choose a recorded day and compare its XP, mission titles and
   focus with the existing board/review. Use arrow keys plus Enter/Space and
   Previous/Current period navigation. Future cells should say Scheduled.
3. Open /analytics; browse Previous/Next/Current week. Compare work totals with
   saved Focus work, inspect the prior-week baseline and remember that the current
   partial week is compared with a full previous week. A zero denominator is 0%,
   and an unavailable session average is a dash rather than fabricated duration.
4. At phone widths, use the mobile navigation and scroll the heatmap inside its
   card. The page itself should not overflow horizontally. No Shield setup is
   required. Its unresolved browser-blocking issue remains outside this work.

No Phase 3B/3C feature, Focus policy change, Shield repair, AI integration,
problem tracker, analytics seed command or duplicated analytics model was added.

## Phase 3B: weekly planning and weekly review

- Open /week and choose Plan Week (/week?plan=1). The existing calendar/day view
  stays available. Seven compact day cards show Must-Do/Optional plans, remaining
  3+2 slots and total estimated minutes. Add/Edit reuse the existing mission form.
  Completed missions consume capacity; dropped/replaced ones do not. Empty days
  remain empty until you choose to plan them. Estimates are never focus credit.
- Manage pending mission offers Carry Forward, Reschedule, Drop and Replace. Carry
  Forward requires a destination after both today and the mission's current date;
  use Reschedule for today/earlier dates. Moving preserves the mission ID. The new
  planning actions reject completed missions and any mission with an open Focus
  session, including paused/break/READY states. Existing day-view behavior remains.
- Drop sets the existing droppedAt field, preserving history with no XP. Replace
  validates a differently titled new mission, checks destination capacity under
  the existing SQLite write lock, drops the original, creates its replacement and
  links both atomically. Any failure rolls everything back. A persisted unique
  replacement request ID makes retries return the FIRST saved replacement; later
  edits should use Edit on the new mission. Recovery lineage and focus slices stay
  linked to their original mission. No automatic carry-forward or task generation.
- Reviews now has Daily Review and Weekly Review navigation. Weekly reviews use
  Monday–Sunday Kolkata date keys, support current/past weeks, date/history
  navigation, and saving/editing before Sunday. Four optional responses are limited
  to 1,000 characters each. One unique Monday key is upserted under a write lock.
  Reflections award no XP and never generate missions.
- Weekly statistics reuse the analytics service, not stored snapshots. Current
  weeks are provisional; only elapsed days count toward finalized Lost Days. Work
  slices, XP corrections, mission denominators and distraction types retain their
  existing semantics. Pending lists also label future plans as Scheduled.
- Thoughts to Review reuses existing unreviewed Parking Lot records and its review/
  archive actions. It displays ten items at a time. Leave for Later hides an item
  only in the current review view; it stays unreviewed and returns on reopening.
  No thoughts are copied or converted automatically into missions.

Migration: 20261102100000_weekly_planning_reviews adds WeeklyReview and two nullable
Mission fields (replacementRequestId and replacedByMissionId), with unique indexes
and a self-reference retaining replacement lineage. It is additive. Prisma Client
was generated and the schema validated; db:deploy applied migration nine after a
consistent backup (location recorded in .qa/phase3b-backup.json). Core record counts,
SQLite integrity and foreign keys were checked. No personal database reset occurred.
For another checkout, run npm run db:generate and npm run db:deploy before starting.

Fast-mode validation: 73 tests across five relevant suites passed, including 13 new
planning/review/migration tests and existing mission/XP/analytics regressions. Strict
app/extension TypeScript and ESLint passed. The full regression suite and production
build were intentionally not rerun in this checkpoint. One interactive browser
smoke attempt failed because automation kernel assets were missing; no retry or
browser-access investigation was attempted. Three HTTP checks confirmed Plan Week,
Weekly Review and preserved Daily Review compile and render with HTTP 200 against
a disposable QA database. Interactive dialog/save/navigation behavior remains for
manual verification. Focus Shield and Focus accounting sources remain unchanged.

Manual check: start NEXUS, choose Week → Plan Week, add/edit a mission and use its
Manage pending mission controls. Check full destinations reject a move/replacement
and that completed/open-Focus missions are protected. Open Reviews → Weekly Review,
save a short reflection and reopen/edit that week. Mark a parked thought reviewed
or archive it, and verify Leave for Later keeps its Parking Lot status unreviewed.
The QA server/database are cleaned up; the pre-upgrade backup is retained. No Phase
3C setting, backup-export UI, final redesign or Focus Shield repair was implemented.

## Phase 3C: final V1 operation

- **Settings:** open `/settings` through desktop/mobile navigation. Save Focus,
  XP rewards and recovery defaults independently. All four supported focus presets
  and custom work (1–90 minutes) / break (1–30) retain Work → Break → Work. New
  sessions read the default; the Focus launcher can also save the next default.
  Active snapshots are never edited. Whole-number category XP rewards accept
  0–10,000; old awards and exact reversal amounts remain immutable. Recovery
  defaults contain three validated title/category/duration templates; existing
  activated plans and their missions are untouched. Timezone stays Asia/Kolkata.
- **Readability/accessibility:** larger Week labels and heatmap legend, stronger
  primary actions, compact mobile Daily Review cards and visible keyboard focus.
  Heatmap retains arrow-key day selection and native buttons. Native modal dialogs
  retain browser focus containment, focus return and Escape (except while saving).
  Mobile navigation closes on Escape and restores focus to its disclosure.
  Existing reduced-motion and labeled error/status regions remain. Interactive
  keyboard, mobile and screen-reader checks require manual verification when
  browser automation is unavailable.
- **Backup:** `npm run db:backup` uses the actual `DATABASE_URL` from the process
  environment or `.env`, resolved from the project root. It opens an existing
  local file, uses SQLite's consistent online backup API (including committed WAL),
  and verifies integrity, foreign keys, NEXUS tables and migration completion.
  Timestamp + UUID filenames in ignored `backups/` are exclusively reserved and
  never overwritten. Snapshots are standalone, with no required WAL sidecars.
  The command prints the successful absolute location and exits nonzero on error.
  No cloud service or new dependency is involved. Keep backups private: they
  contain study records and optional extension pairing material.
- **Restore:** see [safe manual restore](RESTORE.md). There is deliberately no
  automatic restore endpoint/command. Validate with
  `npm run db:verify -- --file "C:\absolute\backup.db"`; stop all servers/database
  users, make a pre-restore backup, stage and verify, retain original DB + all
  sidecars together, then rename the staged file and verify again before starting.
  Validation failures leave originals in place. Restore only known same-version
  backups; this is not a general schema-conversion tool.

Start from a fresh checkout: `npm ci`, copy `.env.example` to `.env`,
`npm run db:generate`, `npm run db:deploy`, then `npm run dev`.
For a production local server: `npm run build` then `npm start`.
Existing up-to-date installations need no new migration for Phase 3C.
No schema changes, personal-record edits, dependency additions, focus accounting
changes or Focus Shield repairs are part of this checkpoint.


Phase 3C validation: Prisma Client generation/schema validation passed; no migration
was required. Nine targeted settings/backup tests passed, followed by the full
363-test / 26-suite regression run. ESLint (zero warnings), strict app/extension
TypeScript and production build passed. One build was repeated solely to remove a
JSON named-import compatibility warning. The backup CLI was tested with disposable
configured SQLite files, including committed WAL content; a restored disposable
copy retained its mission and passed integrity/foreign-key checks. Personal data
was not reset, restored or edited by validation.

Browser smoke was attempted once and failed at tool initialization: missing kernel
assets (Windows error 3). No browser retries, visual/mobile assertions or screen-reader
claims were made. Final interactive V1 sign-off therefore remains pending:
1. Start NEXUS and open Today, Week, Plan Week, Focus, Heatmap, Analytics, Targets,
   Parking Lot, Daily/Weekly Reviews and Settings.
2. Save each settings section, refresh and check persistence. Verify an already
   open Focus session keeps its plan and historical XP/recovery records stay intact.
3. At 390px/320px, check navigation, card readability, no page overflow and mission
   action access. With keyboard, check Tab/focus, native dialog focus containment,
   Escape/focus return, heatmap arrows/day details and announced save/error regions.
4. Run db:backup regularly; follow RESTORE.md only after explicit replacement
   confirmation and stopping all database users. Never test restore on personal
   records just to verify this checkpoint.

Implementation and automated validation are complete. Phase 3/V1 final acceptance
is conditional on the remaining manual interactive checks. Focus Shield remains
untouched, optional and unreliable for real-browser website blocking. No work beyond
Phase 3C was started.
