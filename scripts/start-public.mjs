import { fileURLToPath } from "node:url";

process.env.NODE_ENV = "production";
process.env.SERVE_WEB = "1";
process.env.PORT ||= "3000";
process.env.WEB_DIST_DIR ||= fileURLToPath(new URL("../artifacts/afrotextile/dist/public/", import.meta.url));

await import("../artifacts/api-server/dist/index.mjs");
