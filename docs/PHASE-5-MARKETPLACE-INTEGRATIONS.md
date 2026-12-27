# Phase 5 — Marketplace integrations and release notes

This branch contains the code work for the current marketplace integration batch. It is **not** a production deployment sign-off.

## Implemented

### Vendor onboarding and operations
- Vendor onboarding writes applications through the existing authenticated vendor API and shows the persisted application reference and status.
- The dashboard loads the authenticated vendor record and gates product/order management on approval.
- Shopify product management remains on the existing Shopify Admin connector.
- The dashboard now has a Shopify order panel. It reads the latest 50 orders and includes only line items belonging to the vendor's Shopify product mappings.
- Fulfillment requests are checked server-side for vendor ownership, order payment status, fulfillment-order state, Shopify line ownership, duplicate line IDs, and remaining quantity.
- Read-only reviewers can inspect permitted orders but cannot trigger fulfillment.

### Public storefront and homepage
- The homepage featured-vendor section now loads approved vendors from the database rather than sample vendor cards.
- Public vendor pages combine existing internal products with that vendor's mapped Shopify products. Only active products published to the connected Shopify app are included from Shopify.
- Vendor catalogue counts include the legacy product records and Shopify product mappings. This is a listing count, not a live count of available-to-sell units.
- Homepage product shelves and mobile shop/product detail screens use the Shopify Storefront catalogue.
- Unverified sample metrics, testimonials, and claims about guaranteed global shipping/payment handling were removed from the homepage.

### Mobile catalogue and checkout
- Mobile browse, product details, selected-variant pricing, imagery, and cart totals are connected to the Shopify Storefront API.
- The mobile cart creates a Shopify cart and opens Shopify's hosted HTTPS checkout. It no longer shows a false “order placed” success message.
- Native app builds must set `EXPO_PUBLIC_API_BASE_URL` to the deployed API origin. The web client uses same-origin API routes.
- Mobile shopping is guest checkout for now. Clerk native sign-in, cross-device account state, and server-synced cart/wishlist are not implemented.

### Newsletter interest list
- The homepage records an email address only after the visitor explicitly consents.
- Email addresses are normalized, validated, and stored in `newsletter_subscriptions` with `pending` status. Repeated submissions update the existing record.
- The endpoint has a basic in-process IP rate limit.
- This is an early-access interest list, **not an active email subscription or campaign service**. No email, confirmation, campaign, unsubscribe message, bounce processing, or suppression-list sync is delivered.

### Trend Desk
- Editorial decisions are stored centrally in `trend_desk_decisions` rather than browser local storage.
- Only administrators or users with `publicMetadata.trendEditor = true` or `publicMetadata.role = "trend_editor"` can view and modify editorial decisions.
- The production API exposes the public Pinterest RSS-based inspiration feed at `GET /api/trends`; results are cached and the last good feed is retained if a refresh returns no usable items.
- The carousel retains Afrotextile-curated editorial fallback imagery when public pins are unavailable.
- Pinterest RSS is an unofficial external source, not an official Pinterest API integration. Availability, content, image URLs, and feed format can change without notice.

## Database changes

Two new tables are added:
- `newsletter_subscriptions`
- `trend_desk_decisions`

Before applying changes, back up the target database, confirm the environment and connection string, and inspect the planned schema changes. The repository command is:

```bash
pnpm --filter @workspace/db push
```

Do not run a force push against a production database. The migration has **not** been applied to production by this branch.

## External configuration still required

1. **Shopify:** authorize the connected Admin app for the order, fulfillment, product, inventory, publication, and product-listing operations used by the new routes. Reconnect the connector after changing scopes. Complete a staging smoke test for product visibility, vendor-specific order isolation, and fulfillment.
2. **Mobile:** set `EXPO_PUBLIC_API_BASE_URL` in each native build environment and rebuild. Test the native app on physical devices and verify hosted checkout from both Android and iOS.
3. **Trend Desk:** assign Trend Desk metadata only to approved editors; confirm Clerk configuration in the deployed API.
4. **Email:** select and configure a delivery provider before turning the waitlist into an email subscription service. Add double opt-in, unsubscribe handling, suppression and bounce processing before sending campaigns.
5. **Pinterest:** an officially supported Pinterest API/partner integration requires the corresponding app access, credentials, and approvals. The current RSS route is best-effort only.
6. **Deployment:** apply and verify database changes in staging, provision secrets, configure monitoring and backups, and then deploy via the project's release process.

## Remaining work not safely completed in this branch

- **Shopify webhook mirror / unified order reporting:** Shopify orders appear in the vendor dashboard through live Admin API reads, but are not mirrored into the legacy `orders` and `order_items` tables. Those tables require an internal authenticated customer and a foreign key to the legacy product table, which Shopify guest checkout orders do not reliably provide. A proper mirror needs a separate Shopify order schema, idempotent webhook ingestion, raw-body HMAC verification, a webhook secret, and registered webhook subscriptions. These require the Shopify app configuration and public callback URL; they must not be approximated by writing Shopify IDs into legacy columns.
- **Mobile account synchronization:** native Clerk sign-in and cross-device cart/wishlist sync require selecting/configuring the Expo auth SDK and deep-link settings.
- **Email delivery:** provider credentials and operational unsubscribe/consent workflows are not present.
- **Official Pinterest API:** partner credentials/approval are not present.
- **Live end-to-end verification and production release:** require a configured staging database, Shopify connector scopes, Clerk accounts, native builds, and deployment access.

## Verification and release rule

The current GitHub Actions workflow on this branch has passed:
- shared-library typechecking;
- web, mobile, and API typechecking;
- API unit and database integration tests;
- marketplace web build;
- API server build.

That CI result does not prove that connected Shopify, Clerk, Pinterest, email, or production database services are configured correctly. Before merge or deployment, require the staging database migration, live Shopify smoke tests (including vendor isolation and fulfillment), authenticated Trend Desk tests, and web plus native mobile checkout verification.
