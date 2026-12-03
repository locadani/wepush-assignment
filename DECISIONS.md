# Decisions

Pending items are in [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).

## Context

This is a take-home assignment for a job interview. Employees of the company must be able to run and test it themselves to assess the author's skills.

## Agreed (2-3 Dec 2026)

1. A campaign can have several winners, picked within its budget. The result is a status on each bid, not a single `assignedCreator` on the campaign.
2. Social media profile fields: `socialMedia(id, handle, followers, engagementRate, genre, platform, profileLink, creatorId, averageViews)`. `creatorId` is the creator who owns the profile; `handle` is the account's username on the platform (e.g. @anna.fit); `platform` is TikTok or Instagram; `profileLink` is the URL of the profile. `averageViews` is the number of views on a typical recent video (an absolute number, not a ratio to followers), used as the expected views for pricing.
3. Campaign parameters. Budget (the most the advertiser pays in total) and bidding deadline. Requirements: platform (TikTok, Instagram or both), genre, minimum followers, minimum engagement rate (optional). Commercial goal: target CPM (the maximum the advertiser pays per 1,000 expected views, counted on the winners together, see point 25), the only commercial goal the advertiser enters.
4. Terminology is defined in [GLOSSARY.md](GLOSSARY.md). A bid amount is one total for the work, not a price per 1,000 views.
5. A creator bids one total price, so the cost is known at closing. Known limit, to be stated in the README: the advertiser carries the risk of a video doing badly. This is reduced by judging bids on past views (`averageViews`), not on price alone; see points 24 and 25. Paying partly on verified views is left for production and is not built.
6. Time limit: 24 hours from when the assignment was opened (2 Dec 2026 22:30, from Notes.odt), so the project is finished by 3 Dec 2026 22:30.
7. A bid is made by a creator for one video on one chosen profile. A creator can have several profiles but makes at most one bid per campaign. The bid stores the profile and also the creator (point 62). Reason: the advertiser pays for a video, and the creator is expected to compete with their strongest profile.
8. Cross-posting is not priced or counted, to be stated in the README. Posting the same video on a second profile could be an add-on, but it would bring in things like discounts, which are out of scope.
9. Profile numbers (followers, average views, engagement rate) are made-up sample data. No TikTok or Instagram API is used, because it needs app approval and each creator's permission. The numbers are fixed: there is no refresh.
10. Engagement rate = (likes + comments + shares) / views, averaged over recent videos.
11. Actual views are not verified and nothing is built for it; the agreed price is paid. The README explains how verification would work in production.
12. Recent videos are not stored. `engagementRate` and `averageViews` are fixed sample values on the profile; the app does not compute them. The formula in point 10 only describes what the engagement rate means.
13. The campaign shows how many bids it has received, so a creator can see that it is hot.
14. The matched list shows each campaign once. If several of the creator's profiles match it, a selector on the row lists those profiles, and defaults to the one with the highest possible earnings. The average views and suggested price shown are those of the selected profile. Ranking (point 19) uses the highest possible earnings among those profiles and does not change when the selection changes. Assumption: on a campaign already bid on, the selector defaults to the profile of the bid. (Changed 3 Dec: before, a campaign was listed once for each profile.)
15. Campaigns the creator has already bid on stay in the matched list, marked differently, so that the creator can change the bid. (Changed 3 Dec by point 128.)
16. A bid can be placed or changed only before the deadline. After it, bids are rejected and the campaign leaves the matched list, even if the closing job has not run yet. Implementation note: the transaction that saves a bid locks the campaign row (`FOR SHARE`) and then checks the status and deadline, so the closing job waits for that bid, or the bid is rejected. A test covers this.
17. When changing a bid, the creator can change the amount and the profile. It stays one bid. The app shows which profile the bid was made with.
18. Matching: a profile matches a campaign if the deadline has not passed, the platform and genre fit, the minimum followers is met and, if set, the minimum engagement rate is met.
19. Ranking: highest possible earnings first (`averageViews` / 1000 * target CPM, never more than the budget); ties go to the earlier deadline.
20. Each profile and each campaign has exactly one genre, from a fixed list: fitness, beauty, food, tech, travel.
21. The creator can filter the matched list by campaigns already bid on and not yet bid on. Assumption: the filter has three choices (all, bid on, not bid on), and all is the default. (Changed 3 Dec by point 128.)
22. Suggested price = `averageViews` / 1000 * target CPM, never more than the budget. It is only a suggestion; the creator can bid a different amount, within the limits in point 24.
23. When the suggested price is capped, the creator is clearly shown the difference. Assumption: this means showing the uncapped price, the capped price (the budget) and the amount between them.
24. A bid above the budget is rejected when placed or changed; a bid equal to the budget is allowed. A bid above the target CPM is accepted, and the creator is warned with the reason: their price per 1,000 views is above the target, so they can win only if other bids bring the average down.
25. Winners are the combination of bids with the most total expected views (`averageViews`) such that the winners together stay within the budget and the target CPM (total amount / total expected views * 1000). Individual winners may be above the target CPM, as long as the winners together are not. Each winner is paid their own bid. If no combination meets both limits, there are no winners.
26. After closing, the advertiser sees all bids, winning and losing, with amount, expected views, price per 1,000 views and result. This is view only: the advertiser cannot accept a losing bid. (Changed 3 Dec by point 124.)
27. All money is in euros (whole euros for budgets and bids: point 51).
28. For now, creators do not see other creators' offers; they see only how many bids there are. To state in the README.
29. For each matched campaign the creator sees: budget, target CPM, their profile's average views, suggested price, their own price per 1,000 views (updated as they type), the warning of point 24 when above the target, the number of bids and the deadline. One sentence explains how winners are picked: "The advertiser gets the most views possible within the budget and an average of €X per 1,000 views. Asking less improves your chances." (X is the target CPM.) The chance of winning is not estimated; state this in the README.
30. Tie-break between combinations, in order: most expected views, then lowest total cost, then fewest creators, then earliest complete (the combination whose latest bid is earliest). Group size never beats views or cost. Fewer creators are preferred because interaction and verification are easier to track. Assumption: changing a bid gives it a new time.
31. The closing job runs every minute and closes campaigns whose deadline has passed. The interval is set by an environment variable, so it can be changed easily. Assumption: if the variable is not set, the interval is one minute.
32. Each campaign is closed only once; running the job again changes nothing. A campaign has a stored status: `open`, `closed` or `closing_failed`, and a number `failed_attempts`, starting at 0 (point 35). The job claims a campaign by setting it to `closed` only if its status is `open`, in one database operation; it picks winners only if that changed the row. The claim is part of the same transaction as the results (point 34). Assumption: the data is kept in a standard SQL database (PostgreSQL, point 44).
33. Between the deadline and the closing job, the app shows the campaign as "closing". This label is not stored; it is worked out from the status (`open`) and the deadline (passed). It updates when the page is loaded or refreshed, not live.
34. Winners, losers and "closed" are saved together or not at all (one transaction). A failed closing is retried on the next run. The worker logs the error and carries on with the other campaigns. No alerting is built; the README says production needs it.
35. Failures are counted in `failed_attempts`. After more than 3 failures, the job stops trying: the status becomes `closing_failed`. Assumptions: "more than 3" means 4 attempts in total; the failure is saved right after the failed transaction is undone. Known limit: if the worker process itself dies, or the database cannot be reached, the failure is not counted and the campaign is tried again. (Changed 3 Dec: before, the count was part of the status.)
36. A campaign with status `closing_failed` is shown as "closing failed". It has no winners or losers and accepts no new or changed bids.
37. There is no retry button. A `closing_failed` campaign needs an administrator to change it in the database; the README says so.
38. If the worker was off, it closes all overdue campaigns when it starts again.
39. The advertiser has a "close now" button, for debugging purposes only, with an alert. It only moves the campaign's deadline to now; the scheduled job then closes the campaign as usual, so there is one way of closing. The original deadline is not kept. When clicked, the alert states that the effect is moving the deadline to now. Assumptions: the alert is a confirmation (cancel or confirm) that also says bidding ends now; the button is available only before the deadline; the UI marks it as a debugging tool and the README says it would not be in production.
40. Creators have a "My bids" list, so they can track bids after a campaign leaves the matched list (points 16 and 36). It shows campaign, profile, amount and state: open, closing, closing failed, won or lost. Assumption: it lists all of the creator's bids, including those on campaigns still open. (Changed 3 Dec by point 128.)
41. The application server uses Fastify.
42. The database is accessed through the Drizzle ORM.
43. Sample data is controlled by the `SEED_DATA` parameter; the default is true, so a plain `docker compose up` gives a usable app. `SEED_DATA=false` starts it empty. The tables are always created on first start, by Drizzle migrations (`drizzle-kit`). Without sample data there is nobody to act as, because no screens for creating advertisers, creators or profiles are decided. Assumption: sample data is loaded only into an empty database, so a restart never duplicates it. (Changed 3 Dec: before, the default was false.)
44. Stack: TypeScript everywhere; React with Vite for the frontend; a REST API on Node with Fastify; the closing job in a separate Node worker process with a timer, and no queue; PostgreSQL; Vitest for tests, including tests against a real PostgreSQL.
45. The project is run with `docker compose up`, which starts the database, API, worker and web. Reviewers need only Docker.
46. A GitHub Actions workflow runs type checks and tests on every push. It is added only after the main features work.
47. Sample data: 2 advertisers, about 8 creators (some with both a TikTok and an Instagram profile), about 12 profiles across all five genres with varied numbers, about 5 open campaigns with different platforms, genres and requirements, and a few bids. It covers: a creator whose two profiles match the same campaign, a suggested price capped at the budget, a winning bid above the target CPM balanced by others, and a campaign where some bids lose. One open campaign closes 10 minutes after loading, the others days later. There is also one closed campaign. All names and numbers are made up, and deadlines are relative to loading time. Assumption: the closed campaign is loaded with a past deadline, status `open` and its bids, and the worker closes it on its first run (point 38), so its results come from the real closing logic.
48. Screen drafts are kept in the repository, in `drafts/`, so that reviewers can see them. They start with one static page; separate files will be made from it when asked. They are not app code, and what they show is not agreed until it is written here. Assumption: the folder name.
49. The README states that cheaper bids can balance more expensive ones: for example, with a target CPM of €10 and two profiles with 10,000 average views each, bids of €50 and €150 both win. This is accepted because the advertiser gets more views within the target.
50. The winning combination (points 25 and 30) is found exactly, with the Nemhauser-Ullmann method. The bids are taken one at a time, keeping a list of useful combinations, starting with the empty one. For each bid, a copy of every combination with that bid added joins the list, if it is within the budget. A combination is removed if another costs the same or less and has the same or more expected views; when cost and views are equal, the tie-breaks of point 30 decide which stays. The target CPM is checked only at the end, because a later cheaper bid can balance an expensive one. The winner is the allowed combination with the most views. There is no limit on the number of bids. A test compares the results with checking every combination on many small random cases. Known limit, to state in the README: the work grows with the number of bids times the budget in euros (at most budget + 1 combinations are kept), so very large budgets with many bids would need another approach.
51. Budgets and bid amounts are whole euros. This keeps the list of point 50 short. Assumptions: the smallest bid is €1; the target CPM can have cents; the suggested price, possible earnings and the uncapped price of point 23 are rounded down to whole euros, so a suggestion is never above the target CPM; prices per 1,000 views are shown with cents.
52. Screens: start (pick an advertiser or creator); advertiser campaign list (title, status, deadline, budget, number of bids, "New campaign"); new campaign; campaign detail (parameters and number of bids; "close now" before the deadline; results after closing); creator matched campaigns (ranked, filter, bid in the card); creator "My bids" (point 40). The header shows who the user is acting as, with a "switch" link back to start. `drafts/screens.html` shows the layout; where it differs from this file, this file wins. (Changed 3 Dec by points 124-129.)
53. Campaign form: title (required); description (point 54); budget (whole euros, at least 1); target CPM (above 0, at most 2 decimals); bidding deadline (in the future); platform; genre; minimum followers (whole number, 0 or more); minimum engagement rate (optional, 0 to 100%). The server validates and the form shows the errors next to the fields.
54. A campaign has a simple text description, shown on the creator's cards and the campaign detail. Assumptions: plain text, optional, at most 500 characters.
55. When the suggested price rounds down to €0, the campaign is still matched: it shows "below €1" and the bid field is left empty. The warning of point 24 applies as usual.
56. A changed bid can only move to a profile that also matches the campaign. The server enforces this.
57. A creator can withdraw a bid before the deadline. The bid is deleted, with the same campaign lock as in point 16: the number of bids drops, the campaign shows as not bid on, the bid leaves "My bids" and the creator can bid again. A test covers it. Known limit, to state in the README: a bid can be withdrawn at the last second and no history is kept.
58. The creator's cards show the advertiser's name.
59. The results table of a closed campaign shows creator, platform and handle, with no profile link, besides the columns of point 26. A summary line above it shows the amount spent out of the budget, the total expected views and the combined price per 1,000 views against the target CPM.
60. The frontend uses React (point 44) with small components of its own, the shadcn component library and one simple global CSS file. Assumptions: Tailwind CSS is added because shadcn needs it, and the global file holds the Tailwind import and the theme colours; light theme only; designed for desktop; React Router for screens; plain `fetch` for API calls, with no state management library.
61. Assumptions: title and description are new fields; campaigns cannot be edited or deleted ("close now" aside); advertisers see only the number of bids until the campaign is closed, also when closing failed; times are shown in local time and stored as UTC; the interface is in English. (Changed 3 Dec by point 124.)
62. `bids.creator_id` repeats the profile's owner on purpose, so that a unique rule on campaign and creator lets the database enforce one bid per creator per campaign. A two-column foreign key (profile, creator) to the profiles keeps the two consistent. To state in the README.
63. Database design (PostgreSQL):

    ```
    advertisers   id, name
    creators      id, name
    social_media  id, creator_id -> creators, platform (tiktok|instagram), handle, profile_link,
                  genre, followers, engagement_rate, average_views
    campaigns     id, advertiser_id -> advertisers, title, description (optional), budget_euros, target_cpm_cents,
                  bidding_deadline, platform (tiktok|instagram|both), genre, min_followers,
                  min_engagement_rate (optional), status (open|closed|closing_failed), failed_attempts
    bids          id, campaign_id -> campaigns, social_media_id, creator_id, amount_euros,
                  result (empty until closing, then won|lost), updated_at
                  unique (campaign_id, creator_id)
                  (social_media_id, creator_id) -> social_media (id, creator_id)
    ```

