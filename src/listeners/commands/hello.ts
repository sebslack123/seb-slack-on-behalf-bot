import type { App } from '@slack/bolt';

export function registerHelloCommand(app: App): void {
  // /hello command - simple greeting
  app.command('/hello', async ({ command, ack, client }) => {
    await ack();

    const userId = command.user_id;
    const channelId = command.channel_id;

    try {
      // Get user info for personalization
      const userInfo = await client.users.info({ user: userId });
      const userName = userInfo.user?.real_name || userInfo.user?.name || 'there';

      // Send a friendly hello message
      await client.chat.postMessage({
        channel: channelId,
        text: `Hello ${userName}! 👋`,
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `Hello ${userName}! 👋\n\nWelcome to the On Behalf Bot!`,
            },
          },
        ],
      });
    } catch (error) {
      console.error('Error in hello command:', error);
      await client.chat.postEphemeral({
        channel: channelId,
        user: userId,
        text: 'Hello! 👋 (There was a small issue, but the greeting still stands!)',
      });
    }
  });
}
