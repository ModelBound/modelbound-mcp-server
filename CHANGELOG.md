# Changelog

## 0.10.0

### Added
- `check_harness` accepts a `path` and checks a local skill with no account.
- `modelbound-mcp --version`.
- Tests of the platform tools with a plan, without one, with a rejected key and with no connection, and of every conversion between formats.
- Tests on macOS, Windows and Linux, including a clean install and a real server start.

### Changed
- `lint` fails on unsafe instructions, the same as `modelbound check`.
- Tools that need the platform say so, and name the ones that don't.

### Fixed
- `check_harness` with a `skill_id` returns the platform's answer. It always said there was no result.
- A refused or failed platform call says why in one sentence.
- Files with Windows line endings are read correctly.
- `lint <folder>` no longer skips `.agents`, `.github` and `.amazonq`.

## 0.9.0 — 2026-10-13

### Added
- `skills.flightCheck`: offline Flight Check safety scan for a file path or raw content. Same rule ids as the CLI `mb check` and the ModelBound web app. Zero AI cost.


## 0.8.0 — 2026-10-11

### Breaking
- Removed the numeric 0–100 trust score. `skills.trust` is now `skills.checks` and returns `checks: { status: "pass" | "warn" | "fail", critical, warnings, info }` plus findings.
- `skills.lint` and `skills.readLocal` return `checks` instead of `trust_score`; served payloads return `findings` instead of `trust`.
- Review approval stores `approved_checks` instead of `approved_trust`. Local confidence history tracks open-issue counts (`latest_issues`, `issues_delta`).
- `pipeline.config` no longer documents `min_trust` / `enforce_trust`; publishing is blocked by failing tests, blocking findings, or latency only.

## 0.7.3 — 2026-10-11

- `report_run` steps accept `kind: "decision"` (and `agent`) with `decision` label and `confidence`, for decision skills tested on fast engines like TypeSafe Jev. Labels only, never inputs.

## 0.7.2 — 2026-09-27

- `report_run` steps accept `span_id`, `parent_span_id`, and `started_at` so multi-agent runs keep their tree and parallel timing.

## 0.7.1 — 2026-09-27

### Fixed
- Restore **pipeline**, **skill ops**, **workspace**, and **eval** tools in the stdio server registry (regression in 0.7.0).
- Centralize registration in `toolRegistry.ts`; apply optional `traceWrap` on cloud-backed tools.

### Added
- Registry parity tests vs **modelbound-cli** surface; harness unit tests; smoke checks for `check_harness`, outcomes, and `report_run`.
- CI runs `test:e2e` (anti-slop); `docs/PARITY.md`.

## 0.7.0

### Added
- `report_run` — self-report a finished agent run; each step is tied to the skill and version that shaped it.
- Opt-in automatic summary spans for ModelBound tool calls (`MODELBOUND_TRACING=1`). No prompts, outputs or arguments are sent.

## 0.6.0

### Added
- `check_harness` — ask whether a skill is cleared to run unattended across the four harness pillars (context, permissions, guardrails, verification).
- `presets/harness.json` — cautious / balanced / autonomous gate, approval and budget presets.

The Safety result also rides along in existing pipeline-status output, so `mb pipeline` and the IDE panels pick it up with no change.

## 0.5.0

### Added
- `skill.report_outcome` — report whether a skill worked (worked | partial | failed) plus a failure category (ignored_rule, out_of_scope, wrong_tool, hallucinated, wrong_format, too_vague, other).
- `skill.reliability` — read per-skill reliability over a rolling window.

Reports feed the ModelBound feedback loop: repeated failures are grouped, diagnosed, and turned into a proposed edit plus a regression test you accept or reject.

## 0.4.0

### Added — token optimization & Skill Development Pipeline

Bring the optimization and pipeline features that previously required the
ModelBound web UI directly into any MCP client (Cursor, Claude Code,
Windsurf, custom agents, the new `modelbound-cli`).

New tool group `optimization.*`:
- `optimization.run` — run token optimization on a skill/file; preview diff
  or apply in place (creates a new version).
- `optimization.suggestions` — list pending suggestions.
- `optimization.apply` — apply one or more suggestions by ID.

New tool group `pipeline.*`:
- `pipeline.run` — run the full Skill Development Pipeline
  (lint → trust → test → benchmark → optimize).
- `pipeline.status` — poll a run by ID.

New `skill.*` tools:
- `skill.test` — run the test suite against the current or a specific version.
- `skill.benchmark` — head-to-head benchmark (tokens, cost, pass rate, latency).
- `skill.versions` — list versions newest-first.
- `skill.restore` — restore to a previous version (non-destructive).
- `skill.diff` — unified diff between two versions.

All new tools are cloud-backed and require `MODELBOUND_API_KEY`.

## 0.3.0

- Initial public release with local validate/lint/diff/convert and cloud
  pull/push/list/search.
