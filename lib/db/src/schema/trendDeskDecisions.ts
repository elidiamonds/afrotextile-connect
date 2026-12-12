import { text, timestamp } from "drizzle-orm/pg-core";
import { table } from "./table";

export const trendDeskDecisionsTable = table("trend_desk_decisions", {
  signalId: text("signal_id").primaryKey(),
  status: text("status").notNull(),
  updatedByUserId: text("updated_by_user_id").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
