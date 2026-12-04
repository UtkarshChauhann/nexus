# NEXUS — Three product phases

There are exactly three major product phases. Each phase is delivered through small,
explicitly authorized implementation checkpoints. A roadmap entry is not implemented
functionality.

## Phase 1: Foundation & Daily Mission Engine

- Foundation
- Responsive Obsidian Violet UI
- Daily and weekly missions
- Mission CRUD
- 3 Must-Do + 2 Optional enforcement
- XP transactions
- Levels
- Streaks
- Daily performance
- Placement targets and stages
- Optional IBM assessment starter target (editable; no automatic study sprint)
- Relevant tests

**Checkpoint A — Foundation:** Next.js, strict TypeScript, Tailwind theme, Prisma and
SQLite, responsive shell, Today empty state, minimal UI primitives, documentation,
and validation.

**Checkpoint B — Persistent Daily Mission Engine:** persisted mission creation,
editing, completion/reopening, soft deletion, explicit rescheduling, daily limits,
daily progress, a Monday–Sunday Week view, strict validation, and isolated tests.

**Checkpoint C — XP, Levels, Streaks & Placement Targets:** append-only XP awards
and linked corrections, validated persisted rewards, derived levels/daily tiers/
streaks, generic targets with one active selection, editable ordered assessment
stages, optional idempotent IBM starter, compact Today integration, daily Week XP,
preserving migrations and regression tests. This completes Phase 1.

Eight-day sprint generation is not implemented.

## Phase 2: Focus & Discipline Engine

- Focus Mode
- Configurable timers
- Focus session persistence
- Distraction tracking
- Parking Lot
- Save My Day
- Daily review
- Relevant tests

**Checkpoint A — Focus Mode & Persistent Focus Sessions:** mission-first immersive
timer, saved Work/Break/Work templates, server-acknowledged actual work, bounded
checkpoints, pause/resume/interval controls, safe refresh/background/tab recovery,
one open session, termination summaries, recorded time on Today, and isolated
tests. Mission completion and XP remain independent.

**Checkpoint B — Distraction Tracker & Parking Lot:** quick typed distraction
capture, optional notes, paused-work/controller validation and idempotent saves,
Focus thought input, persistent Parking Lot editing/review/archive/soft deletion,
status filters, basic session distraction summaries, preserving migration and
regression tests. Existing duration accounting and XP remain independent.

**Checkpoint C — Save My Day & Daily Review:** explicit editable recovery preview,
atomic and idempotent activation, capacity-safe pending replacements with retained
history, completed-work/XP/focus preservation, ordinary recovery missions, short
editable daily reviews, persisted objective summaries, date browsing, preserving
migration and isolated regression tests. **Validated and complete: Phase 2 is complete.**

**Bounded Phase 2 extension — Focus Shield:** optional Manifest V3 Chrome/Edge
website blocking, validated presets/custom domains, revocable local pairing,
authenticated state/receipt API, restart-safe reconciliation, bounded leases,
five-minute domain overrides and compact Focus integration. It preserves focus
accounting and all Phase 1/2 features. Automated and application QA are included;
real Chrome/Edge installation/blocking remains a manual verification step.

This extension does not create another major phase. Its real-browser blocking
issue remains unresolved, optional, and outside the Phase 3 analytics scope.

**Targeted Phase 2 correction — Background Focus:** visibility-independent page
heartbeats, a two-minute server accounting grace window for normal throttling,
immediate reconciliation on return, explicit pause/capture controls and bounded
sleep/crash recovery. Ledger integrity, session ownership and optional Focus
Shield behavior remain intact. No extension heartbeat or new product phase.

## Phase 3: Insights, Planning & Final Polish

**Checkpoint A — Consistency Heatmap & Weekly Analytics: complete.** Enabled
Heatmap and Analytics navigation; 13-week Monday–Sunday contribution grid,
keyboard/touch day details, historical periods, weekly KPIs/comparisons,
acknowledged focus by day/category, explicit distraction counts, finalized daily
classifications and the existing current streak. Read-only batched aggregation;
no schema changes or duplicated totals. Validated with 341 tests, sequential
Prisma/lint/type/build checks and production browser QA at 1440/390/320px.
Focus accounting and optional Focus Shield remain unchanged. Its unresolved
real-browser blocking issue is outside this checkpoint.

**Checkpoint B — Weekly Planning & Weekly Review: complete.** Plan Week extends
the existing seven-day calendar with compact lists, remaining slots, estimated
minutes and reused mission forms. Pending missions can be explicitly carried,
rescheduled, dropped or replaced through serialized transactions. Replacement
retains lineage and deduplicates request retries. Completed/open-Focus missions
are protected by the new actions. Weekly Review uses live analytics, four optional
responses, one persisted review per Monday, history navigation and existing Parking
Lot review/archive actions. Targeted tests, Prisma migration, TypeScript and ESLint
passed; HTTP smoke checks rendered all new views. Interactive browser QA was
unavailable because the automation tool's kernel assets path was missing.

**Checkpoint C — Final V1 Stabilization: implemented and automated validation
passed; manual interactive acceptance pending.** Settings reuses AppSettings and existing validators for new-session focus
defaults, future category XP rewards and three recovery templates. Existing
snapshots/ledgers/history stay intact. Compact readability and keyboard-focus
refinements preserve the Obsidian Violet UI. Consistent SQLite online backup,
integrity verification and a cautious offline manual restore procedure provide
local data safety without new dependencies or migrations. Focus Shield remains
optional and unresolved; no extension or focus-accounting changes were made.
Interactive browser/mobile/accessibility sign-off is pending manual verification
because the browser tool failed to initialize. This is the final V1 checkpoint,
not another major phase.

- Contribution heatmap
- Weekly analytics
- Focus/distraction insights
- Weekly planning
- Weekly review
- Settings
- Data backup/recovery guidance
- Responsive polish
- Accessibility testing
- Regression testing
- Final stabilization


Final V1 validation: Prisma generation/validation, nine targeted tests, all 363
regression tests (26 suites), zero-warning ESLint, strict TypeScript and production
build passed. No migration/dependency additions or personal-data replacement.
Backup/WAL consistency and restore-copy integrity were tested on disposable files.
Browser initialization failed once (missing kernel assets); no retries. Manual
responsive/keyboard/settings-save smoke remains pending, so unconditional Phase 3
completion is not claimed. See README and RESTORE.md. No additional work started.
