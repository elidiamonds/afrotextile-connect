import { Router, type IRouter, type Request } from "express";
import { eq } from "drizzle-orm";
import { db, newsletterSubscriptionsTable } from "@workspace/db";
import { newsletterSubscriptionBody } from "./newsletterValidation";

const router: IRouter = Router();
const RATE_LIMIT = 8;
const RATE_WINDOW_MS = 60_000;
const submissions = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(req: Request): boolean {
  const now = Date.now();
  const key = req.ip ?? req.socket.remoteAddress ?? "unknown";
  let entry = submissions.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + RATE_WINDOW_MS };
    submissions.set(key, entry);
  }
  entry.count += 1;

  if (submissions.size > 10_000) {
    for (const [address, value] of submissions) {
      if (value.resetAt <= now) submissions.delete(address);
    }
  }
  return entry.count > RATE_LIMIT;
}

router.post("/newsletter/subscribe", async (req, res): Promise<void> => {
  if (isRateLimited(req)) {
    res.setHeader("Retry-After", "60");
    res.status(429).json({ error: "Too many subscription attempts. Please try again in a minute." });
    return;
  }

  const input = newsletterSubscriptionBody.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: "Enter a valid email address and confirm that you agree to receive Afrotextile updates." });
    return;
  }

  const now = new Date();
  await db.insert(newsletterSubscriptionsTable).values({
    email: input.data.email,
    status: "subscribed",
    consentedAt: now,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: newsletterSubscriptionsTable.email,
    set: { status: "subscribed", consentedAt: now, updatedAt: now },
  });

  res.status(202).json({
    accepted: true,
    message: "Your email has been saved for Afrotextile updates.",
  });
});

export default router;
