import type { App } from '@slack/bolt';

export function registerShortcuts(app: App): void {
  // Message shortcut - "On Behalf Bot"
  app.shortcut('obo_message_action', async ({ shortcut, ack, client }) => {
    await ack();

    if (shortcut.type !== 'message_action') {
      return;
    }

    const userId = shortcut.user.id;
    const channelId = shortcut.channel?.id;
    const messageTs = shortcut.message?.ts;
    const messageText = 'text' in shortcut.message ? shortcut.message.text : '';

    // Show action selection ephemeral message
    // TODO: Implement full action menu in Phase 4
    try {
      if (channelId) {
        await client.chat.postEphemeral({
          channel: channelId,
          user: userId,
          text: 'What would you like to do?',
          blocks: [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: 'What would you like to do?',
              },
            },
            {
              type: 'actions',
              elements: [
                {
                  type: 'button',
                  text: { type: 'plain_text', text: 'Post as User' },
                  action_id: 'post_as_user',
                  value: JSON.stringify({ channelId, messageTs, messageText }),
                },
                {
                  type: 'button',
                  text: { type: 'plain_text', text: 'Post as Group' },
                  action_id: 'post_as_group',
                  value: JSON.stringify({ channelId, messageTs, messageText }),
                },
                {
                  type: 'button',
                  text: { type: 'plain_text', text: 'Edit Post' },
                  action_id: 'edit_post',
                  value: JSON.stringify({ channelId, messageTs }),
                },
                {
                  type: 'button',
                  text: { type: 'plain_text', text: 'Thread as User' },
                  action_id: 'thread_as_user',
                  value: JSON.stringify({ channelId, messageTs, messageText }),
                },
                {
                  type: 'button',
                  text: { type: 'plain_text', text: 'Thread as Group' },
                  action_id: 'thread_as_group',
                  value: JSON.stringify({ channelId, messageTs, messageText }),
                },
              ],
            },
          ],
        });
      }
    } catch (error) {
      console.error('Error posting message action menu:', error);
    }
  });
}