64. Assumptions on the database: IDs are auto-incrementing integers; budgets and bids are integers in euros and the target CPM an integer in cents; engagement rate is a percentage with two decimals; the database rejects a budget or bid below €1, a target CPM or average views of 0 or less, and negative followers; a handle is unique per platform; `updated_at` is the bid time used by the tie-break (point 30); withdrawing a bid deletes its row.
65. The number of bids, the "closing" label, the suggested price, the price per 1,000 views and the result totals are not stored; they are calculated when needed.
66. A bid does not keep a copy of `averageViews`: profile numbers never change here (point 9). The README says that in production each bid should keep the value it was judged on, or old results would appear to change.
67. `social_media` also has `unique (id, creator_id)`, which the two-column foreign key of point 62 needs.
68. All columns are required except `description`, `min_engagement_rate` and `result`. `status` starts as `open` and `failed_attempts` as 0. Times are stored with a time zone.
69. The database accepts only the listed genres (point 20), and it must be possible to add more later. Assumption: the genres are one list in the code, used by the form and the database (a PostgreSQL enum), so adding one means extending the list and generating a migration.
70. No further tie-break is added after point 30. Known limit: if two combinations are still tied, including on the time of their latest bid, which one wins is not defined.
71. The database also rejects engagement rates (profile and campaign minimum) outside 0 to 100, negative `min_followers` or `failed_attempts`, and descriptions over 500 characters.
72. Project structure, one repository with npm workspaces and no other monorepo tool: `apps/web` (React), `apps/api` (Fastify), `apps/worker` (closing job), `packages/core` (matching, pricing, winner selection, without database access), `packages/db` (Drizzle schema, migrations, sample data), `docker-compose.yml`, `README.md`.
73. Build order: setup, Docker and database; pricing and winner selection with tests; closing job with tests against PostgreSQL; API; screens; README; GitHub Actions. Code is started only when the author says so.
74. Known limit, to state in the README, not solved here: the target CPM limits only the winners together, so one bid can be very expensive for its views if cheaper bids balance it. Example: budget €1,000, target CPM €10; €100 for 100,000 views and €900 for 100 views both win, so the second is paid €9,000 per 1,000 views. Two possible solutions, neither implemented: (a) a campaign field set by the advertiser, the maximum CPM per creator, above which a bid is rejected; (b) a review step before results are final, where the advertiser excludes bids and winners are calculated from the rest.
75. A one-time `migrate` step in Docker Compose sets up the database before the API and worker start. Assumption: it also loads the sample data when `SEED_DATA` is true (point 43).
76. The README also lists these limits, each with how it could be expanded: creators are paid their own bid, so they have a reason to ask more than their cost; only views drive price and ranking, while followers and engagement only filter; ranking ignores competition; profile numbers are made up and real self-reported ones could be inflated; there is no login, so one person can act as several creators; nothing happens after winning (acceptance, delivery, payment); one genre per profile and campaign, one currency; the worker closes campaigns one at a time; a short outage can use up all closing attempts; production needs managed PostgreSQL, backups, logs, health checks and pagination. It also says how to reset the sample data.
77. The development practices are in [PRACTICES.md](PRACTICES.md).
78. The assignment file (`Takehome assignment.docx`) is no longer tracked by git and is ignored; it stays on the author's disk. The history is not rewritten, so it can still be downloaded from earlier commits.
78. An API contract (endpoints, JSON shapes, errors, how "acting as" reaches the server) is written and agreed before the API and screens are built.
79. The transaction details of bidding and closing (isolation level, when the deadline is checked and by which clock) are left to the Opus agent that builds them, which records what it chose here (points 96-103).
80. Money rules are checked with whole numbers only, never with decimal division. A price per 1,000 views is within the target when `amount_euros * 100000 <= target_cpm_cents * views`; for a combination, amount and views are its totals. The suggested price is `target_cpm_cents * average_views / 100000` rounded down, then capped at the budget. Reason: decimal numbers are stored approximately, so a bid exactly on the target could be judged above it. Division is used only to show prices.
81. The API contract is in [API.md](API.md). It was drafted on 3 Dec at the author's request; the author approved the points marked (A) in it on 3 Dec.
82. Coding models, chosen by Claude at the author's request: Sonnet for setup and database, screens and CI; Opus for pricing and winner selection, the closing job, the API, the README, and for reviewing Sonnet's pull requests.

