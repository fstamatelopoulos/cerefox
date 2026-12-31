# Cerefox Implementation Plan

> **What this doc is — read this first.** `plan.md` is the project's primary
> **cross-session hand-off artifact** and high-level progress record. Its main
> consumer is the *next* AI dev session (and any human adopter following along):
> read it to understand where the project is and what's next *before* touching
> code. It tracks history and progress at a higher level than git — the "why"
> and "what next", not every commit.
>
> **How to use it:**
> - **[`## Current Focus`](#current-focus) is at the top.** It is the live status
>   and what's next; the active iteration follows it. Closed iterations move to
>   [`plans/history.md`](plans/history.md), so this file stays short enough to read
>   in full. (It was one 4,500-line file with the live status at the very bottom
>   until 2026-08-09, when an automated edit searching for that heading matched
>   this very sentence instead and truncated the entire history. Restored from
>   git; the split is the durable fix.)
> - **Keep it current — this is non-negotiable.** Whenever work starts, completes,
>   or is re-scoped, update the relevant iteration entry **and** the `Current Focus`
>   block in the same session. A stale `plan.md` silently breaks the next session's
>   hand-off; treat updating it as part of finishing the work, not an afterthought.
> - **It is not the changelog.** Release-by-release notes live in
>   [`CHANGELOG.md`](../CHANGELOG.md); design rationale lives in `docs/specs/`.
>   Link those rather than duplicating them here (duplicates rot).
>
> **Approach**: iterative and agile — each iteration delivers working functionality.

---

## Current Focus

**2026-12-31: 1.25.6 shipped (no schema change; #397, #400).** Security release:
minimatch 11.0.25 (five advisories, lint tooling only), with brace-expansion's
override floor raised to ^5.1.6 because 11.0.25 declares it. Held back: #395
(TypeScript 7), #398 (hono 5, still blocked by the MCP SDK), #399 (diff 10).

**2026-12-28: 1.25.5 shipped (no schema change; #393, #396).** Security release:
es-toolkit 1.53.1 (high, but reached only through recharts, which never calls
`template`), postcss-selector-parser 7.1.8 (build tooling), hono 4.13.28 with
`@cerefox/memory`'s own minimum at 4.13.26 (npm installs do not see the root
override), MCP SDK 1.32.3. Held back: #394 (hono 5; the MCP SDK still requires
hono 4, and the 4.x line still gets patches) and #395 (TypeScript 7, a
compiler-only major; do it as its own change). Staging: package 510, remote MCP
28/28, Playwright 44 against the released daemon, EF v1.25.5. Pending: Cerefox
Local and production upgrades; `/usr/local/bin/node` still 26.13.1.

