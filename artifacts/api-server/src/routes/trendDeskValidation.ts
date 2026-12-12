import { z } from "zod";

export const TREND_SIGNAL_IDS = [
  "lagos-quiet-luxury-01",
  "lagos-indigo-02",
  "lagos-iro-buba-03",
  "lagos-aso-ebi-04",
  "lagos-isi-agu-05",
  "lagos-gold-detail-06",
] as const;

export const trendDecisionBody = z.object({
  signalId: z.enum(TREND_SIGNAL_IDS),
  status: z.enum(["approved", "snoozed", "dismissed"]),
});
