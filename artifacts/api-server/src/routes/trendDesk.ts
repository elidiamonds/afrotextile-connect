import { Router, type IRouter } from "express";
import { clerkClient, getAuth } from "@clerk/express";
import { eq, inArray } from "drizzle-orm";
import { db, trendDeskDecisionsTable } from "@workspace/db";
import { hasAdministratorAccess } from "../lib/adminAccess";
import { TREND_SIGNAL_IDS, trendDecisionBody } from "./trendDeskValidation";

const router: IRouter = Router();

async function requireTrendEditor(req: import("express").Request, res: import("express").Response) {
  const userId = getAuth(req).userId;
  if (!userId) {
    res.status(401).json({ error: "Sign in required." });
    return null;
  }
  const user = await clerkClient.users.getUser(userId);
  const metadata = user.publicMetadata;
  const allowed = hasAdministratorAccess(user) ||
    metadata.trendEditor === true ||
    metadata.role === "trend_editor";
  if (!allowed) {
    res.status(403).json({ error: "Editorial access required." });
    return null;
  }
  return userId;
}

router.get("/trend-desk/decisions", async (req, res): Promise<void> => {
  const userId = await requireTrendEditor(req, res);
  if (!userId) return;
  const rows = await db.select().from(trendDeskDecisionsTable);
  const decisions = Object.fromEntries(rows.map((row) => [row.signalId, {
    status: row.status,
    updatedAt: row.updatedAt,
  }]));
  res.setHeader("Cache-Control", "no-store");
  res.json(decisions);
});

router.post("/trend-desk/decisions", async (req, res): Promise<void> => {
  const userId = await requireTrendEditor(req, res);
  if (!userId) return;
  const input = trendDecisionBody.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: "Select a known trend signal and a valid editorial decision." });
    return;
  }
  const now = new Date();
  const [saved] = await db.insert(trendDeskDecisionsTable).values({
    signalId: input.data.signalId,
    status: input.data.status,
    updatedByUserId: userId,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: trendDeskDecisionsTable.signalId,
    set: { status: input.data.status, updatedByUserId: userId, updatedAt: now },
  }).returning();
  res.json({ signalId: saved.signalId, status: saved.status, updatedAt: saved.updatedAt });
});

router.delete("/trend-desk/decisions/:signalId", async (req, res): Promise<void> => {
  const userId = await requireTrendEditor(req, res);
  if (!userId) return;
  const signalId = String(req.params.signalId ?? "");
  if (!(TREND_SIGNAL_IDS as readonly string[]).includes(signalId)) {
    res.status(400).json({ error: "Unknown trend signal." });
    return;
  }
  await db.delete(trendDeskDecisionsTable).where(eq(trendDeskDecisionsTable.signalId, signalId));
  res.status(204).end();
});

router.delete("/trend-desk/decisions", async (req, res): Promise<void> => {
  const userId = await requireTrendEditor(req, res);
  if (!userId) return;
  await db.delete(trendDeskDecisionsTable)
    .where(inArray(trendDeskDecisionsTable.signalId, [...TREND_SIGNAL_IDS]));
  res.status(204).end();
});

export default router;
