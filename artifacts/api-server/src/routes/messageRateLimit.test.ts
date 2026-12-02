import { describe, expect, it } from "vitest";
import { isMessageRateLimited, MESSAGE_LIMIT_PER_MINUTE } from "./messageRateLimit";

describe("message rate limit", () => {
  it("allows messages below the per-minute threshold", () => {
    expect(isMessageRateLimited(MESSAGE_LIMIT_PER_MINUTE - 1)).toBe(false);
  });

  it("blocks at and above the per-minute threshold", () => {
    expect(isMessageRateLimited(MESSAGE_LIMIT_PER_MINUTE)).toBe(true);
    expect(isMessageRateLimited(MESSAGE_LIMIT_PER_MINUTE + 1)).toBe(true);
  });
});
