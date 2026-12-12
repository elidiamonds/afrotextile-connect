import { sql } from "drizzle-orm";
import { text, timestamp } from "drizzle-orm/pg-core";
import { table } from "./table";

export const newsletterSubscriptionsTable = table("newsletter_subscriptions", {
  id: text("id").primaryKey().default(sql`gen_random_uuid()::text`),
  email: text("email").notNull().unique(),
  status: text("status").notNull().default("subscribed"),
  consentedAt: timestamp("consented_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