## Not implemented

- Live updates of open pages. When something changes (for example the deadline is moved by "close now", or a campaign is closed), pages already open show it only after a reload. Assumption: the server checks the deadline when a bid is sent, so a bid from an outdated page is still rejected.
- Editing or deleting campaigns.
- A maximum CPM per creator, and a review step where the advertiser excludes bids (point 74).

## Assumptions made while building

Written in plain words on 3 Dec, without changing their meaning. "Agreed" means the author has approved the point; "to verify" means the author has not checked it yet.

### Setup and database

83. Agreed by the author. The containers use Node 26 and PostgreSQL 18. Node runs the TypeScript files directly, so there is no build step for the API, worker and database code; this is why imports end in `.ts`. Only the web is built, by Vite. The PostgreSQL driver is `pg`.
84. Agreed by the author. One Docker image is used for the migrate step, the API, the worker and the web; Docker Compose picks the command for each. Reason: one Dockerfile and one build keep it quick to run. The README explains this, and that production would use separate images and serve the web as static files.
85. Agreed by the author. The web is at `http://localhost:8080`. It is served by `vite preview`, which passes every `/api` request on to the API. The API has no port of its own on the computer. The database password is a fixed value, because the database runs only locally.
86. Agreed by the author. The database is also reachable on `127.0.0.1:5433`, only so that the tests can use it. `npm test` needs it running (`docker compose up -d db`), or `DATABASE_URL` set to another server. The tests work in a temporary database and drop it at the end. With no database the tests fail; they are not skipped, so a missing database is never mistaken for passing tests.
87. Agreed by the author. The database data is kept in a Docker volume, so it survives restarts. `docker compose down -v` deletes it.
88. Agreed by the author. "Empty database" (point 43) means there are no advertisers and no creators. `SEED_DATA` accepts only `true` or `false`; any other value stops the `migrate` step with an error, so a typing mistake is noticed. The sample data is loaded in one transaction: all of it or none.
89. Agreed by the author. The sample names, numbers, campaigns and bids are those in `packages/db/src/seed.ts`. The campaign that the worker closes on its first run has a deadline one hour before loading. The other deadlines are 10 minutes, and 2, 3, 5 and 7 days, after loading.
90. Agreed by the author. Only the database creates IDs (identity "always"). `updated_at` has no default value: the code that saves a bid sets it. Deleting a row never deletes other rows with it (no cascade).

