# Creator campaign marketplace

Advertisers create campaigns, creators see the campaigns that match their TikTok or Instagram profiles, ranked, and bid on them. When the bidding deadline passes, a scheduled worker closes the campaign and picks the winning bids within the budget.

There is no login: on the start page you pick who you are acting as. Each row shows what helps to choose.

The reasons behind every choice are in [DECISIONS.md](DECISIONS.md). The API is described in [API.md](API.md) and the words used in [GLOSSARY.md](GLOSSARY.md).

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

### Delete containers and data

Run these in the project folder, the same one you ran `docker compose up` from.

| To remove | Command |
|---|---|
| Containers (data and images are kept) | `docker compose down` |
| Containers and data | `docker compose down --volumes` |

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

## How it is built

```mermaid
flowchart LR
    U["Browser"] -->|"localhost:8080"| W["web<br>React screens,<br>forwards /api"]
    W --> A["api<br>REST API"]
    A --> D[("db<br>PostgreSQL")]
    K["worker<br>closes overdue campaigns<br>every 60 seconds"] --> D
    G["migrate<br>creates tables, loads sample data,<br>then exits"] --> D
```

Each box is a separate Docker Compose service. The **worker** is separate from the API and does not talk to it: they share only the database. It is a process that is always running with its own timer, not a cron job.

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

A campaign can have several winners, so the result is on each bid, not a single assigned creator on the campaign. A bid is made with one profile, but `bids.creator_id` repeats the profile's owner on purpose: a unique rule on (campaign, creator) lets the database enforce one bid per creator per campaign, and a two-column foreign key keeps the creator and the profile consistent.

Money is in whole euros, the target CPM in cents, and money rules are checked with whole numbers only, never with decimal division.

## Matching, pricing and winners

1. **The advertiser creates a campaign** with their goal, a **budget** (the most they spend in total) and a **target CPM** (the most they want to pay per 1,000 views). They also set the deadline, platform, genre, minimum followers and optionally minimum engagement rate.
2. **Matching: the creator sees the campaigns they qualify for.** The campaign must still be open, and one of their profiles must fit its platform and genre and meet its minimums. These are the advertiser's own requirements, so there is no partial match. Highest possible earnings come first, as that is what creators care about most, then the earlier deadline.
3. **Pricing: the creator bids** one total price for one video, so the cost is known upfront. The app suggests average views / 1,000 × target CPM, at most the budget.
4. **After the deadline,** the winners are the bids with the most expected views within the budget and the target CPM. Each is paid their own bid. Ties go to the lowest total cost, then the fewest creators, then the earliest latest bid.

**Why:** CPM is a language advertisers already use, and average views turn it into a price for each creator. Budget and target CPM apply to the winners together, so the advertiser gets as many views as possible for the money.

## Bidding and closing

```mermaid
stateDiagram-v2
    state "open: bids can be placed, changed, withdrawn" as Open
    state "closing: deadline passed, no more bids" as Closing
    state "closed: winners and losers saved" as Closed
    state "closing failed: needs an administrator" as Failed
    [*] --> Open
    Open --> Closing: deadline passes, or Close now
    Closing --> Closed: worker run succeeds
    Closing --> Failed: 4th failed attempt (earlier ones are retried)
    Closed --> [*]
```

- **Deadline:** bids are rejected after it, even before the worker has run.
- **Worker:** every 60 seconds (configurable with `CLOSING_INTERVAL_SECONDS`) it closes all overdue campaigns, including those missed while it was off.
- **No lost bids:** a bid locks the campaign row and closing claims it, so a bid is either counted or rejected. All time checks use the database clock.
- **Once only, all or nothing:** a second run does nothing, and results are saved together with the `closed` status.
- **Retries:** a failed closing is retried; after 4 attempts it needs an administrator.

### How the winning group is found

We use the Nemhauser-Ullmann method, because it always finds the best group without trying every one.

- **Not greedy:** taking the best value for money first can miss the best group. With a €100 budget and a €12 target CPM, and bids of €60 for 7,000 views, €50 for 5,000 and €50 for 5,000, greedy takes the first and gets 7,000 views. The other two together get 10,000.
- **Not every group:** their number doubles with each bid; 30 bids make about a billion.

How it works:

