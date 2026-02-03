import type { View } from '@slack/bolt';
import type { ComposerMetadata } from '../../types/index.js';

export interface ComposerModalOptions {
  authorizedTargets?: any[]; // No longer used - kept for backwards compatibility
  mode: 'post' | 'thread' | 'edit';
  prefillText?: string;
  prefillChannel?: string;
  threadTs?: string;
  originalMessageTs?: string;
  originalChannelId?: string;
}

/**
 * Build the main composer modal for posting messages
 */
export function buildComposerModal(options: ComposerModalOptions): View {
  const {
    authorizedTargets,
    mode,
    prefillText = '',
    prefillChannel,
    threadTs,
    originalMessageTs,
    originalChannelId,
  } = options;

  // Build metadata
  const metadata: ComposerMetadata = {
    mode,
    targetType: 'user',
    originalMessageTs,
    originalChannelId,
    threadTs,
  };

  const blocks: View['blocks'] = [
    // Target user selector - use users_select to allow selecting any user
    {
      type: 'input',
      block_id: 'target_block',
      label: {
        type: 'plain_text',
        text: 'Select a user to post on behalf of',
      },
      element: {
        type: 'users_select',
        action_id: 'target_select',
        placeholder: {
          type: 'plain_text',
          text: 'Select a user',
        },
      },
    },
    // Message text area
    {
      type: 'input',
      block_id: 'message_block',
      label: {
        type: 'plain_text',
        text: 'Enter your message here',
      },
      element: {
        type: 'plain_text_input',
        action_id: 'message_input',
        placeholder: {
          type: 'plain_text',
          text: 'Type your message...',
        },
        multiline: true,
        initial_value: prefillText,
        max_length: 3000,
      },
    },
    // Overflow text for long messages
    {
      type: 'input',
      block_id: 'overflow_block',
      optional: true,
      label: {
        type: 'plain_text',
        text: 'Continue your message here if more than 3000 characters (optional)',
      },
      element: {
        type: 'plain_text_input',
        action_id: 'overflow_input',
        placeholder: {
          type: 'plain_text',
          text: 'Write here if comms exceed 3000 characters',
        },
        multiline: true,
        max_length: 3000, // Slack limit per input field
      },
      hint: {
        type: 'plain_text',
        text: 'If comms is greater than 3000 char use this block for remaining portion',
      },
    },
    // Channel selector (not shown for thread mode)
    ...(mode !== 'thread' ? [{
      type: 'input' as const,
      block_id: 'channel_block',
      label: {
        type: 'plain_text' as const,
        text: 'Select a channel',
      },
      element: {
        type: 'conversations_select' as const,
        action_id: 'channel_select',
        placeholder: {
          type: 'plain_text' as const,
          text: 'Select a channel',
        },
        ...(prefillChannel ? { initial_conversation: prefillChannel } : {}),
        filter: {
          include: ['public' as const, 'private' as const],
          exclude_bot_users: true,
          exclude_external_shared_channels: true,
        },
      },
    }] : []),
    // Date picker (optional)
    {
      type: 'input',
      block_id: 'date_block',
      optional: true,
      label: {
        type: 'plain_text',
        text: 'Pick a date (optional)',
      },
      element: {
        type: 'datepicker',
        action_id: 'date_select',
        placeholder: {
          type: 'plain_text',
          text: 'Select a date',
        },
      },
      hint: {
        type: 'plain_text',
        text: 'Only if date is in future',
      },
    },
    // Time picker (optional)
    {
      type: 'input',
      block_id: 'time_block',
      optional: true,
      label: {
        type: 'plain_text',
        text: 'Pick a time (optional)',
      },
      element: {
        type: 'timepicker',
        action_id: 'time_select',
        placeholder: {
          type: 'plain_text',
          text: 'Select a time',
        },
      },
      hint: {
        type: 'plain_text',
        text: 'Only if time is in future. Note that the timezone is your local timezone.',
      },
    },
  ];

  return {
    type: 'modal',
    callback_id: 'composer_modal',
    private_metadata: JSON.stringify(metadata),
    title: {
      type: 'plain_text',
      text: 'On Behalf Bot',
    },
    submit: {
      type: 'plain_text',
      text: 'Submit',
    },
    close: {
      type: 'plain_text',
      text: 'Cancel',
    },
    blocks,
  };
}

/**
 * Build a simple placeholder modal when user has no permissions
 */
export function buildNoPermissionsModal(): View {
  return {
    type: 'modal',
    callback_id: 'no_permissions_modal',
    title: {
      type: 'plain_text',
      text: 'On Behalf Bot',
    },
    close: {
      type: 'plain_text',
      text: 'Close',
    },
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: ":warning: *You don't have permission to post on behalf of anyone.*\n\nPlease contact your workspace administrator to set up posting rules for you.",
        },
      },
      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: 'Administrators can create rules in the On Behalf Bot App Home.',
          },
        ],
      },
    ],
  };
}