### Rules in `packages/core`

91. Agreed by the author. "Before the deadline" is strict. At the exact moment of the deadline a campaign no longer matches, and bids are rejected (`isBeforeDeadline`).
92. Agreed by the author. Engagement rates are compared as whole hundredths of a percent (4.25% is 425). Reason: values with two decimals then compare exactly.
93. Agreed by the author. A price per 1,000 views is shown rounded up to the cent. Reason: a price above the target CPM never shows as equal to it, and a price exactly on the target shows the target. For example, the "Summer protein launch" winners together (€1,180 for 190,000 views, €6.2105) show as €6.22. When there are no views (no winners), no price per 1,000 views is shown.
94. Agreed by the author. Possible earnings and the suggested price are the same calculation, so the code has one function, `suggestedPriceEuros`, also exported as `possibleEarningsEuros`.
95. Agreed by the author. Point 70 leaves one case undefined: two combinations tied on everything. So that the result is always the same, the worker gives the bids to winner selection in a fixed order (by bid ID), and the first of two fully tied combinations found is kept.

### Transactions of bidding and closing (decision 79)

The shared code is in `packages/db/src/transactions.ts`: `transactionConfig` (the isolation level) and `lockCampaignForBids` (the lock and deadline check of a bid). The tests are in `apps/worker/src/closing.test.ts` and `apps/api/src/api.test.ts`.

