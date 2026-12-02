import { sql } from "drizzle-orm";\nimport { text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { vendorsTable } from "./vendors";
import { table } from "./table";

export const vendorFollowsTable = table("vendor_follows", {
  id: text("id").primaryKey().default(sql`gen_random_uuid()::text`),
  userId: text("user_id").notNull(),
  vendorId: text("vendor_id").notNull().references(() => vendorsTable.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("vendor_follows_user_vendor_unique").on(t.userId, t.vendorId)]);
