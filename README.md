# Creator campaign marketplace

Advertisers create campaigns, creators see the campaigns that match their TikTok or Instagram profiles, ranked, and bid on them. When the bidding deadline passes, a scheduled worker closes the campaign and picks the winning bids within the budget.

There is no login: on the start page you pick who you are acting as. Each row shows what helps to choose.

The reasons behind every choice are in [DECISIONS.md](DECISIONS.md) (numbered points, cited here as "D12"). The API is described in [API.md](API.md) and the words used in [GLOSSARY.md](GLOSSARY.md).

## Run it

You need only Docker.

```sh
docker compose up --build
```

Open <http://localhost:8080>. The first start creates the tables and loads made-up sample data: 2 advertisers, 8 creators, 6 campaigns and a few bids.

- **Quick demo:** the worker checks for overdue campaigns every 60 seconds. For a demo, make it every 3 seconds:
  `CLOSING_INTERVAL_SECONDS=3 docker compose up --build`
- **Reset the sample data:** `docker compose down -v` deletes the database volume; the next `docker compose up` loads the sample data again.
- **Start empty:** `SEED_DATA=false docker compose up` (on an empty database). Advertisers and creators can then be created from the start page.
- **Stop:** `docker compose down` (data is kept) or `docker compose down -v` (data is deleted).

### Delete containers, data and images

Run these in the project folder, the same one you ran `docker compose up` from.

| To remove | Command |
|---|---|
| Containers (data and images are kept) | `docker compose down` |
| Containers and data | `docker compose down --volumes` |
| Containers, data and images | `docker compose down --volumes --rmi all` |

The last command removes the app's image (`wepush-app`) and the database image (`postgres:18-alpine`). Docker keeps an image that another container still uses.

Building the app can also leave behind the Node base image and the build cache:

```sh
docker image rm node:26-alpine   # "No such image" means there is nothing to remove
docker builder prune             # removes the unused build cache of all projects, not only this one
```

To check what is left: `docker ps -a`, `docker volume ls` and `docker image ls`.

### Tests

The tests need Node 24 or later (checked with Node 26) and a real PostgreSQL. They use the database container, which is published on `127.0.0.1:5433`:

```sh
npm ci
docker compose up -d db
npm run typecheck
npm test
```

Each test file that uses the database creates its own temporary database and drops it afterwards, so the app's data is not touched. With no database the tests fail; they are not skipped. To use another PostgreSQL, set `DATABASE_URL` to a server URL.

GitHub Actions runs the same type checks and tests on every push ([ci.yml](.github/workflows/ci.yml)).

## A short walkthrough

1. Pick **Peak Nutrition**. "Summer protein launch" is already closed: the worker closed it on start. Open it to see the winners, the losers and the totals against the budget and target CPM. An advertiser sees every bid on their campaigns, also before closing.
2. Go back with **switch** and pick **Daniel**. "Morning workout shake" is matched; his profiles are on the left. The suggested price is €500, capped at the budget (his uncapped price would be €1,200). Place a bid. (This campaign also closes by itself 10 minutes after the sample data was loaded.)
3. Switch to **Peak Nutrition**, open "Morning workout shake" and click **Close now**. This only moves the deadline to now; the worker then closes the campaign as usual. Click **Refresh** after a few seconds (with the 3-second interval) to see the result.
4. Switch to **Daniel** and open **My bids** to see that the bid won.

As a creator you place a first bid on **Matched campaigns**; on **My bids** you can change an open bid (amount or profile) or withdraw it. As an advertiser you can create a campaign. On the start page you can also create a new advertiser, or a new creator with a TikTok profile, an Instagram profile or both; they cannot be edited or deleted.

Profile links are stored as `example.com` addresses and are not shown. A database loaded before the sample names changed keeps the old ones until it is reset.

## How it is built

| Part | What it does |
|---|---|
| `apps/web` | React + Vite screens. |
| `apps/api` | REST API on Fastify. |
| `apps/worker` | The closing job: a Node process with a timer, no queue. |
| `packages/core` | The rules: matching, pricing, winner selection, states. No database access, so the API, the worker and the browser all use the same code. |
| `packages/db` | PostgreSQL schema (Drizzle ORM), migrations and sample data. |

