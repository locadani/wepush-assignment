# Progress log (3 Dec 2026)

## Setup

- Installed with Homebrew: node 26, colima, docker, docker-compose, docker-buildx. Linked compose and buildx into `~/.docker/cli-plugins`. Colima is running (`colima stop` stops it).
- Pulled `main` (33c129e).
- Pull requests are stacked; nothing is merged into `main`.

## Pull requests

Planned: 1 setup + database, 2 core rules, 3 worker, 4 API, 5 screens, 6 README + CI.

## To verify

- The repository is public. `Takehome assignment.docx` is no longer tracked but is still in the git history; `Notes.odt` is tracked.

## Events

- PR 1 agent (setup + database) was reported as stopped by the user before finishing. It left no branch, commit, worktree or PR. Not restarted; waiting for confirmation.
- You asked for an Opus scan (read-only). Findings below; nothing was changed because of them.

## Opus scan (for you to decide)

1. **Public repo:** commit 0bb48e9 still contains the assignment file, including the company's message to you and your notes. Make the repo private and add reviewers, or re-create it without that history. Also ignore `.claude/` in git.
2. **Empty app:** plain `docker compose up` has no data (D43 vs D45). Suggested: seed by default.
3. **No API contract** (endpoints, JSON shapes, errors, "acting as"). Agree it before the API and screens are built.
4. **Money comparisons** must use integers: `amount_euros*100000 <= target_cpm_cents*views`.
5. Winner selection logic: no errors found (reasoned, not tested). Test bids need distinct `updated_at`; `updated_at` must be set on every change.
6. Locking (not tested): READ COMMITTED, read bids after the claim, check the deadline after the lock with the database clock, "close now" as a conditional update.
7. Engagement rate `numeric` comes back as a string in Drizzle; new bids also need the profile match check (D56 only says changed bids).
8. CI needs a PostgreSQL service or Testcontainers.
9. Time risk. Cheapest to drop: shadcn, bid filter, profile selector, withdraw.
10. Minor: draft screens lack description, advertiser name and profile selector; test the seeded closed campaign's result; order ranking ties by id.

## Your answers to the scan

- 1 (public repo): leave as is.
- 2: sample data on by default (decision 43).
- 3: write an API contract first (decision 78); not written yet.
- Transaction details: left to Opus (decision 79).
- 4: whole-number money comparisons agreed (decision 80).

## Handoff to the coding tab

- API contract drafted in `API.md` (decision 81): check the points marked (A).
- Models chosen (decision 82).
- Coding happens in another session. `DECISIONS.md`, `API.md` and this file are NOT committed or pushed yet; agents that branch from GitHub will not see them until they are.
