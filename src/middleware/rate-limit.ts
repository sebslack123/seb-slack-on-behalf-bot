import type { Middleware, SlackCommandMiddlewareArgs, SlackActionMiddlewareArgs, SlackViewMiddlewareArgs } from '@slack/bolt';
import { rateLimiter } from '../services/rate-limiter.js';

/**
 * Middleware to enforce rate limiting
 * Use this on actions that create posts
 */
export function rateLimit<T extends SlackCommandMiddlewareArgs | SlackActionMiddlewareArgs | SlackViewMiddlewareArgs>(): Middleware<T> {
  return async ({ body, client, next }) => {
    const userId = 'user' in body ? body.user.id : (body as any).user_id;
    const teamId = body.team?.id ?? (body as any).team_id ?? '';

    const allowed = rateLimiter.check(userId, teamId);

    if (!allowed) {
      const resetTime = rateLimiter.getResetTime(userId, teamId);

      // Send rate limit message
      try {
        await client.chat.postMessage({
          channel: userId,
          text: `:warning: You've reached the rate limit (10 posts per minute). Please wait ${resetTime} seconds before trying again.`,
        });
      } catch (error) {
        console.error('Error sending rate limit message:', error);
      }
      return;
    }

    await next();
  };
}

/**
 * Check rate limit without middleware (for inline checks)
 * @returns true if allowed, false if rate limited
 */
export function checkRateLimit(userId: string, teamId: string): { allowed: boolean; resetTime: number; remaining: number } {
  const allowed = rateLimiter.check(userId, teamId);
  const resetTime = rateLimiter.getResetTime(userId, teamId);
  const remaining = rateLimiter.getRemaining(userId, teamId);

  return { allowed, resetTime, remaining };
}
