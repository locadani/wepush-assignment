# Development practices

Rules to follow when writing code in this project. What to build is in [DECISIONS.md](DECISIONS.md).

1. **The server sends only what is needed.** A response never contains data the user must not see or the screen does not use; hiding it in the frontend is not enough. For example, a creator is sent only the number of other bids on a campaign.
2. **No duplicated logic.** Each rule is written once. Matching, pricing and winner selection live in `packages/core` and are used from there.
3. **Reuse components.** The frontend builds screens from shared components.
4. **No silent failures.** Every error is handled where something useful can be done, or passed on. It is logged on the server and, when a user action failed, shown to the user. No empty `catch`.
5. **Times are in UTC.** The database, API, worker and sample data use UTC only. Only the frontend converts: it shows local time and turns form input back into UTC.
6. **Follow the project's own words.** Names in the code match [GLOSSARY.md](GLOSSARY.md).
7. **Validate on the server.** The server checks every input; checks in the frontend are only for convenience.
8. **Keep it simple.** No features, layers or libraries beyond what is agreed.
9. **Test the rules.** Matching, pricing, winner selection, bidding and closing have tests.
