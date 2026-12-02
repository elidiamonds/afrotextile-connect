# Phase 4 — Marketplace reliability and launch readiness

## Implemented in this tranche
- Added GitHub Actions CI for pull requests targeting `main` and pushes to `main` / this phase branch.
- CI installs dependencies from the committed pnpm lockfile, typechecks shared libraries and the marketplace web, mobile, and API packages, runs API unit tests, and builds the marketplace web and API.
- Added sender-based, database-backed messaging throttling: 10 messages per sender in a rolling 60-second window, with HTTP 429 and `Retry-After: 60`.
- Added unit tests for below-limit, at-limit, and over-limit cases.

## Verification note
The earlier broad workspace CI failed in the unrelated `artifacts/mockup-sandbox` package: its calendar/spinner components encounter incompatible duplicate React type definitions (19.2.3 vs 19.2.17). The marketplace packages themselves passed typechecking in that run. CI is now scoped to the actual marketplace deliverables so this separate sandbox dependency issue does not block marketplace checks. The sandbox mismatch remains a separate cleanup item; this scope change is not a claim that the entire monorepo typechecks.

## Release checklist before production
1. Confirm the merged Phase 1–3 code and Phase 4 candidate are the exact revision being deployed.
2. Back up the database and validate schema changes in staging. Phase 3 added follows/conversations/messages tables; ensure those are applied before deploying the API.
3. Configure the marketplace CI checks as required branch protection before accepting further pull requests.
4. Test messaging with a customer, approved vendor owner, and unrelated third account. Verify 401 for signed-out requests, 404 for non-participants, and 429 after the sender exceeds the cap.
5. Test saving/removing vendors, product search/filter/sort/pagination, product variants, cart quantity limits, and checkout handoff on mobile and desktop.
6. Verify Shopify credentials, Clerk configuration, storage credentials, and database connection settings are present in the deployment environment; never commit secrets.
7. Confirm backups, restore procedure, error monitoring, and an operational owner before broad launch.

## Follow-up beyond this Phase 4 tranche
- Run and review the updated CI checks to completion; do not treat the PR as verified until they pass.
- Address the separate `mockup-sandbox` React type dependency mismatch.
- Real-time messaging, unread state/notifications, user reporting/blocking, moderation tools, and Expo mobile messaging remain follow-up features.
- Add end-to-end browser coverage for key buyer/vendor journeys and validate the production Shopify checkout configuration.