**2026-12-20: 1.25.4 shipped (no schema change; #391, #392).** Security release:
Node 26 floor 26.15.1 (V8 `JSON.parse` use-after-free; Node 24 unaffected, the
web image stays on 24.24.0), semver 7.8.6 / 6.3.2 in the repo and the Cerefox
Local lockfile, plus the Dependabot minor/patch batch. Held back: #390 (hono 5),
because the root override pins hono 4, so its CI never ran on 5, and the MCP SDK
still requires hono 4; revisit when the SDK allows 5. Staging (restored after
a free-tier inactivity pause): package 510, remote MCP 28/28, Playwright 44
against the released daemon, EF v1.25.4. Pending: Cerefox Local and production
upgrades, and the host's Node (26.13.1, below the 26.15.1 floor).

**2026-12-11: 1.25.3 shipped (no schema change; #385-#388).** Security release:
Node floor 24.24.0 / 26.15.0 (December 7 releases; `MIN_NODE` + doctor),
protobufjs 7.6.6, cross-spawn 7.1.1, minimatch 11.0.10, plus two Dependabot
batches. Staging: package 513, remote MCP 28/28, Playwright 44 against the
released daemon, EF v1.25.3; the published web image runs Node 24.24.0.
Pending: Cerefox Local and production upgrades, and the host's Node (26.13.1,
below the new floor; doctor warns).

**2026-12-05: 1.25.2 shipped (no schema change; #382, #384).** Security and
dependency release: hono 4.13.23 (three advisories), cross-spawn 7.1.0,
minimatch override 11.0.8, plus the Dependabot minor/patch batch. Two more
advisories (cross-spawn < 7.1.1, minimatch <= 11.0.9) appeared right after the
cut and are fixed on main (#385) for the next release. Staging: package suite
513 pass, remote MCP 28/28, Playwright 44 against the released daemon, doctor
green (EF v1.25.2). Cerefox Local and production upgraded to 1.25.2 (both
backed up first). Next: the Node 24.x security release on Dec 9 (web image
`MIN_NODE`, host Node), then #380 relations.

**2026-11-24: 1.25.1 shipped (no schema change).** A tab opened before an
upgrade failed Word/PDF downloads with a raw "Failed to fetch dynamically
imported module" (#381): the shell is now served `no-cache`, hashed assets
`immutable`, and a stale-bundle error asks for a reload. Also carries the Custom
GPT docs removal and the chunk-size note. Staging: package suite 510 pass,
remote MCP 28/28, Playwright 44 against the released daemon, doctor green
(EF v1.25.1). Production upgrade pending the maintainer's go-ahead.

**2026-11-23: 1.25.0 shipped (no schema change; PR #379).** ChatGPT is
officially supported again: on the web, in the desktop app and in the mobile
apps it connects to `cerefox-mcp` as a custom MCP server over OAuth, with its
own pre-registered client (#326, docs only; verified with reads, writes and
partial edits). Every search mode runs its own search and unknown modes are
errors (#377, iteration 56); the local model download is locked, verified and
self-repairing (#367); both MCP servers report title, website and icon; the
release script's EF paths derive from the bundler's list; `guides ingest
--author`; Dependabot #378/#372. Rolled out to staging (full suites,
Playwright, remote MCP), Cerefox Local and production (backed up first);
doctor green everywhere. The cut needed `--accept-history-edit=v1.24.0`: two
old CHANGELOG entries were edited on purpose to remove private details.
Open: #129 (non-English FTS), #328, #350. On main for the next release: the
Custom GPT setup docs and the GPT Actions OpenAPI rule are removed (OpenAI retires
Custom GPTs on 2026-12-11; the primitive Edge Functions stay for direct HTTP).
**Next (near term): finish document relations, #380.** Decision 2026-11-23:
the dormant phase 1 (roadmap item 4 below) gets finished, not removed. Agents
and people already ask to record relations in metadata, which nothing validates
or keeps consistent. Needs a review against what shipped since, a web UI, CLI
parity and a decision on the `relations_enabled` default.

**2026-11-22: 1.24.0 shipped, search returns each document's best passages
(iteration 55, #375, PR #376, contributed by @ivanursul; schema 0.23.0).** A
third result shape for `cerefox_search` (`content: "matches"`), `cerefox search`
(`--content matches`) and `/api/v1/search` (`content=matches`): the default
documents in the same order, each with only its best-matching chunks, best
first, up to `max_passage_chars` (default 1,500), chosen in
`cerefox_search_docs`. An over-cap best chunk becomes an excerpt around the
query's terms; a cut below the chunk size is flagged. Equal scores are now
ordered by document id. Verified on staging (default output identical to
0.22.0, live and remote-MCP suites, Playwright, benchmark floors), two Codex
review rounds; rolled out to staging, Cerefox Local and production. Plan:
[`plans/iteration-55-search-passages.md`](plans/iteration-55-search-passages.md).
Open: #377 (MCP `mode: semantic` runs the docs search), Dependabot #371 and
#372 (tested, safe to merge). Follow-ups: no command re-chunks a store at a
new `CEREFOX_MAX_CHUNK_CHARS` (`server reindex` only re-embeds);
`cut_release.ts`'s `EF_SOURCE_PATHS` should derive from `SHARED_SUBTREES`;
`guides ingest` takes no `--author`.

**2026-11-21: 1.23.4 shipped, a Cerefox Local installer fix (#373, PR #374).**
Piped into `sh` with `--local-embedder` (the documented form), `install-local.sh`
stopped after the model warmup with exit 0, because the warmup's `docker exec -i`
read the rest of the script from stdin; `cerefox-local` was never put on PATH.
Also fixed: an exit status of 1 after a successful install when no shell
completion was wired. A new test pipes the real installer into `sh` against a
fake `docker`. Verified from the published release asset against a throwaway
container, and on staging (client 1.23.4, doctor green except the Edge Function
version stamp, Playwright 43 passed). Open: #377 (`cerefox_search` mode
`semantic` runs the docs search), #375/#376 (an external contribution:
`content: "matches"`), Dependabot #371 and #372 (tested on staging, safe to merge).

**2026-11-14: 1.23.3 shipped, iteration 54, the Local image's embedder moves to
transformers 4.x (#300, PR #370).** Published images (arm64 and amd64) carry
transformers 4.3.2, onnxruntime 1.30.0 and sharp 0.35.5; a Cerefox Local
upgraded in place (backup first): doctor green, cached model reused, search
working, no telemetry queue. The image ran
transformers 3.8.1, which needs `sharp ^0.34`, so it shipped three HIGH `sharp`
advisories (unreachable: text only). It now runs transformers 4.3.2 and
onnxruntime 1.30.0, the main lockfile's versions; the runtime audit is clean and
a new test keeps the two lockfiles together. Measured on arm64 and x64
(throwaway containers, the calibration benchmark, plus a copy of a real store):
an upgraded store searches at or above the old runtime, so no reindex. Two nomic
floors moved for one knife-edge query (reason in the vocabulary README). Plan:
[`plans/iteration-54-local-transformers-4.md`](plans/iteration-54-local-transformers-4.md).

**2026-11-12: 1.23.2 shipped, iteration 53, Edge Function deploys under
Supabase CLI 3 (#363).** Since CLI 3.0 every `server deploy` of the Edge
Functions failed, a person's in a terminal too. `--yes`, or answering the deploy
prompt at a terminal, is now passed on as the Supabase CLI's consent (Supabase's
own guidance); the CLI is pinned at 3.1.0. Rolled out to staging (Playwright 43,
the maintainer's terminal deploy and the piped-input refusal both checked), a
Cerefox Local and production (client 1.23.2, schema 0.22.0, Edge Functions
1.23.2 deployed by the maintainer; doctor all green). Announced on Discord with
1.23.0 and 1.23.1. Plan:
[`plans/iteration-53-supabase-cli-consent.md`](plans/iteration-53-supabase-cli-consent.md).

**2026-11-11: 1.23.1 cut, iteration 52, Node 24.22.3 security floor (#368).**
The web image requires Node 24.22.3 (HIGH fixes in tls, http, http2) and
`doctor` warns below the floor (24.22.3 on Node 24, 26.13.1 on Node 26);
Cerefox Local (Bun) is unaffected. Takes Dependabot #365 and #366. Cut once
Docker Hub's `node:24-slim` carried 24.22.3; the published web image runs it.
The first publish dispatches failed at startup on a GitHub-side error and went
through on fresh dispatches. Rolled out to staging (Playwright 43) and a Cerefox
Local; production stays on 1.22.2 until the maintainer upgrades it (1.23.0's
migration 0037, then the Edge Function deploy, which the maintainer runs).
Plan: [`plans/iteration-52-node-security-floor.md`](plans/iteration-52-node-security-floor.md).
Also filed: #367 (concurrent first use corrupts the local model download).

**2026-11-07: 1.23.0 cut (#364), iteration 51, a complete audit log (schema
0.22.0).** Rolled out to staging (client, schema, web daemon; Playwright 43
against it) and the maintainer's Mac Local (0037 on boot). Pending, by the
maintainer: the Edge Function deploy on staging and production (agents are
refused, #363), then production and the LAN host. Opus review: two rounds,
merge; restore name clashes fixed in between. Every content write records an entry in the same
transaction (memberships, restore, retention, reindex were missing); entries
keep document and version ids after a purge (FKs dropped); `purge` is its own
operation; `details` + `txid`, read by `cerefox_audit_changes` (a gap-free
position, exposed as `after_position` on `cerefox-get-audit-log`); a
source-scan gate. Also `backup create --keep` and the scheduled-backups guide.
Plan: [`plans/iteration-51-audit-completeness.md`](plans/iteration-51-audit-completeness.md).
Next after the release: the one-way sync design (draft on the local branch
`design/one-way-sync`, not pushed), and the model-download corruption issue.

**2026-11-02: 1.22.2 cut (#357, #358).** Dependency release. (1) #358: Postgres.js 3.4.9 →
4.0.0 (drives `server deploy` and every Local boot); the doctor check's import is typed for
v4's default export. Verified on staging (schema deploy, doctor) and on throwaway Local
containers: fresh boot, upgrade boot, and a v1.18.0 store applying 0035 and 0036. (2) #357:
17 minor/patch bumps, except `onnxruntime-node` stays at ^1.21.0 so the lockfile keeps the
one copy transformers pins; dependabot.yml now ignores it. Opus review: merge. Rolled out:
staging (client via `--prefix`, schema, web daemon), Mac Local, production (backup first,
client, schema, web daemon). EFs not redeployed: unchanged since 1.22.0, and the Supabase CLI
now refuses `functions deploy` from an agent without its own consent (deploy them by hand
when an EF change ships). Follow-ups: two live tests time out on a store with many projects
(`list-docs … at scale`, 30 s) and in `pipeline-update`'s cleanup hook (bun's 5 s hook
default), which left fixtures behind on staging (purged).

**2026-11-02: 1.22.1 cut (#361).** (1) #359: `cerefox-local backup create` wrote inside the
container, so an upgrade's recreate deleted the snapshot; the image now sets
`CEREFOX_BACKUP_DIR` into the data volume and the host script copies each snapshot to
`~/.cerefox/local/backups`; `backup restore` copies a host file in. (2) #360: inside a
container the update badge and CLI notice no longer say `cerefox-local upgrade` (only a CLI
reached through that script gets it); `/api/v1/version` gains `update_available`. Opus review:
merge, Low items folded in. Verified on a throwaway container built from the branch (backup,
recreate, restore). 1.22.0 is now on production (client, schema no-op, 9 EFs, web daemon
restarted). README gained a LAN/Synology section. Next: Mac Local to 1.22.1, then the
reference LAN host (maintainer). The EF code is unchanged since 1.22.0 (EF_LAST_CHANGED).

**2026-11-01: 1.22.0 cut (#354, #355, #356).** (1) Iteration 50 (#351): on a gated Cerefox
Local, `/rest/v1` swaps a valid API key for the container's internal JWT, so the CLI and the
local MCP work against a Local on another host; LAN guide gains the CLI section and a
Synology section (#350). Plan: `docs/plans/iteration-50-rest-key-swap.md`. (2) #352: CLI hints
and help name the command the user types (`CEREFOX_PROG_NAME`, settable in an environment's
`.env`; else the explicit `CEREFOX_CONFIG_DIR=<dir>` form). (3) #353: the audit log shows what a
config or project change did; labels `(setting)` / `(project)`. Codex: per-PR rounds plus one
release review, all findings fixed. Rolled out: staging (client, schema no-op, 9 EFs, web
daemon): package 460/3 + 3 test-isolation failures fixed on main (7c0bd72), Playwright 42/1,
remote MCP 26/0, config-change audit checked on CLI and remote MCP. Mac Cerefox Local
upgraded: doctor clean, smoke-auth PASS on the published image, read-only checks.
Production not yet upgraded. Open: `cerefox-local backup create` writes inside the
container, so an upgrade's recreate discards it; the reference LAN host still runs the
pre-release image (move to the published v1.22.0).

**2026-10-31: 1.21.0 cut (#349, plus Dependabot #344/#345).** The document Download button becomes a
menu: Markdown, Word (.docx) or PDF, converted in the browser (`frontend/src/lib/export/`,
`docx` and `pdfmake` loaded on demand; the main bundle grew about 2 KB).
Also on the branch: `minimatch` 11.0.3 override (GHSA-g3hv-75wg-m249, dev-only).
1.20.0 rolled out 2026-10-30: staging, production and the Mac Cerefox Local upgraded
(backups first), both web daemons restarted on 1.20.0. Staging package 440/3/0, Playwright
42/1, EF + remote MCP 49/0; Local (published image, throwaway copy) package 440/0, Playwright
39/1 with the 3 known data-dependent failures.

**2026-10-27: iteration 49 on `feat/lan-web-key`, for 1.20.0 (#346).** The web UI on a gated
server: prompt for the API key on a Cerefox 401, keep it per origin, send it as a Bearer
header; LAN/NAS docs for Cerefox Local; a supported web-only image. Design:
`docs/specs/lan-web-access.md`. Plan: `docs/plans/iteration-49-lan-web-access.md`.
**2026-10-30: merged (#348) with #347 (the keyless browser guard) and the qs pin; 1.20.0 cut.**
Accepted on the reference LAN host (browser prompt, key, data). Verified on staging (package
440/3/0, Playwright 41/1 incl. the gated project) and on a throwaway Cerefox Local container
built from the branch (package 440/3/0; Playwright 38/1 with 3 failures that reproduce
identically on v1.19.6 against a fresh Local store: data-dependent tests, not regressions).

**2026-10-16: #335 on `fix/335-local-embedder-memory`, for 1.19.0.** ONNX CPU arena off,
`CEREFOX_ONNX_BATCH` default 4 → 1 and forwarded by `cerefox-local`, an s6 `finish` script
that names an out-of-memory kill. Measured in a throwaway container capped at 3 GB:
v1.18.0 was killed on token-dense 20k-char documents; the branch image peaks ~1.5 GB,
idles ~0.4 GB, no kill; batch 1 is not slower. Memory figures in `setup-local.md`.

**2026-10-16: #333 on `feat/333-metadata-revision` (schema 0.21.0), for 1.19.0.** Migration
0036: `metadata_revision` + trigger, audit `metadata_before/after`. Shared SQL helpers
`cerefox_metadata_apply` / `cerefox_check_metadata_revision`; content updates merge
metadata; replace needs the token; the web edit form replaces with the revision it loaded.
Verified on staging: live suites 68/0 (incl. the new metadata-revision suite), web
integration 50/0, Playwright 30/1-skip (incl. 3 new edit-form metadata tests), EF +
remote MCP 49/0. Codex review: round 1 found 2 real Highs (edit-page token capture, EF
null param) and 4 Mediums, fixed; round 2 clean. Merged (#336).

**2026-10-17: #334 Codex review follow-up, merged (#338), schema 0.21.1.** A create that
loses the duplicate race now RAISES `CEREFOX_DUPLICATE_CONTENT` (23505) instead of returning
`skipped`: a 1.18 client never read `operation` and would have replaced the winner's
projects. Current clients map it to a skip; the pre-0.20.0 constraint maps to a deploy
instruction; the web Ingest page shows duplicate skips; restore's lookups are exact and
paged. Two Codex rounds. Staging: package 420/3/0, EF + remote MCP 49/0, Playwright 31/1.
1.19.0 cut 2026-10-17; 1.19.1 the same day (the /edit metadata token accepted again as last-write-wins with a warning, #339). 1.19.2 (2026-10-19): the update notice moved to a header badge (#341), and `api.md` gained the metadata token. 1.19.3: `cerefox guides` found no docs inside Cerefox Local (#342). Staging and the shared Cerefox Local on 1.19.3. Next: production upgrade from 1.18.0 (backup taken 2026-10-19), when the maintainer is present.

**2026-10-12: #332 on `fix/332-content-uniqueness` (schema 0.20.0), for 1.19.0.** Migration
0035 drops `cerefox_documents_hash_unique`; the duplicate check moves into
`cerefox_ingest_document`'s create path (live documents only, advisory lock on the hash,
returns operation `skipped`), and the callers' pre-checks ignore the trash. Updates,
restores and `migrate-format` never de-duplicate; `backup restore`'s hash match follows
the create rule. Verified on staging: live ingestion/write/partial-edit suites 45/0 (the
three new #332 tests ran), EF suite 23/0, web ingest + acceptance 20/0, a local-MCP
create/trash/re-create probe. Next: #333 (metadata token + history, Part A then B), same
release.

**2026-10-12: on `main`, unreleased:** dependency bumps #330 (GitHub Actions) and #331
(17 minor/patch updates incl. hono, Mantine, supabase-js, Playwright 1.64, which needs
`bunx playwright install chromium`), verified on staging (package suite 402/0,
Playwright 27/1) and installed there from a `main` build. No release planned until the
next user-facing change; #300 and #328 deferred.

**2026-10-08: v1.18.0 IS RELEASED** (client 1.18.0, schema 0.19.0, EF v1.18.0).
Contents: the update notice (#323), doctor `chunks` row, HNSW indexes dropped
(migration 0034, #328 for large stores), hint fixes (#321), the advisories (#322), and
the ChatGPT Custom GPT retirement docs (#326/#327).
- **Staging** (installed package): `server deploy` (9 EFs), doctor green; EF + remote
  MCP 49/0; Playwright 27 passed, 1 skipped. Before the cut: benchmark reproduction
  exact with identical live metrics before/after the migration; package suite 402/0.
- **Cerefox Local** upgraded with `cerefox-local upgrade`: data and config unchanged,
  schema 0.19.0, doctor green.
- **Production** upgraded through the normal path (`backup create`, `self-update`,
  `server deploy`, web restart, `doctor`): doctor green, no HNSW index left.
- Next: #326 Phase 2 (ChatGPT OAuth connector on staging).

**2026-10-06: merged to `main` for the next release (1.18.0), unreleased:**
- #324: "a newer release is available" (#323). npm `latest`, cached a day in the
  state dir, refreshed only by `web` / `mcp` / `doctor` / `self-update`; shown as a
  CLI stderr line (TTY, once a day), a `doctor` `updates` row and a web footer note;
  `/api/v1/version` gains `latest` + `update_command`; opt out with
  `CEREFOX_NO_UPDATE_CHECK`. Also fixes `self-update` offering to downgrade a newer
  prerelease.
- #321: hints that named renamed verbs (the schema banner's `deploy-server`, the
  first-run `cerefox ingest`), plus a guard test derived from `RENAMED_VERBS`.
- #322: the 2026-10-06 audit advisories (four fixed, `sprintf-js` and one image-only
  `sharp` accepted; see `docs/specs/security-audit-1.0.md`).
CHANGELOG `[Unreleased]` carries all three.

**2026-10-08: 1.18.0 vector-index work done on a branch (schema 0.19.0).** Migration
0034 drops `idx_cerefox_chunks_emb_primary` / `_emb_upgrade`; `doctor` gains a
`chunks` row (warns past 100k current chunks); #328 tracks large-store support; the
`src/cerefox/db/` comment spelling pass rode along. Verified on staging before the
cut: migration applied, indexes gone, benchmark reproduction exact (147/147) with
identical live metrics before and after, floors hold, package suite 402/0. Also
#326 (ChatGPT after Custom GPTs) Phase 1 docs merged in #327.

**2026-10-04: every environment is on v1.17.4, production included** (client 1.17.4,
schema 0.18.2, EFs v1.17.3, which is current since 1.17.4 only moved the label; doctor
green). Nothing is in flight. Next: 1.18.0 (below), when the maintainer says start.

**2026-10-02 (later): v1.17.4 IS RELEASED, verified on staging; Cerefox Local
upgraded.** Score ring colors are now relative to the best confident result of the same
search (green ≥ 90%, yellow ≥ 60%, faint below, below-confidence results dimmed); the
number stays absolute. 1.17.3's fixed bands failed on short and name queries, whose
perfect hits score only ~0.4-0.5. Frontend-only; production needs `self-update` and a web
restart (`server deploy` is optional, since only the EF version label moved).

**2026-10-02: v1.17.3 IS RELEASED, verified on staging, and Cerefox Local is
upgraded; the search announcement is posted on Discord.** 1.17.3 adds score rings
colored against the scores of correct results (OpenAI 0.55 / 0.35; local provisional
0.65 / 0.45; below-confidence results dimmed) and an `embedder` field on
`/api/v1/search`. It also extends the search study with the rejected partial-credit
experiment, and makes spelling American across docs and comments. The `src/cerefox/db/`
SQL comments are deliberately left until the next schema change, because changing them
would force a redeploy prompt.

Verified on staging (released package, `server deploy`, 9 EFs):
- `doctor` green; floors and reproduction exact;
- package suite 380/0; EF + remote MCP 49/0; Playwright 27 passed, 1 skipped;
- real-data ranking unchanged from 1.17.2.

Production: the maintainer upgrades.

**Next: 1.18.0, drop the vector indexes.**
- Search has scanned exactly since 1.17.1, so the HNSW indexes are unused, cost writes
  and storage, and degrade with version churn.
- Measured on a 1-CPU / 1 GB local Postgres with synthetic clustered vectors (top-500
  candidates):
  - exact scan: 2 ms at 2k chunks, 15 ms at 10k, 56 ms at 50k, **181 ms at 100k**, so
    NFR-2.3 is met;
  - default-configured HNSW: recall@250 falls to 65% at 25k and 27% at 100k, and it is
    slower than exact at 50k+.
- Plan:
  - a migration drops `idx_cerefox_chunks_emb_primary` / `_emb_upgrade`;
  - `doctor` reports the chunk count and warns past ~100k;
  - an issue tracks large-store support (an adaptive index path, configured for
    candidate count and filters, measured on real data when a store nears that size);
  - the SQL comment spelling pass rides along.

**2026-10-01 (later): v1.17.2 IS RELEASED AND VERIFIED on staging and Cerefox
Local; production (on 1.17.0) awaits the maintainer, going straight to 1.17.2**
(`cerefox server deploy`: schema 0.18.2, EF v1.17.2). Fixes to 1.17.0, both found on
real data rather than the synthetic vocabulary:
- **1.17.1:** exact vector candidates (the HNSW index could answer the RPC's bare-distance
  ordering), plus the resumable model download (#314);
- **1.17.2:** `min_term_coverage` 0.66, because 0.67 meant three of three.

The real-data study (aggregates) is in the maintainer's KB, project Cerefox, and is
deliberately NOT in the repo. `search_alpha` stays 0.7 (0.6 was indistinguishable).

Verified on 1.17.2:
- **Staging:** floors and reproduction exact; package suite 380/0; EF + remote MCP 49/0;
  Playwright 27 passed, 1 skipped; live defaults equal the study's measured condition in
  every query family.
- **Fresh Local, no warmup:** the first write downloads the model in-request; nomic floors
  hold.
- **Both Local containers:** data identical after the upgrade.

Process changes:
- RELEASING step 8 (floors on both embedders);
- ranking changes also need a real-data check on staging (CLAUDE.md);
- released CHANGELOG sections were scrubbed of store-specific figures via
  `--accept-history-edit`. The v1.17.0/v1.17.1 tag annotations still carry two such
  counts, because tags are never force-moved.

**2026-10-01 — v1.17.0 IS RELEASED AND VERIFIED on staging and Cerefox Local;
production (on 1.16.1) awaits the maintainer** (`cerefox server deploy` required: schema
0.18.0 and EF v1.17.0). Headline: hybrid search calibrated against a benchmark (iteration
48, [plan](plans/iteration-48-search-calibration.md), results in
`docs/specs/search-calibration.md`). Bounded keyword score, `min_term_coverage` 0.67, the
built-in floor derived from the store's embeddings (fixes fresh Local containers searching
at 0.5), and the web search route no longer overrides store settings.

Verified on staging (released package, `server deploy` incl. 9 EFs, doctor green):
- package suite 380/0;
- live EF + remote MCP 49/0;
- Playwright 27 passed, 1 skipped (as usual);
- `--check-floors` held, and reproduction was exact on the deployed RPCs;
- web, CLI and the RPC return identical rankings, where the old forced-0.5 web path
  returned more results.

Verified on Local (backup taken first): data, config and
embedder identical, schema 0.18.0, doctor green, search fine, auto-purge still ON at 60 days.

Fresh v1.17.0 store, no warmup: derives 0.6 with no config row; a no-answer query is
flagged below confidence. **Seen there, not a regression:** on a slow link the first
write failed when the 131 MB model download's connection dropped (231 s, raw socket
error, no resume). Bun and runtime are identical to 1.16.1. Filed as #314.

Staging keeps its own `min_search_score` 0.7, so the floor test skips there. The
"Search calibration benchmark" project stays on staging for reuse. A Local store
with no `min_search_score` row derives 0.6. The download fragility is #314.

**2026-09-30 (later) — v1.16.1 IS RELEASED; staging and Cerefox Local are on it.**
Fixes: (1) the local embedder could not download its model inside `cerefox web`
(Hono replaced the global Request/Response; broken since v1.0.1, hidden by the
installer's separate warmup; #309); (2) `cerefox-local <verb> --help` acted instead of
printing help, and `uninstall --purge --help` would have deleted the data volume (#309);
(3) `server deploy` from inside an npm workspace (#308). Verified: staging (installed
1.16.1, `server deploy` from the package, 9 EFs, doctor green, smoke 37/37, Playwright
27/1); the released image on a FRESH store with no warmup (model downloads, first write
succeeds, search finds it); Local upgraded (backup first,
data identical, embedder runtime unchanged, auto-purge still ON at 60 days, refreshed
host script refuses `stop now` and answers `--help` without acting). Production is still on 1.15.3; its upgrade can go straight to 1.16.1
(it does not use the local embedder or cerefox-local, so either version is fine).

**2026-09-30 — v1.16.0 IS RELEASED AND VERIFIED on staging and Cerefox Local;
production (on 1.15.3) awaits the maintainer.** Headline: opt-in trash auto-purge
(#251, iteration 47): the delete that adds to the trash also sweeps documents older than
`trash_retention_days` (default 60), off by default; schema 0.17.0, migration 0033, so
`cerefox server deploy` is required. Also: `/version` reports the running code's commit,
not the daemon cwd's (#305), and two advisories cleared.

**The first v1.16.0 cut failed on its tag and was re-cut** (npm never published; ghcr
had, and was overwritten). Cause: an `api.md` table cell said "(v1.16.0)"; summaries are
copied into the generated `openapi.json`, whose "no package version" guard can only fire
once the cut bumps the package. New guard (#307) fails BEFORE the cut on any `vX.Y.Z`
in the artifact that is not older than the current package. Rule: never write the
upcoming release number into `api.md`'s endpoint table.

Verified: staging (released package, `server deploy`, doctor green incl. the new
auto-purge line; the smoke test; an auto-purge round trip on the released build;
Playwright 27/1) and Local (backup first, upgrade, data
identical, embedder runtime unchanged, migration applied on start, settings seeded
off/60). Auto-purge was left OFF on both; turning it on for Local is the maintainer's
call. Discord announcement drafted (two messages), not yet posted.

**Trash auto-purge is ON for Cerefox Local only** (enabled 2026-09-30 at the
maintainer's request, 60-day period). Its trash held 3 documents, all trashed
2026-09-30, so **the first real purge can happen from 2026-11-29**; check the audit log
for `trash-retention` entries after that date. Production stays OFF (maintainer
decision); production is still on 1.15.3, and its 1.16.0 upgrade (backup first) is
pending with the maintainer.

Resolved after the release (#308, next release): `cerefox server deploy` run from the
repo's own build failed every Edge Function. Root cause: inside an npm workspace `npx`
moves the child to the workspace package's directory (`packages/memory`) whatever `cwd`
it is given, so the Supabase CLI looked for functions there. Now passes `--workdir`.
Same error text as #84, a different cause, which is why it kept looking solved.

**2026-09-30 — v1.15.3 IS RELEASED AND VERIFIED on staging and Cerefox Local;
production (still 1.15.1) is green-lit and awaiting the maintainer.** npm `latest`, ghcr
`v1.15.3` = `latest`, and the GitHub Release are out; release workflow, image build and
main CI watched to green; the registry tarball carries all 19 guides and `openapi.json`.

It carries #301 (update-by-id override note only for an explicit `false`, on MCP, CLI,
`/api/v1` and the `cerefox-ingest` EF; `/schema-version` reports the bundled version on
every install and `mismatch` means deployed < bundled; cached model loads silently; the
Local image sets `ORT_DISABLE_TELEMETRY`, because the in-process opt-out does not reach
onnxruntime under Bun) and #303 (every guide ships; `GET /api/v1/openapi.json`, with an
RFC 8631 `Link: rel="service-desc"` on every `/api/v1` response).

Verified: **staging** (own 1.15.3 tree, `server deploy` with 9 EFs, web server restarted,
`doctor` green, a 34-check smoke against the running server including the served spec
byte-identical to the tagged artifact, Playwright 26/1-skip, the deployed ingest EF and
the stdio MCP tool both omitting the note unless `false` is sent). **Local** (fresh
backup, `upgrade v1.15.3`, data identical to baseline,
`doctor` green, embedder runtime unchanged from 1.15.2, the same smoke passing, the CLI
silent on a cached model, `ORT_DISABLE_TELEMETRY=1` in the container).

Observed on Local, not ours: an API client's e2e tests create and soft-delete test
documents without purging them (the ~1,800 trashed documents) and send no identity
headers, so their writes are recorded as `web-ui`. #300 stays open (pin the Local
image's embedder runtime; decide the move to transformers 4.x deliberately).

**2026-09-30 — v1.15.2 IS RELEASED AND VERIFIED on staging and Cerefox Local;
production is awaiting the maintainer's upgrade.** npm (`latest`, with provenance),
ghcr `v1.15.2` = `latest`, and the GitHub Release are all out; the release workflow and
main CI were watched to green (npm checked explicitly, per the 1.15.1 lesson).

What it contains: the `/api/v1` contract fixes and the derived OpenAPI document 1.1.0
(#296), the web UI's "Update existing" toggle (#298, sent as `last_write_wins`), project
chips on web search results, the local embedder's onnxruntime telemetry opt-out, the
dependency refresh (#297) and the audit-gate fixes (`ip-address` override, both `sharp`
exceptions retired). No schema change; the only Edge-Function-bundled change is the
embedder file, which EFs never execute, so `server deploy` just refreshes the EF label.

Verified after publish:
- **Staging** (own install tree, 1.15.2): `server deploy` (0 migrations, 9 EFs), web
  daemon restarted, `doctor` all green (EF 1.15.2, schema 0.16.2); a 33-check
  contract smoke against the running server, every response parsed with the published
  schemas; Playwright 26/1-skip against it; CLI, stdio MCP (15 tools) and one remote
  MCP `tools/list` call.
- **Cerefox Local**: full backup taken first, `upgrade v1.15.2`; data
  identical to the pre-upgrade baseline; `doctor` green; embedder runtime identical to the 1.15.1 image
  (transformers 3.8.1 + nested onnxruntime 1.21.0, so existing chunks stay valid);
  contract smoke passes.

Open follow-ups: #300 (Local image resolves its embedder runtime fresh per build, still
on transformers 3.x); `GET /schema-version` reports `bundled: null` inside the Local
container (pre-existing, cosmetic; `doctor` reads it correctly); the in-container CLI
prints "loading … from HuggingFace (first-run only)" on every run though the model is
cached; the ingest note "update_if_exists flag was overridden" appears even when the
caller never sent that flag. #251 remains the next feature candidate.

**2026-09-28 — v1.15.1 IS RELEASED AND VERIFIED.** npm, ghcr, the GitHub Release
and the tag are all out and consistent. Staging, Cerefox Local and production are
on it. `main` is `cf1f2d4`; no open PRs of ours, no feature branches.

### What shipped in v1.15.1

| # | Change | Reaches a user? |
|---|---|---|
| #289 | Web UI blanked when typing in a metadata key/value field | **Yes** — the reason this is a release |
| #284 | Data API grant list derived from the catalog (schema **0.16.2**, migration 0032) | Yes, on a fresh cloud deploy |
| #270 | OpenAPI 3.1 document for `/api/v1` at `docs/api/openapi.json` | No — repo-only |
| #286 | `cerefox_export.ts` writes a metadata sidecar | No — contributor script |

`scripts/` and `docs/api/` are **not** in the npm package (`files` is
`dist, docs, AGENT_*, README, LICENSE, CHANGELOG`; the published tarball is 104
files). So #270 and #286 are repo value, and that is why 1.15.1 was a patch rather
than a minor. Verify this with `cd packages/memory && npm pack --dry-run` — running
it from the repo root packs the `private: true` workspace root instead and misleads.

### The release had to be cut twice — read this before the next cut

The first v1.15.1 attempt **tagged, released on GitHub and published its container
image, but skipped npm.** `info.version` in the generated OpenAPI document was read
from `packages/memory/package.json`, and the artifact is generated *and committed*
with a byte-for-byte staleness guard — so `cut_release.ts` bumping the version made
the cut commit itself stale, CI failed on the tag, and `Publish to npm` never ran.

The guard was right and nothing a human had edited was wrong, which is the worst
shape a release blocker can take. Fixed in #291 by making `info.version` the **API
surface** version (`1.0.0`), with two guards: the package version must not appear
anywhere in the artifact, and regeneration must be deterministic. Both proven to
fire by reintroducing the coupling.

Because npm never received it, the tag was **re-cut** rather than superseded — this
project's one sanctioned reason to move a tag (CONTRIBUTING.md: *"an objective
failure of the release pipeline itself"*). The recipe, if it is ever needed again:

```bash
gh release delete vX.Y.Z --yes --cleanup-tag   # release + remote tag
git tag -d vX.Y.Z                             # may already be gone; harmless
# then revert the cut commit's bookkeeping so the NORMAL path runs again:
#   fold the [vX.Y.Z] heading back into [Unreleased]
#   return VERSION, EF_VERSION, CEREFOX_VERSION, package.json, meta.ts to the prior release
bun scripts/cut_release.ts X.Y.Z --npm-publish --docker-publish
```

`EF_VERSION` and friends are *assigned* the release version, not incremented, so a
re-cut cannot double-bump them. Confirm the released changelog history is
byte-identical to the previous tag before cutting, or `checkReleasedSectionUnchanged`
will object.

### Verified on 1.15.1

Staging: `doctor` all-green (schema 0.16.2 deployed *and* bundled, EF 1.15.1),
`_shared` 1171/0, frontend unit 31/0, package suite 321 pass / 2 skip / 0 fail,
Playwright 24 passed / 1 skipped, plus `render-crash.spec.ts` against the **released**
staging server. All 10 `cerefox_*` tables reachable over the Data API, including
`cerefox_document_relations` — the one #284 was actually about. Cerefox Local
on the published image: version 1.15.1, schema 0.16.2,
bundled guides present, projects/search/metadata-keys/trash/get-document all good.

### In `[Unreleased]` now

Only #292: `ops-scripts.md` documents the scripts it claims to (it listed 7 of 15 —
`gen_openapi.ts` and `cerefox_export.ts` had both shipped without an entry), derived
by `ops-scripts-documented.test.ts`; plus two stale pointers to #270 as future work.
**None of it reaches a user, so there is deliberately no release for it** — the next
release picks it up.

### Open, and what I would do next

- **Two dependabot PRs, both `CLEAN` but deliberately not merged** (the maintainer
  asked to hold): **#293** the minor-and-patch group (26 updates, nothing crossing a
  major; `onnxruntime-node` 1.27→1.30 and `@huggingface/transformers` 4.2→4.3 are the
  only two worth real verification, because they are the **local ONNX embedder** and a
  numerical change there would silently diverge from already-embedded chunks), and
  **#294** `@types/node` **24 → 26**, which I would **decline**: the runtime floor,
  CI, the release workflow and the maintainer's Node are all **24**, so typing against
  26 lets `tsc` accept APIs that do not exist on the supported floor. Revisit when the
  Node floor moves. Note they both touch `bun.lock`, so whichever merges second needs
  a rebase.
- **#251** (opt-in auto-purge of trash older than N days) is the only open non-backlog
  enhancement. It deletes user data on a timer, so it wants its own cycle with its own
  staging verification. Everything else open (#129, #140–#149) is a backlog umbrella.
- **The production export is verified and done** (#286's first real use). `cerefox_export.ts`
  against prod produced **1,059 unique documents = exactly the 1,059 live documents in the
  store**; 1,179 copies (102 documents in 2–3 projects), 1,179 sidecars, zero unpaired, zero
  orphans, zero duplicate names within a folder, the 23 trashed documents correctly excluded.
  30 random documents byte-identical to `full_content` with `content_hash` still current;
  14 more matched on title, source, timestamps, review status, chunk count and **all** project
  memberships. The 21 files present only in the older backup are 14 project-membership moves
  and 7 retitles, all confirmed live — nothing lost.
  Two open nits, neither blocking: the sidecar's `Characters` is the store's `total_chars`
  (sum of chunk content), which differs from the exported file size by 0–228 chars depending
  on how chunks rejoin — 1,017 of 1,179 match exactly, and relabeling it `Characters
  (stored)` is a one-line change; and one production title holds a literal `&amp;`, which
  matters because titles are boosted in search.
  Operational notes for the next run: `--force` permits a non-empty target but **never
  cleans**, so exporting over an old backup leaves orphans indistinguishable from current
  files; a `.env` in the repo checkout can point at the **same project as production**, and
  `./.env` in the cwd outranks `~/.cerefox/.env`, so pass `CEREFOX_CONFIG_DIR` explicitly; and
  a plain `mv` onto an existing directory **nests** it rather than replacing it.

---

## Active iteration

**[Iteration 50 — the CLI and local MCP against a gated Local on another host](plans/iteration-50-rest-key-swap.md)** —
planned, target **v1.22.0**. #351.

**[Iteration 49 — the web UI on a gated server](plans/iteration-49-lan-web-access.md)** —
shipped in **v1.20.0** (2026-10-30). #346, #347.

**[Iteration 47 — Trash auto-purge](plans/iteration-47-trash-auto-purge.md)** —
✅ merged (#306), releasing as **v1.16.0**. The delete that adds to the trash also
sweeps it; off by default, 60-day default period. Verified live on staging.

Before iteration 47: work since v1.13.0 had run as ticket-sized slices off
`main` rather than as numbered iterations — #254–#267 (the search-response
contract), the v1.15.0 dependency sweep, then #270/#284/#286/#289 in v1.15.1. Each
is recorded in `CHANGELOG.md` and in the issue it closed. Open the next iteration
when a body of work needs a plan of its own; #251 (timed trash auto-purge) is the
first open candidate.

**[Iteration 46 — the SPA after an upgrade, and what the tab says](plans/iteration-46-spa-serving-and-tab-titles.md)**
— ✅ **CLOSED, shipped v1.14.2** (2026-09-08). #252, #253.

**[Iteration 45 — Empty trash](plans/iteration-45-empty-trash.md)**
— ✅ **CLOSED, shipped v1.14.0** (2026-09-05). #247, #249.

**[Iteration 44 — the review workflow becomes optional](plans/iteration-44-review-workflow-toggle.md)**
— ✅ **CLOSED, shipped v1.13.0** (2026-09-04), verified on staging and production.
Schema 0.16.0, migration 0031, `minSchema` 0.16.0. #241, #240, #239, #235.

**[Iteration 43 — say the true thing](plans/iteration-43-warning-clarity.md)**
— ✅ **CLOSED, shipped v1.12.2** (2026-09-03). #237.

**[Iteration 42 — container loopback](plans/iteration-42-container-loopback.md)**
— ✅ **CLOSED, shipped v1.12.1** (2026-09-03).

**[Iteration 41 — API auth](plans/iteration-41-api-auth.md)**
— ✅ **CLOSED, shipped v1.12.0** (2026-09-02). #229, #232, #230.

**[Iteration 40 — API attribution and environment honesty](plans/iteration-40-api-attribution.md)**
— ✅ **CLOSED, shipped v1.11.0** (2026-09-02). #225, #226, #227, #228.

**[Iteration 39 — Audit consistency: the web save on shared cores](plans/iteration-39-audit-consistency.md)**
— ✅ **CLOSED, shipped v1.10.0 + v1.10.1** (2026-08-22; schema 0.15.0,
migration 0030), verified on staging and production, announced.

**[Iteration 38 — Audit completeness, settings clarity, docs restoration](plans/iteration-38-audit-completeness.md)**
— ✅ **CLOSED, shipped v1.9.0/v1.9.1/v1.9.2** (2026-08-17/18), verified on
staging and production, announced.

The most recent closed:

**[Iteration 37 — MCP delete/restore parity, link integrity, dashboard UX](plans/iteration-37-mcp-delete-parity.md)**
— ✅ **CLOSED, shipped v1.7.0 + v1.7.1** (2026-08-14), verified live, announced.

The three before it closed in sequence:

**[Iteration 36 — Observability, surface parity, test hygiene](plans/iteration-36-observability-and-parity.md)**
— ✅ **CLOSED, shipped v1.5.0** (2026-08-11), plus the v1.6.x follow-ons.

**[Iteration 35 — Partial-edit follow-ups and guard debt](plans/iteration-35-partial-edits-followups.md)**
— ✅ **CLOSED, shipped v1.4.0** (2026-08-11).

**[Iteration 34 — Partial Document Edits](plans/iteration-34-partial-edits.md)**
— ✅ **CLOSED, shipped v1.3.0** (2026-08-10).

---

**Near-term tracks** (iteration numbers are planning IDs, not ship order):
1. **Iteration 32 — Optimistic concurrency control**: ✅ **SHIPPED v0.11.0**
   (2026-06-12; schema 0.5.0; deployed + live-validated on the maintainer cloud).
   Content updates require `expected_content_hash` (compare-and-swap on the existing
   `content_hash`, atomic in the ingest RPC via `FOR UPDATE`) or an explicit
   `last_write_wins`. Design of record:
   [`docs/specs/concurrency-control-design.md`](specs/concurrency-control-design.md).
   **v0.11.1 follow-up** (on `fix/metadata-preserve-on-update`, schema 0.6.0):
   content updates without metadata no longer wipe a document's tags
   (`p_metadata` NULL = keep existing), plus CLI `metadata search` parity (filter
   optional with another scope). The wipe incident also spawned the
   **metadata-versioning** backlog proposal:
   [`docs/research/metadata-versioning.md`](research/metadata-versioning.md).
2. **Iteration 31 — Local ONNX embedder** (fully-offline World B), target **v1.1+ (post-1.0)**
   (slid from v0.11.0 to make room for iter-32), on `feat/local-embedder`.
   Design committed; P0 implementation pending review. See iter-31 in the log above.
3. **Iteration 28 — v1.0**: ⏳ **ACTIVE (28A) as of 2026-07-08** on `feat/oauth-mcp`.
   Re-scoped to fold in the **OAuth-protected remote MCP server** (28A: claude.ai +
   Claude mobile via Supabase's native OAuth 2.1 Server — design of record:
   [`docs/specs/oauth-mcp-server-design.md`](specs/oauth-mcp-server-design.md)),
   then the security audit (28B, on the Fable 5 model, covering the new OAuth
   surface) and the stability contract (28C: strict SemVer becomes binding).
   28B/28C trigger: ~2–3 months of v0.10/v0.11 in the wild + an outside user
   installing unaided.
4. **Iteration 29 — Document Relations & Semantic Graph** (post-v1.0, target **v1.1+**),
   **partially implemented and dormant, NOT design-only** (corrected 2026-08-12;
   this entry previously said "implementation is future work", which was wrong
   and would have had someone rebuild what already ships). Design of record:
   [`docs/research/document-relations-and-semantic-graph.md`](research/document-relations-and-semantic-graph.md).

   **What exists**: the `cerefox_document_relations` table; four RPCs
   (`cerefox_set_relation`, `cerefox_delete_relation`, `cerefox_get_relations`,
   `cerefox_get_neighbors`); four MCP tools wrapping them; and the traversal
   semantics documented in `AGENT_GUIDE.md` (`supersedes` marks the target
   superseded, `contradicts` marks both stale, and several types are symmetric).

   **What does not**: any web-UI surface beyond the Settings toggle, so a human
   cannot see or curate a graph the agents can write. There is no CLI parity for
   the four tools either.

   **Status**: gated behind `relations_enabled`, which defaults to **false**, so
   the tools are hidden from `tools/list` on a default install. That is why the
   table is empty on most deployments, and why the RLS gap fixed in v1.5.0
   exposed no content.

   **How it got here matters for that decision.** It was not a deliberate
   roadmap commitment. The item moved into an iteration plan during a TODO
   cleanup while several things were in flight, the maintainer did not catch it,
   and phase 1 of the original design was implemented on that basis. So there is
   no prior investment to protect: finishing it and removing it are both open,
   and should be judged on merit rather than on sunk cost.

   **Decided 2026-11-23: it ships (#380).** Real use now asks for relations,
   recorded in metadata for lack of anything better.

   **Before building on it**, decide whether the dormant half ships or is
   removed. A feature that is reachable by agents but invisible to the human
   contradicts the human-on-the-loop governance model the rest of the product
   follows, and it has already cost one security incident by being the one table
   nobody was looking at.

Release history lives in [`CHANGELOG.md`](../CHANGELOG.md); the design-of-record
for the polish arc is [`docs/specs/polish-and-distribution-design.md`](specs/polish-and-distribution-design.md).
The dated iteration log above this section remains the high-level progress record.

---

---

## History

Iterations 1–33 — everything shipped through v1.2.0 — are in
[`plans/history.md`](plans/history.md), the master history log. From iteration 34
on, an active iteration gets its own plan under [`plans/`](plans/), linked from
Current Focus above and from the history log when it closes.