In short: a bid locks the campaign row; closing claims it. So a bid is either counted in the closing or rejected, never lost.

96. Agreed by the author. **Isolation level: READ COMMITTED.** It is PostgreSQL's default, but every bidding and closing transaction sets it explicitly (`transactionConfig`). What keeps the data correct is the lock on the campaign row (point 16), not the isolation level. Still, READ COMMITTED is needed: when closing has waited for a bid, its next statement must see that bid. With READ COMMITTED it does. With REPEATABLE READ or SERIALIZABLE, closing would fail instead ("could not serialize access due to concurrent update") and count a failed attempt. This was tried: the concurrency tests fail with those levels.
97. Agreed by the author. **One clock: the database's.** Every time check in bidding and closing uses PostgreSQL's `now()`, never the clock of the API or worker container. Reason: the containers' clocks can differ. `now()` is the time the transaction started, so one transaction always uses one time.
98. Agreed by the author. **Closing** is one transaction per campaign, in three steps:
    1. Claim. One statement changes the campaign from `open` to `closed`, but only if it is still `open` and its deadline has passed. If a bid is being saved on that campaign, this statement waits for it, then checks the conditions again on the latest data. If nothing changed (for example, the campaign was already closed), closing stops here.
    2. Read the campaign's bids with the average views of their profiles, ordered by bid ID (point 95), and pick the winners (`selectWinners`).
    3. Mark every bid `lost`, then the winners `won`. Commit.

    The bids themselves need no lock: any change to a bid locks the campaign row first, so no bid can change while closing holds it. If a second run tries to claim the same campaign, it waits, finds it `closed`, and does nothing.
