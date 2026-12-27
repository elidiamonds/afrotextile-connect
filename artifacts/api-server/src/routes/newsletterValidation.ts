import { z } from "zod";

export const newsletterSubscriptionBody = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  consent: z.literal(true),
});

export type NewsletterSubscriptionInput = z.infer<typeof newsletterSubscriptionBody>;
