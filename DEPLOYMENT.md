# Public web deployment

The web app and API run together on one origin. The mobile and presentation artifacts remain separate.

## Build and run

Use Node 24 and pnpm 10.

```sh
corepack enable
corepack prepare pnpm@10 --activate
pnpm install --frozen-lockfile
pnpm run build:public
pnpm run start:public
```

The server listens on `PORT` or 3000 by default. Open the root page and `/trends`. Run the smoke check against the running service.

```sh
pnpm run check:public https://your-domain.example
```

## Render

The repository includes `render.yaml` for a Node web service. Create a Blueprint from the repository in Render and supply the environment values requested by the blueprint. Choose a hosting plan before provisioning.

- `DATABASE_URL` points to the PostgreSQL database used by the marketplace.
- `VITE_CLERK_PUBLISHABLE_KEY` is the web app's publishable key, available during the build.
- `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` are the API's Clerk values.

The app uses the existing Drizzle schema in `lib/db`. Prepare a new database using the project's schema tooling before accepting traffic. For an existing database, review schema changes and backups before applying them. Configure any optional Shopify and object-storage integrations needed for your deployment using their existing provider settings.

The web build assumes the site is hosted at the domain root. The API serves the built web files and returns the app for client-side routes. Pinterest trends depend on the upstream public feeds being available.

## Verification

After startup, check `/api/healthz`, reload `/trends` directly, and run the smoke check above. Also verify sign-in, catalog browsing and checkout with the configured providers before announcing the site.
