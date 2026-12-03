# Progress log (3 Dec 2026)

## Resume here: PR 7, feedback after trying the app

- Branch `pr7-feedback` (based on `pr6-readme-ci`), checked out in `.claude/worktrees/build`, committed and pushed as PR 7.
- Done: DECISIONS.md points 124-129, 132-135 and 136, with code, tests and documents. Type check and 108 tests pass.
- Not checked in a browser by Claude; the author tried the app during the feedback.
- To verify: DECISIONS.md 130, 131 and the assumptions under 132-135.
- A test copy of the app may still be running: `docker compose -p pr7check down -v` removes it.

## State

Everything planned is built. Seven stacked pull requests are open (PR 7 is described above) and **none is merged**.

| PR | Stage | Built by | Reviewed by |
|---|---|---|---|
| [#1](https://github.com/locadani/wepush-assignment/pull/1) | Setup and database | Sonnet | Opus (no changes) |
| [#2](https://github.com/locadani/wepush-assignment/pull/2) | Core rules | Opus | |
| [#3](https://github.com/locadani/wepush-assignment/pull/3) | Closing job | Opus | |
| [#4](https://github.com/locadani/wepush-assignment/pull/4) | API | Opus | |
| [#5](https://github.com/locadani/wepush-assignment/pull/5) | Screens | Sonnet | Opus (3 small fixes) |
| [#6](https://github.com/locadani/wepush-assignment/pull/6) | README and CI | Opus, Sonnet | Opus (CI: no changes) |

Final check, from a fresh clone of the last branch: `docker compose up --build` works, type check and 101 tests pass, CI is green.

Each branch is based on the one before: merge in order, 1 to 7. If a branch is deleted after merging, check that the next pull request now targets `main`.

## To do (you)

1. Try the app in the browser: on `pr6-readme-ci`, run `CLOSING_INTERVAL_SECONDS=3 docker compose up --build`, then open http://localhost:8080. The branch is checked out in `.claude/worktrees/build`.
2. Verify the assumptions below.
3. Merge the pull requests. Deadline: 3 Dec 22:30.

## To verify

- DECISIONS.md 107-115 (API): shared response types, how states are worked out, input checks, error format, logging, "not found" for unknown users, order of checks, closed results cheapest first after winners, two bids sent at once.
- The title limit of 100 characters (you asked for a limit; the number is mine).
- DECISIONS.md 122: if the user list cannot be loaded, the header leaves out the name.
- The repository is public. `Takehome assignment.docx` is no longer tracked but is still in the git history; `Notes.odt` is tracked.

## Agreed by you during the session

- API contract (`API.md`).
- DECISIONS.md 83-106 (setup, core rules, transactions, closing job), 116-121 (screens), 123 (CI) and the "how it could be expanded" ideas in the README.
- One app image for the app containers; transaction levels kept.
- The campaign title has a maximum length.

## Problems and limits

- Not checked in the screens: browsers other than headless Chromium, narrow windows, keyboard and screen reader use.
- After switching profile on an existing bid, the field keeps the bid amount; the button reads "Place bid" for a moment after saving.
- `npm audit`: 4 moderate issues from an old `esbuild` inside `drizzle-kit` (development tool), not fixed. A later audit notice during the screens work was not investigated.
- DECISIONS.md has two points numbered 78.
- No timeout on the closing transaction (stated in the README).

## How the session went

- Before this session: Homebrew installs of node 26, colima, docker, compose and buildx (`colima stop` stops it). A first PR 1 agent was stopped before finishing and left nothing behind; an Opus scan led to decisions 43, 78 and 80.
- `DECISIONS.md`, `API.md` and this file were committed and pushed to `main` (8526472). Nothing else was pushed to `main`.
- Agents worked one at a time in `.claude/worktrees/build`.
- Browser testing used Playwright installed outside the project; its browser is in `~/Library/Caches/ms-playwright`.
