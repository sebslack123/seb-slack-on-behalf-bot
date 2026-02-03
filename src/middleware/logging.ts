import type { Middleware, SlackCommandMiddlewareArgs, SlackActionMiddlewareArgs, SlackViewMiddlewareArgs } from '@slack/bolt';

/**
 * Middleware to log all incoming requests for debugging
 */
export function logRequest<T extends SlackCommandMiddlewareArgs | SlackActionMiddlewareArgs | SlackViewMiddlewareArgs>(): Middleware<T> {
  return async ({ body, next }) => {
    const userId = 'user' in body ? body.user.id : (body as any).user_id;
    const teamId = body.team?.id ?? (body as any).team_id ?? '';

    let actionType = 'unknown';
    let actionId = '';

    if ('command' in body) {
      actionType = 'command';
      actionId = body.command;
    } else if ('actions' in body && body.actions?.length > 0) {
      actionType = 'action';
      actionId = (body.actions[0] as any).action_id ?? 'unknown';
    } else if ('view' in body && body.view?.callback_id) {
      actionType = 'view';
      actionId = body.view.callback_id;
    }

    console.log(`[${new Date().toISOString()}] ${actionType}:${actionId} - User: ${userId}, Team: ${teamId}`);

    await next();
  };
}

/**
 * Error handling middleware
 */
export function errorHandler<T extends SlackCommandMiddlewareArgs | SlackActionMiddlewareArgs | SlackViewMiddlewareArgs>(): Middleware<T> {
  return async ({ body, client, next }) => {
    const userId = 'user' in body ? body.user.id : (body as any).user_id;

    try {
      await next();
    } catch (error) {
      console.error('Error in request handler:', error);

      // Try to notify the user
      try {
        await client.chat.postMessage({
          channel: userId,
          text: ':warning: An error occurred while processing your request. Please try again.',
        });
      } catch (notifyError) {
        console.error('Failed to notify user of error:', notifyError);
      }
    }
  };
}
