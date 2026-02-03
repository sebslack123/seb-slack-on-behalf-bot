import type { App } from '@slack/bolt';

export function registerEvents(app: App): void {
  // App Home opened event
  app.event('app_home_opened', async ({ event, client, body }) => {
    try {
      const userId = event.user;
      // Get team_id from the event body
      const teamId = body.team_id;

      if (!teamId) {
        console.error('No team_id in app_home_opened event');
        return;
      }

      // Everyone is an admin by default - no restrictions
      const isAdmin = true;

      // Build the App Home view
      const view = isAdmin
        ? buildAdminAppHomeView(userId, teamId)
        : buildUserAppHomeView(userId, teamId);

      await client.views.publish({
        user_id: userId,
        view,
      });
    } catch (error) {
      console.error('Error updating App Home:', error);
    }
  });
}

function buildAdminAppHomeView(userId: string, teamId: string) {
  return {
    type: 'home' as const,
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: 'On Behalf Bot - Admin Dashboard',
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: 'Welcome to On Behalf Bot! Use `/obo` to post messages on behalf of other users.',
        },
      },
      {
        type: 'divider',
      },
      // User Rules Section
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '*User Rules*\nUser rules allow users to post on behalf of specific leaders.',
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'Create User Rule' },
            action_id: 'create_user_rule',
            style: 'primary',
          },
          {
            type: 'button',
            text: { type: 'plain_text', text: 'View User Rules' },
            action_id: 'view_user_rules',
          },
        ],
      },
      {
        type: 'divider',
      },
      // Group Rules Section
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '*Group Rules*\nGroup rules allow users to post on behalf of named groups (e.g., "Board of Directors").',
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'Create Group Rule' },
            action_id: 'create_group_rule',
            style: 'primary',
          },
          {
            type: 'button',
            text: { type: 'plain_text', text: 'View Group Rules' },
            action_id: 'view_group_rules',
          },
        ],
      },
      {
        type: 'divider',
      },
      // Scheduled Messages Section
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '*Scheduled Messages*\nView messages that are scheduled to be posted.',
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'View Scheduled' },
            action_id: 'view_scheduled',
          },
        ],
      },
      {
        type: 'divider',
      },
      // Authorized Users Section
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '*Authorized Users*\nUsers who have authorized the bot to post on their behalf.',
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'View Authorized Users' },
            action_id: 'view_authorized_users',
          },
        ],
      },
      {
        type: 'divider',
      },
      // Administrators Section
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '*Administrators*\nManage who can configure On Behalf Bot.',
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'Create Admin' },
            action_id: 'create_admin',
          },
          {
            type: 'button',
            text: { type: 'plain_text', text: 'View Admins' },
            action_id: 'view_admins',
          },
        ],
      },
      {
        type: 'divider',
      },
      // Export Section
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '*Exports & Statistics*\nExport activity logs and configuration data.',
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'static_select',
            placeholder: { type: 'plain_text', text: 'Select Duration' },
            action_id: 'export_duration_select',
            options: [
              { text: { type: 'plain_text', text: '1 Day' }, value: '1' },
              { text: { type: 'plain_text', text: '7 Days' }, value: '7' },
              { text: { type: 'plain_text', text: '30 Days' }, value: '30' },
              { text: { type: 'plain_text', text: '90 Days' }, value: '90' },
            ],
          },
          {
            type: 'button',
            text: { type: 'plain_text', text: 'Export Activity Log' },
            action_id: 'export_activity_log',
          },
        ],
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'static_select',
            placeholder: { type: 'plain_text', text: 'Select Configuration' },
            action_id: 'export_config_select',
            options: [
              { text: { type: 'plain_text', text: 'Authorized Users' }, value: 'users' },
              { text: { type: 'plain_text', text: 'Rules' }, value: 'rules' },
              { text: { type: 'plain_text', text: 'Scheduled Messages' }, value: 'scheduled' },
            ],
          },
          {
            type: 'button',
            text: { type: 'plain_text', text: 'Export Configuration' },
            action_id: 'export_configuration',
          },
        ],
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'View Statistics' },
            action_id: 'view_statistics',
          },
        ],
      },
    ],
  };
}

function buildUserAppHomeView(userId: string, teamId: string) {
  return {
    type: 'home' as const,
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: 'On Behalf Bot',
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: 'Use `/obo` to post messages on behalf of other users.\n\nYou can also use the message shortcut by clicking the three dots menu on any message and selecting "On Behalf Bot".',
        },
      },
      {
        type: 'divider',
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '*Commands*\n' +
            '`/obo` - Open the message composer\n' +
            '`/obo help` - Show help message\n' +
            '`/obo edit` - Edit an existing OBO post\n' +
            '`/obo export` - Export your activity log',
        },
      },
      {
        type: 'divider',
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '*Your Scheduled Messages*',
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'View Scheduled' },
            action_id: 'view_scheduled',
          },
        ],
      },
      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: '_Need admin access? Contact your workspace administrator._',
          },
        ],
      },
    ],
  };
}