1. Start with the empty group.
2. Add the bids one at a time, copying each group with the new bid added, if it stays within the budget.
3. Drop any group that another one beats: same or lower cost, with same or more views.
4. Take the group with the most views that is within the target CPM.

Dropping is safe: the better group stays better whatever is added later, and meets the target whenever the dropped one would. The target is checked only at the end, because a later cheap bid can bring the average down.

**Complexity:** O(n × min(B, 2ⁿ)), with n bids and a budget of B euros. At most B + 1 groups are kept (one per cost from €0 to B), and never more than the 2ⁿ that exist. Trying every group would be at least O(2ⁿ).

## Known limits

These are choices, not oversights. Each says how it could be expanded.

- **The advertiser carries the risk of a weak video.** The price is fixed up front. Judging bids on past views reduces the risk; paying partly on verified views would share it.
- **A very expensive bid can still win.** The target CPM is checked on the average of all winners, not on each bid. With a €1,000 budget and a €10 target, both of these win:

  | Bid | Expected views | Price per 1,000 views |
  |---|---|---|
  | €100 | 100,000 | €1 |
  | €900 | 100 | €9,000 |
  | **Together: €1,000** | **100,100** | **€9.99** |

  The second bid adds almost no views, but the first is so cheap that the average stays within the target. A maximum price per 1,000 views for each creator, or a review step where the advertiser excludes bids, would fix this.
- **Creators are paid their own bid,** so they have a reason to ask more than their cost. A different auction rule (for example, paying the price that would still have won) could change this.
- **Only views drive price and ranking.** Followers and engagement only filter. A score that also weighs engagement could be added.
- **The list does not consider the chance of winning.** Campaigns are ordered only by what the creator could earn, so a campaign with many bids can be above one with none. The chance of winning is not estimated; each card shows the number of bids.
- **Creators do not see other creators' offers,** only how many bids there are.
- **An advertiser sees the amounts before closing** and could use "close now" at a convenient moment. "Close now" is a debugging button only.
- **Cross-posting is not priced:** a bid is for one video on one profile. Posting on a second profile could be an add-on, but it brings in discounts and more.
- **Profile numbers are made up or typed in by the creator,** and fixed. Numbers typed in by creators could be inflated.
- **Views are not verified;** the agreed price is paid whether or not the expected views are reached.
- **A bid can be withdrawn at the last second,** and no history of bids is kept.
- **No login,** so one person can act as several creators.
- **Nothing happens after winning:** no acceptance, delivery or payment.
- One genre per profile and campaign; one currency, euros.
- **Winner selection can become slow.** Time grows as O(n × min(B, 2ⁿ)) (see [above](#how-the-winning-group-is-found)). Very large budgets with many bids would need another approach.
- **The worker closes campaigns one at a time,** so one slow closing delays all the ones after it.
- **A temporary problem can leave a campaign "closing failed" for good.** The 4 attempts are one interval apart, so a problem lasting about 3 minutes (with the default interval) uses them all. If the database cannot be reached at all, the failure cannot be saved and is not counted.

## Running it in production

- **Separate images and static web.** One small image each for the API and the worker, and the web built once to static files served by a CDN or web server, instead of `vite preview`.
- **Managed PostgreSQL** with backups. Migrations run as a release step before the new version starts.
- **Logs, health checks and alerting.** The API logs JSON lines and the worker logs each closing and failure; production needs them collected, health checks for each service, and an alert when a campaign reaches "closing failed".
- **Timeouts.** Set a lock or statement timeout on the closing transaction, so one stuck transaction cannot hold up a whole run.
- **Worker as a cron job.** I would run the worker as a separate service on a cron schedule: each run closes the overdue campaigns and exits, and a new run does not start while one is still going. This needs a small change, as today it is always running with its own timer.
- **More than one worker is safe** because a campaign can be claimed only once; campaigns could also be closed in parallel.
- **Save the average views on each bid.** Today a bid reads them from the profile. If profile numbers were updated later, a closed campaign would show different views and prices from those used to pick the winners.
- **Real profile numbers and verified views,** through the platforms' APIs with each creator's permission (OAuth), refreshed regularly. After the video is posted, its real views can be read the same way, and part of the payment could depend on them.
- **Login** for advertisers and creators, pagination of lists, and no "close now" button.
- Secrets (the database password) from a secret store, not a fixed value in `docker-compose.yml`.
