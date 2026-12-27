import { describe, expect, it } from "vitest";
import { trendDecisionBody, TREND_SIGNAL_IDS } from "./trendDeskValidation";

describe("Trend Desk editorial decision validation", () => {
  it("accepts known signals and supported decisions", () => {
    expect(trendDecisionBody.safeParse({
      signalId: TREND_SIGNAL_IDS[0],
      status: "approved",
    }).success).toBe(true);
  });

  it("rejects signal IDs that are not part of the curated editorial queue", () => {
    expect(trendDecisionBody.safeParse({
      signalId: "untrusted-signal-id",
      status: "approved",
    }).success).toBe(false);
  });

  it("rejects invalid editorial states", () => {
    expect(trendDecisionBody.safeParse({
      signalId: TREND_SIGNAL_IDS[0],
      status: "inbox",
    }).success).toBe(false);
  });
});
