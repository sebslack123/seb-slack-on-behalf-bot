import type { Middleware, SlackEventMiddlewareArgs, SlackCommandMiddlewareArgs, SlackViewMiddlewareArgs, SlackActionMiddlewareArgs } from '@slack/bolt';
import { administratorsRepository } from '../database/repositories/administrators.js';

/**
 * Middleware to check if the user is an admin
 * Can be used with commands, actions, views, and events
 */
export function requireAdmin<T extends SlackCommandMiddlewareArgs | SlackActionMiddlewareArgs | SlackViewMiddlewareArgs>(): Middleware<T> {
  return async ({ body, client, next }) => {
    const userId = 'user' in body ? body.user.id : (body as any).user_id;
    const teamId = body.team?.id ?? (body as any).team_id ?? '';

    const isAdmin = administratorsRepository.isAdmin(userId, teamId);

    if (!isAdmin) {
      // Send ephemeral message if possible, otherwise DM
      try {
        if ('channel' in body && body.channel) {
          await client.chat.postEphemeral({
            channel: (body.channel as any).id || body.channel,
            user: userId,
            text: ':lock: This action requires administrator privileges.',
          });
        } else {
          await client.chat.postMessage({
            channel: userId,
            text: ':lock: This action requires administrator privileges.',
          });
        }
      } catch (error) {
        console.error('Error sending admin required message:', error);
      }
      return;
    }

    await next();
  };
}

/**
 * Check if a user is an admin (utility function for inline checks)
 */
export function isAdmin(userId: string, teamId: string): boolean {
  return administratorsRepository.isAdmin(userId, teamId);
}

/**
 * Get the admin status message for App Home display
 */
export function getAdminStatusMessage(userId: string, teamId: string): string {
  const admin = administratorsRepository.isAdmin(userId, teamId);
  if (admin) {
    return ':shield: You are an administrator.';
  }
  return '';
}
