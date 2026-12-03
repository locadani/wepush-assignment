# API contract

The agreement between `apps/api` and `apps/web` (decision 78). Behaviour comes from [DECISIONS.md](DECISIONS.md); where the two differ, DECISIONS wins. Points marked **(A)** were assumptions made while drafting; the author approved them on 3 Dec 2026.

## General

- All paths start with `/api`. Requests and responses are JSON. **(A)**
- "Acting as": the advertiser or creator ID is part of the path. There is no header, cookie or session. **(A)**
- IDs are integers. Times are ISO 8601 strings in UTC (`2026-12-05T17:00:00.000Z`).
- Money: fields ending in `Euros` are whole euros; fields ending in `Cents` are integer cents.
- `engagementRate` values are percentages as numbers (`4.25`), also when the database returns a string. **(A)**
- The API sends no calculated price per 1,000 views, warning or result total. The web calculates them with `packages/core` (decisions 65, 80), which therefore must run in the browser. **(A)**

## Shared values

| Name | Values |
|---|---|
| `Platform` | `tiktok`, `instagram` |
| `CampaignPlatform` | `tiktok`, `instagram`, `both` |
| `Genre` | `fitness`, `beauty`, `food`, `tech`, `travel` |
| `CampaignState` | `open`, `closing`, `closed`, `closing_failed` |
| `BidState` | `open`, `closing`, `closing_failed`, `won`, `lost` |

`closing` is worked out by the server (decision 33).

## Errors

```json
{ "error": { "code": "validation", "message": "Check the fields", "fields": { "budgetEuros": "Must be at least 1" } } }
```

`fields` is present only for `validation`; its keys are request field names. `message` can be shown to the user. **(A)**

| Status | `code` | When |
|---|---|---|
| 400 | `validation` | A field, parameter or body is missing or invalid |
| 400 | `above_budget` | Bid above the budget |
| 400 | `profile_not_matching` | The profile is not the creator's or does not match the campaign (new and changed bids) |
| 404 | `not_found` | Unknown ID, a campaign of another advertiser, or no bid to withdraw |
| 409 | `bidding_closed` | Bid or withdrawal after the deadline or on a campaign that is not open; "close now" when not open |
| 500 | `internal` | Anything else; logged, no details sent |

## Start

### `GET /api/users`

```json
{ "advertisers": [{ "id": 1, "name": "Peak Nutrition" }], "creators": [{ "id": 1, "name": "Emma" }] }
```

The header takes the acting user's name from this list. **(A)**

### `GET /api/start`

What the start page shows to choose from (decision 129).

```json
{ "advertisers": [{ "id": 1, "name": "Peak Nutrition", "campaignCount": 3, "openCampaignCount": 2, "genres": ["fitness", "food"] }],
  "creators": [{ "id": 1, "name": "Emma", "openBidCount": 1,
                 "profiles": [{ "platform": "tiktok", "handle": "@emma.fit", "genre": "fitness" }] }] }
```

### `POST /api/advertisers` and `POST /api/creators`

New users (decision 133). Both return `201 { "id": 3 }`.

```json
{ "name": "Bright Labs" }
```

```json
{ "name": "Nina", "profiles": [{ "platform": "tiktok", "handle": "@nina.fit", "genre": "fitness",
                                 "followers": 20000, "engagementRate": 4.25, "averageViews": 8000 }] }
```

A creator has at most one profile per platform (decision 135). Errors in a profile are named by position, for example `profiles.0.handle`; a handle already used on the platform is one of them.

## Advertiser

### `GET /api/advertisers/:advertiserId/campaigns`

Newest first (highest ID first). **(A)**

```json
[{ "id": 1, "title": "Summer protein launch", "state": "open", "biddingDeadline": "...", "budgetEuros": 1000, "bidCount": 4 }]
```

### `POST /api/advertisers/:advertiserId/campaigns`

Rules are in decisions 53 and 54; the title has at most 100 characters (decision 109). Returns `201 { "id": 7 }`.

```json
{ "title": "...", "description": null, "budgetEuros": 1000, "targetCpmCents": 1000,
  "biddingDeadline": "...", "platform": "both", "genre": "fitness",
  "minFollowers": 10000, "minEngagementRate": null }
```

### `GET /api/advertisers/:advertiserId/campaigns/:campaignId`

```json
{ "id": 1, "title": "...", "description": null, "state": "closed", "biddingDeadline": "...",
  "budgetEuros": 1000, "targetCpmCents": 1000, "platform": "tiktok", "genre": "fitness",
  "minFollowers": 10000, "minEngagementRate": null, "bidCount": 3,
  "bids": [{ "bidId": 5, "creatorName": "Emma", "platform": "tiktok", "handle": "@emma.fit",
                "amountEuros": 480, "averageViews": 40000, "result": "won" }] }
```

`bids` holds every bid, in every state (decision 124). `result` is `null` unless `state` is `closed`. Order: winners first once closed, then by amount (lowest first), then by bid ID.

### `POST /api/advertisers/:advertiserId/campaigns/:campaignId/close-now`

No body. Returns `204`. Only for an `open` campaign before its deadline.

## Creator

### `GET /api/creators/:creatorId/profiles`

All of the creator's profiles, by ID (decision 126).

```json
[{ "profileId": 3, "platform": "tiktok", "handle": "@emma.fit", "genre": "fitness", "followers": 85000,
   "engagementRate": 6.4, "averageViews": 40000 }]
```

### `GET /api/creators/:creatorId/matches`

Only campaigns the creator has not bid on (decision 128). Ranked as in decision 19; remaining ties by campaign ID. **(A)**

```json
[{ "campaignId": 1, "title": "...", "description": null, "advertiserName": "Peak Nutrition",
   "genre": "fitness", "budgetEuros": 1000, "targetCpmCents": 1000, "biddingDeadline": "...", "bidCount": 4,
   "defaultProfileId": 3,
   "profiles": [{ "profileId": 3, "platform": "tiktok", "handle": "@emma.fit", "averageViews": 40000,
                  "suggestedPriceEuros": 400, "uncappedPriceEuros": 400 }],
   "bid": null }]
```

- `profiles` holds only matching profiles, highest `suggestedPriceEuros` first, then lowest ID. **(A)**
- `defaultProfileId` is the bid's profile (in a card of `GET .../bids`), otherwise the first of `profiles`.
- The price is capped when `uncappedPriceEuros > budgetEuros`. A `suggestedPriceEuros` of 0 is shown as "below €1" (decision 55).
- `bid` is always `null` here. In a card of `GET .../bids` it is `{ "profileId": 3, "amountEuros": 480 }`.

### `PUT /api/creators/:creatorId/campaigns/:campaignId/bid`

Places or changes the bid. **(A)** One call for both, so a repeated request or a second tab changes the same bid instead of failing.

```json
{ "profileId": 3, "amountEuros": 480 }
```

Returns `204`. Every successful call sets a new bid time, also if nothing changed. **(A)**

### `DELETE /api/creators/:creatorId/campaigns/:campaignId/bid`

Withdraws the bid (decision 57). Returns `204`.

### `GET /api/creators/:creatorId/bids`

Newest bid time first. **(A)**

```json
[{ "campaignId": 1, "campaignTitle": "...", "platform": "tiktok", "handle": "@emma.fit", "amountEuros": 480, "state": "open",
   "card": { "campaignId": 1, "...": "..." } }]
```

`card` has the shape of one item of `GET .../matches`, with `bid` filled in. It is `null` unless `state` is `open` (decision 128).
