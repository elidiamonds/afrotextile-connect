import { Router, type IRouter, type Request } from "express";
import { and, desc, eq } from "drizzle-orm";
import { getAuth } from "@clerk/express";
import { db, vendorFollowsTable, vendorsTable } from "@workspace/db";

const router: IRouter = Router();
const userId = (req: Request) => getAuth(req).userId ?? null;

router.get("/vendor-follows", async (req, res): Promise<void> => {
  const user = userId(req);
  if (!user) { res.status(401).json({ error: "Sign in required" }); return; }
  const rows = await db.select({ vendorId: vendorsTable.id, businessName: vendorsTable.businessName, location: vendorsTable.location, category: vendorsTable.category, description: vendorsTable.description, logoUrl: vendorsTable.logoUrl, followedAt: vendorFollowsTable.createdAt })
    .from(vendorFollowsTable).innerJoin(vendorsTable, eq(vendorFollowsTable.vendorId, vendorsTable.id))
    .where(eq(vendorFollowsTable.userId, user)).orderBy(desc(vendorFollowsTable.createdAt));
  res.json(rows);
});

router.put("/vendor-follows/:vendorId", async (req, res): Promise<void> => {
  const user = userId(req);
  if (!user) { res.status(401).json({ error: "Sign in required" }); return; }
  const vendorId = String(req.params.vendorId ?? "");
  const [vendor] = await db.select({ id: vendorsTable.id, status: vendorsTable.status, ownerUserId: vendorsTable.ownerUserId }).from(vendorsTable).where(eq(vendorsTable.id, vendorId));
  if (!vendor || vendor.status !== "approved") { res.status(404).json({ error: "Approved vendor not found" }); return; }
  if (vendor.ownerUserId === user) { res.status(400).json({ error: "You cannot save your own storefront." }); return; }
  await db.insert(vendorFollowsTable).values({ userId: user, vendorId }).onConflictDoNothing();
  res.status(200).json({ vendorId, saved: true });
});

router.delete("/vendor-follows/:vendorId", async (req, res): Promise<void> => {
  const user = userId(req);
  if (!user) { res.status(401).json({ error: "Sign in required" }); return; }
  await db.delete(vendorFollowsTable).where(and(eq(vendorFollowsTable.userId, user), eq(vendorFollowsTable.vendorId, String(req.params.vendorId ?? ""))));
  res.status(200).json({ saved: false });
});

export default router;