TypeScript everywhere, one repository with npm workspaces. Node runs the TypeScript directly; only the web is built. Tests use Vitest, and the database tests run against a real PostgreSQL. A `migrate` step in Docker Compose creates the tables (and loads the sample data) before the API and the worker start.

**One Docker image** serves the migrate step, the API, the worker and the web; Compose picks the command. It keeps the setup to one Dockerfile and one build, which is what a reviewer needs to run it quickly. The cost is a larger image than each service needs, and the web is served by `vite preview`, which is not a production web server. See [production](#running-it-in-production).

### Data model

```
advertisers   id, name
creators      id, name
social_media  id, creator_id, platform, handle, profile_link, genre, followers, engagement_rate, average_views
campaigns     id, advertiser_id, title, description, budget_euros, target_cpm_cents, bidding_deadline,
              platform (tiktok|instagram|both), genre, min_followers, min_engagement_rate,
              status (open|closed|closing_failed), failed_attempts
bids          id, campaign_id, social_media_id, creator_id, amount_euros, result (won|lost), updated_at
```

A campaign can have several winners, so the result is on each bid, not a single assigned creator on the campaign (D1). A bid is made with one profile, but `bids.creator_id` repeats the profile's owner on purpose: a unique rule on (campaign, creator) lets the database enforce one bid per creator per campaign, and a two-column foreign key keeps the creator and the profile consistent (D62).

Money is in whole euros, the target CPM in cents, and money rules are checked with whole numbers only, never with decimal division (D80).

## Matching

A profile matches a campaign if the deadline has not passed, the platform and genre fit, the profile has at least the minimum followers and, if the campaign sets one, at least the minimum engagement rate (D18). These are hard filters: they are the requirements the advertiser chose.

A creator sees each matched campaign once. If several of their profiles match, a selector lists them (D14). The list is ranked by **possible earnings**, highest first, and ties go to the earlier deadline (D19). Possible earnings is what the campaign would pay for the creator's best matching profile at the target CPM. Creators care most about what they can earn, so that comes first.

## Pricing

The advertiser enters one commercial goal: the **target CPM**, the most they pay per 1,000 expected views. Expected views are the profile's **average views** on recent videos. CPM is the language advertisers already use, and average views turn it into a price for each creator.

- **Suggested price** = average views / 1,000 × target CPM, rounded down to whole euros, never more than the budget (D22, D51). When it is capped, the creator sees the uncapped price and the difference (D23).
- A creator bids **one total price** for one video, not a price per 1,000 views, so the cost is known when the campaign closes (D5).
- A bid above the budget is rejected. A bid above the target CPM is accepted, with a warning: it can win only if cheaper bids bring the average down (D24).
- On each card the creator sees the budget, target CPM, their average views, the suggested price, their own price per 1,000 views as they type, the number of bids and the deadline, and one sentence on how winners are picked (D29).

### Picking the winners

Winners are the combination of bids with the **most total expected views** such that together they stay **within the budget** and **within the target CPM** (total amount / total expected views × 1,000). Each winner is paid their own bid. If no combination meets both limits, there are no winners (D25).

Why: the advertiser wants as many views as possible for the money, and the target CPM is a goal for the campaign as a whole. Judging on views, not on price alone, also reduces the risk of paying for a video that nobody watches.

Ties are decided by lowest total cost, then fewest creators (easier to manage), then the combination whose latest bid came earliest (D30).

The best combination is found exactly, not by a greedy rule, with the Nemhauser-Ullmann method: bids are added one at a time, keeping only combinations that no other beats on both cost and views (D50). A test compares it with checking every combination on thousands of small random cases.

## Bidding and closing

- A bid can be placed, changed or withdrawn only before the deadline. After the deadline, bids are rejected even if the worker has not closed the campaign yet (D16, D57).
- The worker runs every `CLOSING_INTERVAL_SECONDS` (default 60) and closes every open campaign whose deadline has passed, also those missed while it was off (D31, D38).
- **Bids lock the campaign row; closing claims it.** Every bid transaction first locks the campaign row for sharing and checks the deadline. Closing claims the campaign by changing its status from `open` to `closed` in one statement, which waits for any bid in progress. So a bid is either counted in the closing or rejected, never lost. All time checks use the database clock (D96-D103).
- Each campaign is closed once: a second run finds it already `closed` and does nothing. Winners, losers and the `closed` status are saved together or not at all (D32, D34).
- **Retries:** a failed closing is undone and tried again on the next run. After 4 failed attempts the campaign becomes "closing failed": with the default interval that is about 3 minutes after the first attempt. There is no retry button: an administrator has to fix it in the database (D35, D37).
- **No timeout:** the closing transaction has no time limit. If a bid transaction hung while holding the campaign row, closing would wait for it, and so would the rest of that run.
- "Close now" is a debugging button only: it moves the deadline to now, so there is one way of closing. It would not be in production (D39).
- Between the deadline and the closing, the campaign shows as "closing". Open pages do not update by themselves; reload (or click Refresh on a closing campaign) to see changes.

## Known limits

These are choices, not oversights. Each says how it could be expanded.

- **The advertiser carries the risk of a weak video.** The price is fixed up front. Judging bids on past views reduces the risk; paying partly on verified views would share it (D5).
- **Cheaper bids can balance expensive ones.** The target CPM limits the winners together. With a target of €10 and two profiles of 10,000 average views each, bids of €50 and €150 both win; the advertiser still gets the views at the target (D49). In the extreme case one bid can be very expensive for its views: with a €1,000 budget and €10 target, €100 for 100,000 views and €900 for 100 views both win, so the second costs €9,000 per 1,000 views. A per-creator maximum CPM, or a review step where the advertiser excludes bids, would fix this (D74).
- **Creators are paid their own bid,** so they have a reason to ask more than their cost. A different auction rule (for example, paying the price that would still have won) could change this (D76).
- **Only views drive price and ranking.** Followers and engagement only filter. A score that also weighs engagement could be added (D76).
- **Ranking ignores competition,** and the chance of winning is not estimated (D29, D76).
- **Creators do not see other creators' offers,** only how many bids there are (D28).
- **An advertiser sees the amounts before closing** and could use "close now" at a convenient moment. "Close now" is a debugging button only (D39, D124).
- **Cross-posting is not priced:** a bid is for one video on one profile. Posting on a second profile could be an add-on, but it brings in discounts and more (D8).
- **Profile numbers are made up or typed in by the creator,** and fixed. Real numbers would come from the TikTok and Instagram APIs, which need app approval and each creator's permission; numbers typed in by creators could be inflated (D9, D76).
- **Views are not verified;** the agreed price is paid (D11). See production.
- **A bid can be withdrawn at the last second,** and no history of bids is kept (D57).
- **No login,** so one person can act as several creators (D76).
- **Nothing happens after winning:** no acceptance, delivery or payment (D76).
- One genre per profile and campaign; one currency, euros (D20, D27).
- **Winner selection grows with the number of bids times the budget in euros** (at most budget + 1 combinations are kept). Very large budgets with many bids would need another approach (D50).
- **The worker closes campaigns one at a time,** and a short database outage can use up all 4 closing attempts (D76).

## Running it in production

- **Separate images and static web.** One small image each for the API and the worker, and the web built once to static files served by a CDN or web server, instead of `vite preview`.
- **Managed PostgreSQL** with backups. Migrations run as a release step before the new version starts.
- **Logs, health checks and alerting.** The API logs JSON lines and the worker logs each closing and failure; production needs them collected, health checks for each service, and an alert when a campaign reaches "closing failed" (D34, D37).
- **Timeouts.** Set a lock or statement timeout on the closing transaction, so one stuck transaction cannot hold up a whole run.
- **More than one worker is safe** because a campaign can be claimed only once; campaigns could also be closed in parallel.
- **Each bid keeps the average views it was judged on,** so old results do not appear to change when profile numbers are refreshed (D66).
- **Real profile numbers and verified views,** through the platforms' APIs with each creator's permission (OAuth), refreshed regularly. After the video is posted, its real views can be read the same way, and part of the payment could depend on them (D5, D9, D11).
- **Login** for advertisers and creators, pagination of lists, and no "close now" button (D39, D76).
- Secrets (the database password) from a secret store, not a fixed value in `docker-compose.yml`.
