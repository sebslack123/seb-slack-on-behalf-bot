import type { View } from '@slack/bolt';

/**
 * Build modal for creating a user rule
 */
export function buildUserRuleModal(): View {
  return {
    type: 'modal',
    callback_id: 'user_rule_modal',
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
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: 'User rules allow users to post on behalf of a leader.',
        },
      },
      {
        type: 'input',
        block_id: 'authorized_user_block',
        label: {
          type: 'plain_text',
          text: 'Which users should be allowed to post as the leader?',
        },
        element: {
          type: 'users_select',
          action_id: 'authorized_user_select',
          placeholder: {
            type: 'plain_text',
            text: 'Select a user',
          },
        },
      },
      {
        type: 'input',
        block_id: 'target_user_block',
        label: {
          type: 'plain_text',
          text: 'Which leader should the above users be able to post on behalf of?',
        },
        element: {
          type: 'users_select',
          action_id: 'target_user_select',
          placeholder: {
            type: 'plain_text',
            text: 'Select a leader',
          },
        },
      },
    ],
  };
}

/**
 * Build modal for creating a group
 */
export function buildCreateGroupModal(): View {
  return {
    type: 'modal',
    callback_id: 'create_group_modal',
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
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: 'Group rules allow users to post on behalf of an entity that is different than posting as a leader/user.\n\nWhen posting as a group, messages will show up as coming from the OnBehalfOf application with the author\'s name overwritten as the group\'s name (for example, `Board of Directors` or `Gala Committee`).',
        },
      },
      {
        type: 'input',
        block_id: 'group_name_block',
        label: {
          type: 'plain_text',
          text: 'What is the name of the group you want to allow users to post as?',
        },
        element: {
          type: 'plain_text_input',
          action_id: 'group_name_input',
          placeholder: {
            type: 'plain_text',
            text: 'Write something',
          },
        },
      },
      {
        type: 'input',
        block_id: 'group_users_block',
        label: {
          type: 'plain_text',
          text: 'Which users should be allowed to post as the group?',
        },
        element: {
          type: 'users_select',
          action_id: 'group_user_select',
          placeholder: {
            type: 'plain_text',
            text: 'Select a user',
          },
        },
      },
    ],
  };
}

/**
 * Build modal for adding a user to an existing group
 */
export function buildAddGroupMemberModal(groupId: number, groupName: string): View {
  return {
    type: 'modal',
    callback_id: 'add_group_member_modal',
    private_metadata: JSON.stringify({ groupId }),
    title: {
      type: 'plain_text',
      text: 'Add Group Member',
    },
    submit: {
      type: 'plain_text',
      text: 'Add',
    },
    close: {
      type: 'plain_text',
      text: 'Cancel',
    },
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `Add a user who can post as *${groupName}*.`,
        },
      },
      {
        type: 'input',
        block_id: 'member_block',
        label: {
          type: 'plain_text',
          text: 'Select user',
        },
        element: {
          type: 'users_select',
          action_id: 'member_select',
          placeholder: {
            type: 'plain_text',
            text: 'Select a user',
          },
        },
      },
    ],
  };
}

/**
 * Build modal for adding a new admin
 */
export function buildCreateAdminModal(): View {
  return {
    type: 'modal',
    callback_id: 'create_admin_modal',
    title: {
      type: 'plain_text',
      text: 'Add Administrator',
    },
    submit: {
      type: 'plain_text',
      text: 'Add',
    },
    close: {
      type: 'plain_text',
      text: 'Cancel',
    },
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: 'Add a user as an administrator of On Behalf Bot. Administrators can manage rules and view activity logs.',
        },
      },
      {
        type: 'input',
        block_id: 'admin_user_block',
        label: {
          type: 'plain_text',
          text: 'Select user',
        },
        element: {
          type: 'users_select',
          action_id: 'admin_user_select',
          placeholder: {
            type: 'plain_text',
            text: 'Select a user',
          },
        },
      },
    ],
  };
}
