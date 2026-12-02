import { sql } from "drizzle-orm";\nimport { text, timestamp, index } from "drizzle-orm/pg-core";
import { vendorConversationsTable } from "./vendorConversations";
import { table } from "./table";

export const vendorMessagesTable = table("vendor_messages", {
  id: text("id").primaryKey().default(sql`gen_random_uuid()::text`),
  conversationId: text("conversation_id").notNull().references(() => vendorConversationsTable.id, { onDelete: "cascade" }),
  senderUserId: text("sender_user_id").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("vendor_messages_conversation_created_idx").on(t.conversationId, t.createdAt)]);
