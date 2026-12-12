import { describe, expect, it } from "vitest";
import { newsletterSubscriptionBody } from "./newsletterValidation";

describe("newsletter subscription input", () => {
  it("normalizes valid email addresses and requires consent", () => {
    expect(newsletterSubscriptionBody.parse({
      email: "  EllPrime@Example.com ",
      consent: true,
    })).toEqual({
      email: "ellprime@example.com",
      consent: true,
    });
  });

  it("rejects malformed email addresses", () => {
    expect(newsletterSubscriptionBody.safeParse({
      email: "not-an-email",
      consent: true,
    }).success).toBe(false);
  });

  it("rejects a subscription without explicit consent", () => {
    expect(newsletterSubscriptionBody.safeParse({
      email: "customer@example.com",
      consent: false,
    }).success).toBe(false);
  });

  it("rejects email addresses beyond the supported maximum length", () => {
    expect(newsletterSubscriptionBody.safeParse({
      email: `${"a".repeat(245)}@example.com`,
      consent: true,
    }).success).toBe(false);
  });
});
