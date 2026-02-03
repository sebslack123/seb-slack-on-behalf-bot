import { queryOne, execute, saveDatabase } from '../database/index.js';

const MAX_POSTS_PER_MINUTE = 10;
const WINDOW_SECONDS = 60;

interface RateLimitEntry {
  id: number;
  slack_user_id: string;
  slack_team_id: string;
  request_count: number;
  window_start: number;
}

/**
 * Check if a user is rate limited
 * @returns true if the action should be allowed, false if rate limited
 */
export function checkRateLimit(userId: string, teamId: string): boolean {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - WINDOW_SECONDS;

  // Get existing rate limit entry
  const entry = queryOne<RateLimitEntry>(
    `SELECT * FROM rate_limits
     WHERE slack_user_id = ? AND slack_team_id = ? AND window_start > ?`,
    [userId, teamId, windowStart]
  );

  if (!entry) {
    // No recent entry, create one
    execute(
      `INSERT INTO rate_limits (slack_user_id, slack_team_id, request_count, window_start)
       VALUES (?, ?, 1, ?)`,
      [userId, teamId, now]
    );
    saveDatabase();
    return true;
  }

  // Check if within limit
  if (entry.request_count >= MAX_POSTS_PER_MINUTE) {
    return false;
  }

  // Increment counter
  execute(
    `UPDATE rate_limits SET request_count = request_count + 1
     WHERE id = ?`,
    [entry.id]
  );
  saveDatabase();

  return true;
}

/**
 * Get the remaining time (in seconds) until rate limit resets
 */
export function getRateLimitResetTime(userId: string, teamId: string): number {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - WINDOW_SECONDS;

  const entry = queryOne<RateLimitEntry>(
    `SELECT * FROM rate_limits
     WHERE slack_user_id = ? AND slack_team_id = ? AND window_start > ?`,
    [userId, teamId, windowStart]
  );

  if (!entry || entry.request_count < MAX_POSTS_PER_MINUTE) {
    return 0;
  }

  return Math.max(0, (entry.window_start + WINDOW_SECONDS) - now);
}

/**
 * Get the remaining number of actions allowed for a user
 */
export function getRemainingActions(userId: string, teamId: string): number {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - WINDOW_SECONDS;

  const entry = queryOne<RateLimitEntry>(
    `SELECT * FROM rate_limits
     WHERE slack_user_id = ? AND slack_team_id = ? AND window_start > ?`,
    [userId, teamId, windowStart]
  );

  if (!entry) {
    return MAX_POSTS_PER_MINUTE;
  }

  return Math.max(0, MAX_POSTS_PER_MINUTE - entry.request_count);
}

/**
 * Clean up old rate limit entries (call periodically)
 */
export function cleanupOldEntries(): void {
  const cutoff = Math.floor(Date.now() / 1000) - (WINDOW_SECONDS * 2);

  execute(
    `DELETE FROM rate_limits WHERE window_start < ?`,
    [cutoff]
  );
  saveDatabase();
}

export const rateLimiter = {
  check: checkRateLimit,
  getResetTime: getRateLimitResetTime,
  getRemaining: getRemainingActions,
  cleanup: cleanupOldEntries,
};
