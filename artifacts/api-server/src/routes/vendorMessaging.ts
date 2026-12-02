import { Router, type IRouter, type Request } from "express";
import { and, asc, count, desc, eq, gt, sql } from "drizzle-orm";
import { clerkClient, getAuth } from "@clerk/express";
import { z } from "zod";
import { isMessageRateLimited } from "./messageRateLimit";
import { db, vendorConversationsTable, vendorMessagesTable, vendorsTable } from "@workspace/db";

const router: IRouter = Router();
const userId = (req: Request) => getAuth(req).userId ?? null;
const messageBody = z.string().trim().min(1).max(2000);
async function messageRateLimitReached(sender: string): Promise<boolean> {
  const since = new Date(Date.now() - 60_000);
  const [recent] = await db.select({ total: count() }).from(vendorMessagesTable)
    .where(and(eq(vendorMessagesTable.senderUserId, sender), gt(vendorMessagesTable.createdAt, since)));
  return isMessageRateLimited(recent.total);
}

function respondRateLimited(res: import("express").Response): void {
  res.setHeader("Retry-After", "60");
  res.status(429).json({ error: "Message limit reached. Please wait a minute before sending another message." });
}

async function participantConversation(id: string, user: string) {
  const [conversation] = await db.select({ conversation: vendorConversationsTable, vendorName: vendorsTable.businessName, vendorOwner: vendorsTable.ownerUserId })
    .from(vendorConversationsTable).innerJoin(vendorsTable, eq(vendorConversationsTable.vendorId, vendorsTable.id))
    .where(eq(vendorConversationsTable.id, id));
  if (!conversation || (conversation.conversation.customerUserId !== user && conversation.vendorOwner !== user)) return null;
  return conversation;
}

router.get("/messages/conversations", async (req, res): Promise<void> => {
  const user = userId(req);
  if (!user) { res.status(401).json({ error: "Sign in required" }); return; }
  const rows = await db.select({ id: vendorConversationsTable.id, customerUserId: vendorConversationsTable.customerUserId, vendorId: vendorConversationsTable.vendorId, vendorName: vendorsTable.businessName, vendorOwnerUserId: vendorsTable.ownerUserId, createdAt: vendorConversationsTable.createdAt, updatedAt: vendorConversationsTable.updatedAt })
    .from(vendorConversationsTable).innerJoin(vendorsTable, eq(vendorConversationsTable.vendorId, vendorsTable.id))
    .where(sql`${vendorConversationsTable.customerUserId} = ${user} OR ${vendorsTable.ownerUserId} = ${user}`)
    .orderBy(desc(vendorConversationsTable.updatedAt));
  const enriched = await Promise.all(rows.map(async (row) => {
    const [latest] = await db.select({ body: vendorMessagesTable.body, createdAt: vendorMessagesTable.createdAt, senderUserId: vendorMessagesTable.senderUserId }).from(vendorMessagesTable).where(eq(vendorMessagesTable.conversationId, row.id)).orderBy(desc(vendorMessagesTable.createdAt)).limit(1);
    const title = row.customerUserId === user
      ? row.vendorName
      : await clerkClient.users.getUser(row.customerUserId).then((profile) => [profile.firstName, profile.lastName].filter(Boolean).join(" ") || "Customer").catch(() => "Customer");
    return { id: row.id, vendorId: row.vendorId, title, createdAt: row.createdAt, updatedAt: row.updatedAt, latestMessage: latest ?? null };
  }));
  res.json(enriched);
});

router.post("/messages/conversations", async (req, res): Promise<void> => {
  const user = userId(req);
  if (!user) { res.status(401).json({ error: "Sign in required" }); return; }
  const input = z.object({ vendorId: z.string().min(1), message: messageBody }).safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: "Enter a message between 1 and 2,000 characters and a valid vendor." }); return; }
  const [vendor] = await db.select({ id: vendorsTable.id, status: vendorsTable.status, ownerUserId: vendorsTable.ownerUserId }).from(vendorsTable).where(eq(vendorsTable.id, input.data.vendorId));
  if (!vendor || vendor.status !== "approved") { res.status(404).json({ error: "Approved vendor not found" }); return; }
  if (vendor.ownerUserId === user) { res.status(400).json({ error: "You cannot message your own storefront." }); return; }
  if (await messageRateLimitReached(user)) { respondRateLimited(res); return; }
  const conversation = await db.transaction(async (tx) => {
    await tx.insert(vendorConversationsTable).values({ customerUserId: user, vendorId: vendor.id }).onConflictDoNothing();
    const [found] = await tx.select().from(vendorConversationsTable).where(and(eq(vendorConversationsTable.customerUserId, user), eq(vendorConversationsTable.vendorId, vendor.id)));
    if (!found) throw new Error("Conversation could not be created");
    await tx.insert(vendorMessagesTable).values({ conversationId: found.id, senderUserId: user, body: input.data.message });
    await tx.update(vendorConversationsTable).set({ updatedAt: new Date() }).where(eq(vendorConversationsTable.id, found.id));
    return found;
  });
  res.status(201).json({ id: conversation.id, vendorId: vendor.id, createdAt: conversation.createdAt });
});

router.get("/messages/conversations/:id/messages", async (req, res): Promise<void> => {
  const user = userId(req);
  if (!user) { res.status(401).json({ error: "Sign in required" }); return; }
  const id = String(req.params.id ?? "");
  if (!(await participantConversation(id, user))) { res.status(404).json({ error: "Conversation not found" }); return; }
  const messages = await db.select().from(vendorMessagesTable).where(eq(vendorMessagesTable.conversationId, id)).orderBy(asc(vendorMessagesTable.createdAt)).limit(500);
  res.json(messages);
});

router.post("/messages/conversations/:id/messages", async (req, res): Promise<void> => {
  const user = userId(req);
  if (!user) { res.status(401).json({ error: "Sign in required" }); return; }
  const id = String(req.params.id ?? "");
  if (!(await participantConversation(id, user))) { res.status(404).json({ error: "Conversation not found" }); return; }
  const input = messageBody.safeParse(req.body?.body);
  if (!input.success) { res.status(400).json({ error: "Message must contain 1–2,000 characters." }); return; }
  if (await messageRateLimitReached(user)) { respondRateLimited(res); return; }
  const [message] = await db.transaction(async (tx) => {
    const [inserted] = await tx.insert(vendorMessagesTable).values({ conversationId: id, senderUserId: user, body: input.data }).returning();
    await tx.update(vendorConversationsTable).set({ updatedAt: new Date() }).where(eq(vendorConversationsTable.id, id));
    return [inserted];
  });
  res.status(201).json(message);
});

export default router;
