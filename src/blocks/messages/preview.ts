import type { KnownBlock, Button } from '@slack/bolt';

export interface PreviewMessageOptions {
  postId: number;
  postedAs: string; // User name or group name
  postedAsId: string;
  channel: string;
  channelId: string;
  messageText: string;
  overflowText?: string;
  scheduledTime?: string;
  isThread?: boolean;
  draftedBy?: string;
}

/**
 * Build the preview message sent via DM with action buttons
 */
export function buildPreviewMessage(options: PreviewMessageOptions): KnownBlock[] {
  const {
    postId,
    postedAs,
    channel,
    messageText,
    overflowText,
    scheduledTime,
    isThread,
    draftedBy,
  } = options;

  // Truncate message preview to 200 chars
  const previewText = messageText.length > 200
    ? messageText.substring(0, 200) + '...'
    : messageText;

  const blocks: KnownBlock[] = [
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: '*OnBehalf message*',
      },
    },
  ];

  // Add drafted by if available
  if (draftedBy) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `drafted by: <@${draftedBy}>`,
      },
    });
  }

  // Add posted on behalf of
  blocks.push({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: `posted on behalf of: *${postedAs}*`,
    },
  });

  // Add destination
  blocks.push({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: `to: <#${options.channelId}>`,
    },
  });

  // Add scheduled time or immediate
  if (scheduledTime) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `Scheduled for: ${scheduledTime}`,
      },
    });
  } else {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: 'Message is scheduled to go immediately.',
      },
    });
  }

  // Add message preview
  blocks.push({
    type: 'divider',
  });

  blocks.push({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: previewText,
    },
  });

  if (overflowText) {
    const overflowPreview = overflowText.length > 100
      ? overflowText.substring(0, 100) + '...'
      : overflowText;
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `_[continued...]_ ${overflowPreview}`,
      },
    });
  }

  blocks.push({
    type: 'divider',
  });

  // Add action buttons
  const buttons: Button[] = [
    {
      type: 'button',
      text: {
        type: 'plain_text',
        text: 'Request Approval',
      },
      action_id: 'request_approval',
      value: String(postId),
    },
    {
      type: 'button',
      text: {
        type: 'plain_text',
        text: 'Post without approval',
      },
      action_id: 'post_without_approval',
      value: String(postId),
      style: 'primary',
    },
    {
      type: 'button',
      text: {
        type: 'plain_text',
        text: 'Cancel',
      },
      action_id: 'cancel_post',
      value: String(postId),
      style: 'danger',
    },
  ];

  blocks.push({
    type: 'actions',
    elements: buttons,
  });

  return blocks;
}

/**
 * Build a confirmation message after posting
 */
export function buildPostedConfirmation(
  postedAs: string,
  channel: string,
  isScheduled: boolean,
  scheduledTime?: string
): KnownBlock[] {
  if (isScheduled && scheduledTime) {
    return [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `:alarm_clock: Scheduled for ${scheduledTime} as *${postedAs}* in <#${channel}>`,
        },
      },
    ];
  }

  return [
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `:white_check_mark: Posted as *${postedAs}* in <#${channel}>`,
      },
    },
  ];
}

/**
 * Build a cancellation confirmation message
 */
export function buildCancelledConfirmation(): KnownBlock[] {
  return [
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: ':x: Message cancelled and draft deleted.',
      },
    },
  ];
}

/**
 * Build an error message
 */
export function buildErrorMessage(error: string): KnownBlock[] {
  return [
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `:warning: ${error}`,
      },
    },
  ];
}
