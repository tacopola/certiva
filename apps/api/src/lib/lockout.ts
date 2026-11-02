// Every 5 consecutive failures (password or MFA code) lock the account:
// 15 minutes, doubling each time, at most 24 hours. A success resets the count.
// Used for tenant users and service admins alike
const LOCK_AFTER = 5;
const MAX_LOCK_MINUTES = 24 * 60;

// Minutes to lock for after this many consecutive failures (0 = don't lock)
export function lockMinutesAfter(failures: number): number {
  return failures % LOCK_AFTER === 0 ? Math.min(15 * 2 ** (failures / LOCK_AFTER - 1), MAX_LOCK_MINUTES) : 0;
}

export const isLocked = (account: { lockedUntil: Date | null }) =>
  Boolean(account.lockedUntil && account.lockedUntil > new Date());
