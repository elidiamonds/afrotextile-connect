export const MESSAGE_LIMIT_PER_MINUTE = 10;

export function isMessageRateLimited(recentCount: number): boolean {
  return recentCount >= MESSAGE_LIMIT_PER_MINUTE;
}
