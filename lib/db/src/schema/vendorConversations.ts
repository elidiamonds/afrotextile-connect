import { sql } from "drizzle-orm";\nimport { text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { vendorsTable } from "./vendors";
import { table } from "./table";

export const vendorConversationsTable = table("vendor_conversations", {
  id: text("id").primaryKey().default(sql`gen_random_uuid()::text`),
  customerUserId: text("customer_user_id").notNull(),
  vendorId: text("vendor_id").notNull().references(() => vendorsTable.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("vendor_conversations_customer_vendor_unique").on(t.customerUserId, t.vendorId)]);
