# Phase 4 — Marketplace reliability and launch readiness

## Implemented in this tranche
- Added a GitHub Actions CI workflow for pull requests and the main/Phase 4 branches.
- CI installs from the committed pnpm lockfile, runs workspace TypeScript checks, API tests, and the workspace build.
- Added shared-database-backed messaging throttling: each authenticated sender is limited to 10 messages in a rolling 60-second window. The API responds with HTTP 429 and `Retry-After: 60`. Since counts are queried from PostgreSQL, the cap is not tied to a single API process's memory.
- Added unit coverage for the throttle threshold.

## Release checklist before production
1. Confirm the merged Phase 1–3 code and Phase 4 candidate are the exact revision being deployed.
2. Back up the database and validate schema changes in staging. Phase 3 added follows/conversations/messages tables; ensure those are applied before deploying the API.
3. Configure CI checks as required branch protection before accepting further pull requests.
4. Test messaging with a customer, approved vendor owner, and unrelated third account. Verify 401 for signed-out requests, 404 for non-participants, and 429 after the sender exceeds the cap.
5. Test saving/removing vendors, product search/filter/sort/pagination, product variants, cart quantity limits, and checkout handoff on mobile and desktop.
6. Verify Shopify credentials, Clerk configuration, storage credentials, and database connection settings are present in the deployment environment; never commit secrets.
7. Confirm backups, restore procedure, error monitoring, and an operational owner before broad launch.

## Remaining Phase 4 work
- Build and typecheck results must be observed in GitHub Actions; no claim of successful CI is made until the workflow completes green.
- Real-time messaging, unread state/notifications, user reporting/blocking, moderation tools, and Expo mobile messaging remain separate follow-up work.
- Add end-to-end browser coverage for key buyer and vendor journeys and validate the production Shopify checkout configuration.