99. Agreed by the author. **A failed closing** is undone completely, the claim too, so the campaign is still `open`. Then a separate statement adds 1 to `failed_attempts`. When the count goes above 3, it also sets the status to `closing_failed`. This statement changes the campaign only if it is still `open` (point 35).
100. Agreed by the author. **Bidding** (in the API). Placing, changing or withdrawing a bid is one transaction:
     1. Lock the campaign row for sharing and read the database time (`lockCampaignForBids`, a `select … for share`).
     2. Reject the bid (`bidding_closed`) unless the campaign is `open` and that time is strictly before the deadline (point 91).
     3. For the profile check of point 56, use the same time. The bid time `updated_at` is that time too.
     4. Save or delete the bid, and commit.

     A shared lock lets bids on the same campaign be saved at the same time. Only closing and "close now", which change the campaign row, have to wait for them.
101. Agreed by the author. **The deadline moment.** A bid is judged by the time its transaction starts. If it starts before the deadline, it is accepted even if it commits a moment after; closing waits for it and includes it. If it starts at or after the deadline, it is rejected, even if closing has not run yet. If a bid has to wait for a closing in progress, it then finds the campaign `closed` and is rejected.
102. Agreed by the author. **"Close now"** (in the API) is one statement: set the deadline to the database's `now()`, only if the campaign is `open` and its deadline is still in the future. So it uses the database clock, and it waits for bids in progress.
103. Agreed by the author. Bidding and closing cannot block each other forever (no deadlocks), because both lock the campaign row before they touch any bid.

### Closing job

104. Agreed by the author. The interval is set by `CLOSING_INTERVAL_SECONDS`: a whole number of seconds, at least 1, default 60 (point 31). It is passed in through `docker-compose.yml`. Any other value stops the worker with an error. The first run is when the worker starts (point 38). Each next run starts one interval after the previous one has ended, so two runs never overlap.
105. Agreed by the author. In a run, overdue campaigns are closed oldest deadline first. A campaign whose closing failed is tried again in the next run, not in the same one. The worker writes one plain line to the console for each closed campaign and each failure. A run with nothing to do writes nothing.
106. Agreed by the author. The worker and database tests use one shared helper, `createTestDatabase` (`@wepush/db/testing`). It creates a database with a random name and drops it afterwards. To make a closing fail on purpose, a test adds a PostgreSQL trigger of its own; the closing code has nothing in it just for tests. `setupDatabase` is exported from `@wepush/db` so that the tests can create the tables.

### API

107. Agreed by the author. The request and response types of [API.md](API.md) are in `apps/api/src/contract.ts`, shared as `@wepush/api/contract`. The file has only types. The web imports them with `import type`, so no server code reaches the browser. The web lists `@wepush/api` and `@wepush/core` as dependencies.
108. Agreed by the author. The states in API.md (open, closing, won and so on) are worked out by `campaignState` and `bidState`, in `packages/core` (`states.ts`). Reads use the database clock too (point 97): each request that needs the time asks PostgreSQL for `now()` once.
109. Agreed by the author. Input checks beyond points 53 and 54:
     - Spaces at the start and end of the title and description are removed. An empty description is saved as no description.
     - The title has at most 100 characters (after removing the spaces). The author decided on 3 Dec that the title has a maximum length; the author agreed the number 100. The limit is one constant, `MAX_TITLE_LENGTH` in `packages/core`, used by the API, the form and the database check `campaigns_title_check` (migration `0001_title_length`).
     - The deadline must be an ISO 8601 time with a time zone, and strictly later than the database's `now()`.
     - Numbers must be sent as JSON numbers, not as text, and be at most 2,147,483,647 (the largest PostgreSQL `integer`).
     - Unknown fields are ignored.
     - An ID in the address that is not a whole number from 1 to that maximum is a `validation` error, named after the parameter (for example `campaignId`).
110. Agreed by the author. Some bad requests are caught by Fastify itself: JSON that cannot be read, a wrong content type, a body that is too large. They all get `400 validation` with the message "The request is not valid" and no `fields`. A body that is not a JSON object gets `validation` with empty `fields`. An unknown address gets `404 not_found`.
111. Agreed by the author. The API logs Fastify's JSON lines on standard output. Errors caused by the request (4xx) are logged at level info, with their code. Unexpected errors (500) are logged at level error with all details; the details are never sent to the user. Each saved, changed or withdrawn bid and each "close now" is logged at level info.
112. Agreed by the author. An unknown advertiser or creator gets `404 not_found` on every endpoint, lists included, instead of an empty list.
113. Agreed by the author. The order of the checks, which decides which error is returned when several apply:
     - Placing or changing a bid: input, creator, campaign (404), campaign accepts bids (409), budget (`above_budget`), profile (`profile_not_matching`).
     - Withdrawing a bid: creator, campaign (404), campaign accepts bids (409), bid exists (404).
     - "Close now": an unknown campaign, or one of another advertiser, is 404. Any other campaign that is not `open` before its deadline is 409 `bidding_closed`; this includes `closing_failed`.
