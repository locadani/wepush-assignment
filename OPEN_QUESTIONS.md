# Open questions

When a question is answered, move it to [DECISIONS.md](DECISIONS.md).

## 1. Screens, graphics and campaign form

To discuss, including the look of the app. Proposal, not agreed:

- Screens: start (pick an advertiser or creator); advertiser campaign list; new campaign; campaign detail ("close now", all bids and results after closing); creator matched campaigns (ranked, filter, bid in the row); creator "My bids".
- Form: title (required), budget and target CPM (above 0), deadline (in the future), platform, genre, minimum followers (0 or more), optional minimum engagement rate (0 to 100%). The server checks the rules and the form shows the errors.
- Assumptions: title is a new field, with no description; campaigns cannot be edited or deleted ("close now" aside); advertisers see only the number of bids before closing; times are shown in local time and stored as UTC; the interface is in English.

## 2. Database design

Draft, not agreed:

```
advertisers   id, name
creators      id, name
social_media  id, creator_id -> creators, platform (tiktok|instagram), handle, profile_link,
              genre, followers, engagement_rate, average_views
campaigns     id, advertiser_id -> advertisers, title, budget_cents, target_cpm_cents,
              bidding_deadline, platform (tiktok|instagram|both), genre, min_followers,
              min_engagement_rate (optional), status (open|failed_1|failed_2|failed_3|gave_up|closed)
bids          id, campaign_id -> campaigns, social_media_id, creator_id, amount_cents,
              result (empty until closing, then won|lost), updated_at
              unique (campaign_id, creator_id)
              (social_media_id, creator_id) -> social_media (id, creator_id)
```

- `bids.creator_id` repeats what the profile already says, so the database can enforce one bid per creator per campaign. The two-column foreign key keeps them consistent. This changes point 7, which says the creator is found through the profile.
- Assumptions: money is stored as whole cents; `advertiser_id` links a campaign to its advertiser; `updated_at` is the bid time used by the tie-break (point 30); the number of bids and the "closing" label are computed, not stored.
