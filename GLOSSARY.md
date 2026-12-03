# Glossary

The words used in this project and what they mean. Status: agreed on 2 Dec 2026; **Target CPM** updated and **Suggested price** added on 3 Dec 2026, **Bid** and **Engagement rate** updated, **Match** updated and **Possible earnings** added on 3 Dec 2026.

## People

- **Advertiser:** creates campaigns and pays for them.
- **Creator:** the person who makes content. Owns one or more profiles.
- **Profile:** one TikTok or Instagram account owned by a creator (`socialMedia` in the data model).

## Campaigns and bids

- **Campaign:** an advertiser's request for content, with a budget, a deadline, requirements and a target CPM.
- **Budget:** the most the advertiser pays in total for a campaign.
- **Bidding deadline:** the moment bidding closes.
- **Requirements:** the conditions a profile must meet to take part (platform, genre, minimum followers, optional minimum engagement rate).
- **Bid:** an offer to work on a campaign for one total amount of money (not a price per 1,000 views). A creator makes it with one of their profiles, at most one per campaign.
- **Winner:** a winning bid (not a person), selected when the campaign closes. A campaign can have several.
- **Closing:** the scheduled job that, after the deadline, picks the winners and marks the campaign closed.
- **Match:** a campaign still before its deadline whose requirements a profile meets.
- **Possible earnings:** `averageViews` / 1000 * target CPM, never more than the budget. Used to rank matches.

## Numbers

- **Followers:** the number of accounts subscribed to a profile.
- **Average views:** the number of views on a typical recent video (`averageViews`).
- **Engagement rate:** the share of an audience that reacts (likes, comments, shares). Means (likes + comments + shares) / views, averaged over recent videos; in this project it is a fixed sample value.
- **CPM:** the price of 1,000 views.
- **Target CPM:** the most the advertiser pays per 1,000 expected views, counted on all winners together.
- **Suggested price:** the amount the app proposes a creator bids: `averageViews` / 1000 * target CPM, never more than the budget.