114. Agreed by the author. In the results of a closed campaign, "then by amount" (API.md) means lowest amount first.
115. Agreed by the author. Placing and changing a bid are one database statement (`insert ... on conflict (campaign_id, creator_id) do update`). So if the same creator sends two requests at once, both succeed and one bid is left, with the values of the request saved last.

### Screens

116. Agreed by the author. The screen addresses are `/`, `/advertisers/:id/campaigns` (with `/new` and `/:campaignId`), and `/creators/:id/matches` and `/creators/:id/bids`. The acting user is part of the address, so a reload keeps them.
117. Agreed by the author. The bid field starts with the amount of the existing bid or, when there is none, the suggested price. Until the creator types, it follows the selected profile. It is left empty for "below €1" (point 55). The profile selector is always shown; it is disabled when only one profile matches.
118. Agreed by the author. After a bid is placed, changed or withdrawn, the matched list is loaded again and the card says "Bid saved." or "Bid withdrawn.". Withdrawing asks for no confirmation. If the action fails, the card shows the server's message and the list is not reloaded. (Changed 3 Dec by point 128.)
119. Agreed by the author. The forms do no checks of their own; the server does them all. Text that is not a number is sent as typed, so the server rejects it and its message appears next to the field. Number fields take digits with a dot for decimals, with no comma and no thousands separator. Exception: the title and description fields stop at their maximum length (`maxLength`), using the server's constants (`MAX_TITLE_LENGTH`, `MAX_DESCRIPTION_LENGTH`).
120. Agreed by the author. Numbers and dates are shown in British English format (`€1,000`, `5 Dec 2026, 18:00`). Prices per 1,000 views, the target CPM included, always have two decimals. The campaign platform `both` is shown as "TikTok or Instagram".
121. Agreed by the author. The shadcn components are copied into `apps/web/src/components/ui` by shadcn's command line tool (settings in `apps/web/components.json`). They bring the libraries `radix-ui`, `class-variance-authority`, `cn` and `lucide-react`. The dialog has no animation.
122. Agreed by the author. If the list of users cannot be loaded, the header leaves out the name and shows no error of its own. The failure is written to the browser console. The page shows the error from its own load, so the same error does not appear twice.

### GitHub Actions (decision 46)

123. Agreed by the author. The workflow is `.github/workflows/ci.yml`: one job on `ubuntu-latest` with Node 26 and a PostgreSQL 18 service, with the same image, password and port (5433) as `docker-compose.yml`, so the tests use their default `DATABASE_URL`. It runs `npm ci`, `npm run typecheck` and `npm test` on every push to any branch. It does not run separately for pull requests. It does not build the Docker image or the web, lint or deploy. The actions are pinned to a major version (`@v7`), and the workflow can only read the repository.

### Changes after trying the app (3 Dec)

124. Agreed by the author. An advertiser sees everything about their own campaigns at all times (replaces the limit in point 61, extends points 26 and 52). Before closing, and when closing failed, each bid shows creator, platform, handle, amount, expected views and price per 1,000 views, with no won or lost result. The list is as of the last load. What creators can see does not change (point 28). Known limit, to state in the README: the advertiser can look at the amounts and then use "close now". Practice 1 uses the old rule as its example, so the example changes.
     - Agreed by the author: before closing the bids are ordered lowest amount first, then by bid ID, and there is no summary line of totals.
125. Agreed by the author. Next to the message on a campaign that is closing there is a "Refresh" button. It loads the campaign again, not the whole page, and there is no automatic refresh. The sentence says "Refresh" instead of "Reload the page".
126. Agreed by the author. The matched campaigns page starts with a read-only "Your profiles" section listing all of the creator's profiles, including those that match nothing: platform, handle, genre, followers, engagement rate, average views and profile link. Sample links are `https://tiktok.example.com/name` and `https://instagram.example.com/name`, where `name` is the handle without `@`; they open in a new tab and lead to no real page. A database that already has data keeps the old links and names until it is reset (`docker compose down -v`, which deletes its data).
127. Agreed by the author. The sample creators and their handles get English names: Anna to Emma (`@emma.fit`), Marco to Jack (`@jack.cooks`, `@jack.travels`), Giulia to Grace (`@grace.glow`), Luca to Liam (`@liam.bytes`), Sara to Sophie (`@sophie.moves`), Davide to Daniel (`@daniel.lifts`), Elena to Chloe (`@chloe.wanders`), Paolo to Harry (`@harry.eats`). Numbers, campaigns and bids do not change.
128. Agreed by the author. The two creator pages are split (replaces points 15 and 21, changes 40 and 118):
     - Matched campaigns shows only campaigns not bid on, for the first bid. The all / bid on / not bid on filter is removed.
     - "My bids" shows the open bids first, each as the same card, to change or withdraw; below them the other bids (closing, closing failed, won, lost) in the read-only table.
     - After placing a first bid or withdrawing, the card moves to the other page, so a message with a link to that page is shown.
