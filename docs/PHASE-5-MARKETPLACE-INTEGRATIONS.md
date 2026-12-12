# Phase 5 — Marketplace integrations and release notes

This document describes the implementation on `phase-5-unified-marketplace-operations`. It is not a production deployment sign-off.

## Implemented in this branch

### Vendor operations
- Vendor onboarding submits applications to the authenticated vendor API.
- The vendor dashboard loads the persisted vendor record and only exposes product and order operations to approved vendors.
- The dashboard includes both the existing internal-marketplace order manager and a separate live Shopify order panel.
- Shopify orders are fetched server-side and filtered against the vendor-to-Shopify-product ownership mapping. A vendor does not receive unrelated products from another seller's order.
- Fulfillment requests are revalidated server-side against vendor ownership, Shopify fulfillment-order IDs, remaining quantities, open fulfillment-order status, and paid order status before calling Shopify.

### Web and mobile commerce
- The web homepage, web shop, mobile shop, and mobile product-detail screen use the Shopify Storefront catalogue.
- Mobile cart totals are calculated from the selected Shopify variant price.
- Mobile checkout creates a Shopify Storefront cart and opens the hosted Shopify checkout. The mobile app no longer displays a false order-success message before payment.
- Mobile product and catalogue requests use the API origin configured through `EXPO_PUBLIC_API_BASE_URL`. Set it to the API origin (scheme and host only, no trailing slash) in the native build environment. The web build uses same-origin API requests.

### Newsletter
- The homepage captures an explicit consent choice and persists normalized email addresses in `newsletter_subscriptions` with `pending` status. The interest list does not claim to send or subscribe users to email campaigns until a delivery provider and unsubscribe process are configured.
- Invalid addresses are rejected; repeated signups update the existing subscription; the endpoint has a basic per-process IP rate limit.
- This is a subscription database, not an email campaign system. No welcome email, confirmation email, unsubscribe link delivery, or marketing campaign is sent until an email provider and its credentials are configured.

### Trend Desk
- Editorial decisions for the current curated signal IDs are stored centrally in `trend_desk_decisions`.
- Only administrators or users with `publicMetadata.trendEditor = true` / `publicMetadata.role = "trend_editor"` can view and change those decisions.
- The Pinterest inspiration carousel calls the production API route `GET /api/trends`. The API reads public Pinterest RSS feeds, caches them for 24 hours, and returns a fallback-friendly response. The carousel retains Afrotextile-curated editorial imagery when external feeds are empty or unavailable.
- The Pinterest source is a public RSS feed, not an official Pinterest API integration. Feed availability, completeness, image URLs, and refresh timing are controlled by Pinterest and may change without notice. Editorial review remains necessary.

## Required environment and service setup

1. Back up the target database and apply the two new tables using the repository's Drizzle push command in the intended environment:

   `pnpm --filter @workspace/db push`

   Run this only after confirming the active database connection and schema. Do not use `push-force` as a shortcut. The new tables are `newsletter_subscriptions` and `trend_desk_decisions`.

2. Set `EXPO_PUBLIC_API_BASE_URL` for each native Expo build to the deployed API origin. Rebuild the native app after changing it; this is a public URL setting, not a secret.

3. Ensure the connected Shopify Admin app has the required order-read and fulfillment-write permissions, in addition to product, inventory, publication, and product-listing permissions used by vendor catalogue management and the public storefront product lookup. Reconnect/re-authorize the Shopify connector after changing scopes. The vendor order list requests the 50 most recent orders and includes only mapped products. Historical order access beyond Shopify's normal order-access window may require additional Shopify approval.

4. Configure Clerk in the web/API environment. Assign Trend Desk access only to trusted staff using the metadata values documented above.

5. Configure an email delivery provider before advertising newsletter confirmation or campaign delivery. The current endpoint only records consent and the subscription address.

6. Verify the production API can reach the public Pinterest RSS endpoints. A Pinterest feed failure should leave the editorial fallback visible; it must not block the rest of the site.

## Known work still requiring service configuration or further implementation

- Shopify order retrieval/fulfillment is a live Admin API read/write path. It is not an inbound Shopify webhook mirror into the internal `orders` tables. Internal marketplace orders and Shopify Storefront orders remain separate sources of truth.
- Shopify-managed vendor products are displayed on public vendor pages; vendor listing counts include Shopify product mappings and legacy published marketplace products. Vendor storefront product results are cached briefly and the last good result is served during transient Shopify outages.
- Newsletter double opt-in, unsubscribe link delivery, email campaigns, bounce handling, and suppression-list synchronization require an email provider.
- Pinterest RSS is an unofficial external feed. An officially supported Pinterest API/partner integration would require the appropriate app access, credentials, and review.
- End-to-end testing against a connected Shopify store, Clerk accounts, a configured database, and actual mobile builds is still required. CI typecheck/build/test results must be green before merge.
- Production deployment, DNS, Shopify scope authorization, database migration, secret provisioning, monitoring, backup/restore verification, and app-store publishing are not performed by this branch.

- Shopify Storefront orders and legacy internal marketplace orders remain separate sources of truth. There is not yet an inbound Shopify webhook mirror into the internal `orders` and `order_items` tables, so unified reporting/reconciliation still requires a webhook or reconciliation job.
- The mobile app currently supports guest Storefront shopping and hosted checkout. Clerk mobile sign-in, cross-device account state, and server-synced wishlist/cart are not implemented because the Expo Clerk SDK and native redirect configuration are not installed/configured in this repository.

## Release rule

Do not merge or deploy this branch solely because the code changes are committed. Require successful CI, a staging database migration, a connected-Shopify smoke test (vendor ownership and fulfillment included), an authenticated Trend Desk test, and web plus native mobile checkout verification first.
