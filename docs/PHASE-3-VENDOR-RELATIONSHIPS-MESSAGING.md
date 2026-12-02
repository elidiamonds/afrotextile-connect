# Phase 3: Vendor relationships and customer messaging

## Delivered in this branch

- Account-backed saved vendors using Clerk's authenticated user ID.
- Saved-vendor list and removal UI at `/saved-vendors`.
- Legacy browser-only saved vendors are offered for migration when the shopper signs in.
- Private customer/vendor conversations at `/messages`; storefronts link directly into a vendor conversation.
- Server verifies the signed-in customer or vendor owner for every conversation read and send.
- Only approved vendor storefronts can be followed or contacted to start a conversation.
- Message body validation: trimmed, 1–2,000 characters; no attachments or public contact details are exposed.
- Conversation list shows the other participant's display name to the vendor without returning the customer's Clerk ID.
- Mobile and desktop account navigation links.
- Existing vendor onboarding, ownership-checked dashboard, product/order management, and review history remain the vendor system of record.

## Database rollout (required before deploying the new API)

The three new tables are defined in the Drizzle schema:
`vendor_follows`, `vendor_conversations`, and `vendor_messages`.

1. Back up the production database and test the change in staging first.
2. Deploy this branch's source to the staging environment with the existing `DATABASE_URL` and `DB_SCHEMA` configuration.
3. Run the workspace schema sync from the repository root:

   ```bash
   pnpm --filter @workspace/db push
   ```

   Review the Drizzle plan/output before accepting changes. This repository uses schema push rather than a committed migration journal; do not run the command blindly against production.
4. Deploy the matching API server and web client commit together. The API routes are mounted under `/api`.
5. Test with two separate Clerk accounts: a customer and an approved vendor. Verify customer/vendor conversation access, and confirm a third account receives 404 for another user's conversation.
6. Promote staging to production only after the smoke test and backup/restore plan are confirmed.

No new secret is required; the feature uses the existing Clerk session and database configuration.

## Current limits / follow-on hardening

This is a functional first messaging release, not a full support/chat platform:
- Messages refresh when the inbox or thread is opened; no WebSocket/live delivery or email/push notification is configured.
- No unread/read receipts, reporting/blocking, attachments, or admin moderation queue.
- Add API-level throttling, spam controls, retention policy, and monitoring before broad public rollout.
- The Expo/mobile client has not yet been wired to these same account endpoints.
- Automated tests, TypeScript checks, and production browser verification still need to be run in the project's deployment environment.