129. Agreed by the author. The start page is one column, with one row per advertiser and per creator under "Act as an advertiser" and "Act as a creator". The details are shown without opening anything, and the row is clicked to act as that user.
     - Advertiser: name, number of campaigns, number of open campaigns, and the genres of their campaigns, each once.
     - Creator: name, total number of open bids, and each profile's platform, handle and genre.
     - Agreed by the author: the genres come from all campaigns, not only open ones; "open" means before the deadline and not closed.


130. Agreed by the author. How points 124-129 are served (API.md): new endpoints `GET /api/start` (start page; `/api/users` stays for the header) and `GET /api/creators/:creatorId/profiles`; the campaign detail field `results` is now `bids`; the matches leave out campaigns bid on; each open bid in "My bids" comes with what its card needs.
131. Agreed by the author. Open cards on "My bids" are ordered soonest deadline first, so a card does not move when its bid is changed; the past table keeps newest bid first. In "Your profiles" the link is the word "Open" and profiles are in the order they were created. The screen drafts in `drafts/` are not updated.
132. Agreed by the author. Smaller changes: "Your profiles" has no link to the platform (changes 126 and 131; the link stays in the database and is no longer sent by the API, practice 1). The button reads "Close now", without "(debugging)"; its behaviour and purpose (point 39) do not change. The summary line of a closed campaign does not repeat the target CPM, which the campaign's details already show (changes 59).
     - Agreed by the author: only the button's label changes, so the documents still call it a debugging button. The target is left out also when there are winners.
133. Agreed by the author. New advertisers and new creators can be created. There is no editing or deleting.
     - Agreed by the author: an advertiser is a name; a creator is a name and at least one profile (platform, handle, genre, followers, engagement rate, average views), with as many as wanted added in the same form. No profile can be added later.
     - Agreed by the author: "New advertiser" and "New creator" buttons on the start page open `/advertisers/new` and `/creators/new`. After creating, the app acts as the new user.
     - Agreed by the author: names are required, at most 100 characters, and need not be unique. Handles have 1 to 30 letters, digits, dots or underscores, with or without "@", and are saved with "@" in lower case; a handle is unique per platform (point 64). Followers 0 or more, average views at least 1, both whole; engagement rate 0 to 100 with at most 2 decimals. The server checks all of it.
     - Agreed by the author: the profile link is made from the handle, as in the sample data.
     - The numbers are typed in by the creator, so they can be inflated (point 76).
134. Agreed by the author. "Your profiles" is a small panel on the left of both creator pages, "Matched campaigns" and "My bids", using the same component (changes where 126 puts it).
     - Agreed by the author: "small tab" means a narrow column that is always visible, not a tab that opens and closes. Each profile is a small card in place of the table row, the creator pages are wider, and on a narrow screen the panel is above the page.
     - Agreed by the author: the panel stays in view while the page scrolls. Agreed by the author: if it is taller than the window it scrolls on its own, and on a narrow screen, where it is above the page, it does not stay.
135. Agreed by the author. A new creator has at most one TikTok and one Instagram profile (changes "as many as wanted" in 133). The server checks it, and the form offers each platform once.
     - Agreed by the author: the database does not enforce it; the form is the only way to create profiles besides the sample data, which follows the rule.
136. Agreed by the author. The bid card also blocks a bid above the budget, before sending: an error under the field as soon as the amount is above it, and "Place bid" / "Change bid" disabled. A bid equal to the budget is allowed (point 24). The target CPM warning is hidden meanwhile; "Withdraw bid" stays enabled. The server's check stays.
137. Agreed by the author. The README also says how to delete the app's containers and data, not its images.
     - Agreed by the author. It does not cover the Node base image or the build cache.
138. Agreed by the author. The README has no "A short walkthrough" section.
139. Agreed by the author. In the README, matching, pricing, bidding and closing are described more briefly, with diagrams.
     - Agreed by the author: "schema" means a diagram, written in Mermaid so GitHub renders it. The reasons behind the choices are kept, and matching and pricing share one section. (Changed by point 141.)
140. Agreed by the author. The README shows the architecture and says the worker is a separate service.
     - Agreed by the author: the app keeps the worker as it is, a process with a timer. The author would run it as a separate cron job in production, which the README says; nothing is built for it.
141. Agreed by the author. In the README, matching, pricing and winners are explained step by step (what each user enters and why), with less detail.
     - Agreed by the author: the section is four short numbered steps and one paragraph on why, with the tie-break rules. It has no table, diagram, decision numbers, algorithm name (still in "Known limits") or list of what is shown to the creator.
142. Agreed by the author. The README explains why and how winner selection uses Nemhauser-Ullmann in the "Bidding and closing" section; "Known limits" keeps only the limit.
143. Agreed by the author. In the README, "Bidding and closing" keeps only the deadline, the worker, no lost bids, once only and retries, without decision numbers.
