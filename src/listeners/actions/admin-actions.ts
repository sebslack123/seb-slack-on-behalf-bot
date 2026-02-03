import type { App, BlockAction, ButtonAction, StaticSelectAction } from '@slack/bolt';
import { administratorsRepository } from '../../database/repositories/administrators.js';
import { userRulesRepository, groupsRepository, groupRulesRepository } from '../../database/repositories/rules.js';
import { usersRepository } from '../../database/repositories/users.js';
import { postsRepository } from '../../database/repositories/posts.js';
import { logActivity } from '../../database/repositories/activity-logs.js';
import {
  buildUserRuleModal,
  buildCreateGroupModal,
  buildCreateAdminModal,
} from '../../blocks/modals/admin.js';
import { exportService } from '../../services/export.js';

export function registerAdminActions(app: App): void {
  // "Create User Rule" button from App Home
  app.action('create_user_rule', async ({ ack, body, client }) => {
    await ack();

    try {
      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: buildUserRuleModal(),
      });
    } catch (error) {
      console.error('Error opening user rule modal:', error);
    }
  });

  // "View User Rules" button from App Home
  app.action('view_user_rules', async ({ ack, body, client }) => {
    await ack();

    const teamId = body.team?.id ?? '';

    try {
      const rules = userRulesRepository.findByTeam(teamId);

      if (rules.length === 0) {
        await client.views.open({
          trigger_id: (body as any).trigger_id,
          view: {
            type: 'modal',
            title: { type: 'plain_text', text: 'User Rules' },
            close: { type: 'plain_text', text: 'Close' },
            blocks: [
              {
                type: 'section',
                text: {
                  type: 'mrkdwn',
                  text: 'No user rules configured yet. Click "Create User Rule" to add one.',
                },
              },
            ],
          },
        });
        return;
      }

      // Build blocks for each rule
      const blocks: any[] = [];
      for (const rule of rules) {
        blocks.push({
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `<@${rule.authorized_user_id}> can post as <@${rule.target_user_id}>`,
          },
          accessory: {
            type: 'button',
            text: { type: 'plain_text', text: 'Delete' },
            action_id: `delete_user_rule_${rule.id}`,
            style: 'danger',
            confirm: {
              title: { type: 'plain_text', text: 'Delete Rule?' },
              text: { type: 'plain_text', text: 'Are you sure you want to delete this rule?' },
              confirm: { type: 'plain_text', text: 'Delete' },
              deny: { type: 'plain_text', text: 'Cancel' },
            },
          },
        });
      }

      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: {
          type: 'modal',
          title: { type: 'plain_text', text: 'User Rules' },
          close: { type: 'plain_text', text: 'Close' },
          blocks,
        },
      });
    } catch (error) {
      console.error('Error viewing user rules:', error);
    }
  });

  // "Create Group Rule" button from App Home
  app.action('create_group_rule', async ({ ack, body, client }) => {
    await ack();

    try {
      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: buildCreateGroupModal(),
      });
    } catch (error) {
      console.error('Error opening group rule modal:', error);
    }
  });

  // "View Group Rules" button from App Home
  app.action('view_group_rules', async ({ ack, body, client }) => {
    await ack();

    const teamId = body.team?.id ?? '';

    try {
      const groups = groupsRepository.findByTeam(teamId);

      if (groups.length === 0) {
        await client.views.open({
          trigger_id: (body as any).trigger_id,
          view: {
            type: 'modal',
            title: { type: 'plain_text', text: 'Group Rules' },
            close: { type: 'plain_text', text: 'Close' },
            blocks: [
              {
                type: 'section',
                text: {
                  type: 'mrkdwn',
                  text: 'No groups configured yet. Click "Create Group Rule" to add one.',
                },
              },
            ],
          },
        });
        return;
      }

      // Build blocks for each group
      const blocks: any[] = [];
      for (const group of groups) {
        const rules = groupRulesRepository.getUsersForGroup(group.id, teamId);
        const userList = rules.length > 0
          ? rules.map(u => `<@${u}>`).join(', ')
          : '_No members_';

        blocks.push({
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*${group.name}*\nMembers: ${userList}`,
          },
          accessory: {
            type: 'button',
            text: { type: 'plain_text', text: 'Delete' },
            action_id: `delete_group_${group.id}`,
            style: 'danger',
            confirm: {
              title: { type: 'plain_text', text: 'Delete Group?' },
              text: { type: 'plain_text', text: 'This will delete the group and all associated rules.' },
              confirm: { type: 'plain_text', text: 'Delete' },
              deny: { type: 'plain_text', text: 'Cancel' },
            },
          },
        });
        blocks.push({ type: 'divider' });
      }

      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: {
          type: 'modal',
          title: { type: 'plain_text', text: 'Group Rules' },
          close: { type: 'plain_text', text: 'Close' },
          blocks,
        },
      });
    } catch (error) {
      console.error('Error viewing group rules:', error);
    }
  });

  // "View Scheduled" button from App Home
  app.action('view_scheduled', async ({ ack, body, client }) => {
    await ack();

    const teamId = body.team?.id ?? '';
    const userId = body.user.id;

    try {
      // Check if admin - admins see all scheduled, users see their own
      const isAdmin = administratorsRepository.isAdmin(userId, teamId);
      const posts = isAdmin
        ? postsRepository.getAllScheduledPosts(teamId)
        : postsRepository.getScheduledPosts(userId, teamId);

      if (posts.length === 0) {
        await client.views.open({
          trigger_id: (body as any).trigger_id,
          view: {
            type: 'modal',
            title: { type: 'plain_text', text: 'Scheduled Messages' },
            close: { type: 'plain_text', text: 'Close' },
            blocks: [
              {
                type: 'section',
                text: {
                  type: 'mrkdwn',
                  text: ':date: No scheduled posts. Use /obo to create one.',
                },
              },
            ],
          },
        });
        return;
      }

      // Build blocks for each scheduled post
      const blocks: any[] = [];
      for (const post of posts) {
        const scheduledTime = post.scheduled_ts
          ? new Date(post.scheduled_ts * 1000).toLocaleString()
          : 'Unknown';
        const preview = post.message_text.length > 100
          ? post.message_text.substring(0, 100) + '...'
          : post.message_text;
        const postedAs = post.posted_as_user_id
          ? `<@${post.posted_as_user_id}>`
          : 'Group';

        blocks.push({
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*Posting as:* ${postedAs}\n*Channel:* <#${post.channel_id}>\n*Scheduled:* ${scheduledTime}\n_${preview}_`,
          },
          accessory: {
            type: 'overflow',
            action_id: `scheduled_overflow_${post.id}`,
            options: [
              {
                text: { type: 'plain_text', text: 'Edit Message Content' },
                value: `edit:${post.id}`,
              },
              {
                text: { type: 'plain_text', text: 'Delete Message' },
                value: `delete:${post.id}`,
              },
            ],
          },
        });
        blocks.push({ type: 'divider' });
      }

      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: {
          type: 'modal',
          title: { type: 'plain_text', text: 'Scheduled Messages' },
          close: { type: 'plain_text', text: 'Close' },
          blocks,
        },
      });
    } catch (error) {
      console.error('Error viewing scheduled messages:', error);
    }
  });

  // "View Authorized Users" button from App Home
  app.action('view_authorized_users', async ({ ack, body, client }) => {
    await ack();

    const teamId = body.team?.id ?? '';

    try {
      const users = usersRepository.findByTeam(teamId);

      if (users.length === 0) {
        await client.views.open({
          trigger_id: (body as any).trigger_id,
          view: {
            type: 'modal',
            title: { type: 'plain_text', text: 'Authorized Users' },
            close: { type: 'plain_text', text: 'Close' },
            blocks: [
              {
                type: 'section',
                text: {
                  type: 'mrkdwn',
                  text: 'No users have authorized the app yet.',
                },
              },
            ],
          },
        });
        return;
      }

      const blocks: any[] = [];
      for (const user of users) {
        const authorizedDate = new Date(user.authorized_at * 1000).toLocaleDateString();
        blocks.push({
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `<@${user.slack_user_id}> - Authorized on ${authorizedDate}`,
          },
        });
      }

      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: {
          type: 'modal',
          title: { type: 'plain_text', text: 'Authorized Users' },
          close: { type: 'plain_text', text: 'Close' },
          blocks,
        },
      });
    } catch (error) {
      console.error('Error viewing authorized users:', error);
    }
  });

  // "Create Admin" button from App Home
  app.action('create_admin', async ({ ack, body, client }) => {
    await ack();

    try {
      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: buildCreateAdminModal(),
      });
    } catch (error) {
      console.error('Error opening create admin modal:', error);
    }
  });

  // "View Admins" button from App Home
  app.action('view_admins', async ({ ack, body, client }) => {
    await ack();

    const teamId = body.team?.id ?? '';

    try {
      const admins = administratorsRepository.findByTeam(teamId);

      if (admins.length === 0) {
        await client.views.open({
          trigger_id: (body as any).trigger_id,
          view: {
            type: 'modal',
            title: { type: 'plain_text', text: 'Administrators' },
            close: { type: 'plain_text', text: 'Close' },
            blocks: [
              {
                type: 'section',
                text: {
                  type: 'mrkdwn',
                  text: 'No administrators configured.',
                },
              },
            ],
          },
        });
        return;
      }

      const blocks: any[] = [];
      for (const admin of admins) {
        const grantedDate = new Date(admin.granted_at * 1000).toLocaleDateString();
        blocks.push({
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `<@${admin.slack_user_id}> - Added on ${grantedDate}`,
          },
        });
      }

      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: {
          type: 'modal',
          title: { type: 'plain_text', text: 'Administrators' },
          close: { type: 'plain_text', text: 'Close' },
          blocks,
        },
      });
    } catch (error) {
      console.error('Error viewing admins:', error);
    }
  });

  // "Export Activity Log" button from App Home
  app.action('export_activity_log', async ({ ack, body, client }) => {
    await ack();

    try {
      // Open modal to select duration
      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: {
          type: 'modal',
          callback_id: 'export_activity_modal',
          title: { type: 'plain_text', text: 'Export Activity Log' },
          submit: { type: 'plain_text', text: 'Export' },
          close: { type: 'plain_text', text: 'Cancel' },
          blocks: [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: 'Select the time period for the activity log export.',
              },
            },
            {
              type: 'input',
              block_id: 'duration_block',
              label: { type: 'plain_text', text: 'Time Period' },
              element: {
                type: 'static_select',
                action_id: 'duration_select',
                placeholder: { type: 'plain_text', text: 'Select duration' },
                initial_option: {
                  text: { type: 'plain_text', text: '30 days' },
                  value: '30',
                },
                options: [
                  { text: { type: 'plain_text', text: '1 day' }, value: '1' },
                  { text: { type: 'plain_text', text: '7 days' }, value: '7' },
                  { text: { type: 'plain_text', text: '30 days' }, value: '30' },
                  { text: { type: 'plain_text', text: '90 days' }, value: '90' },
                ],
              },
            },
          ],
        },
      });
    } catch (error) {
      console.error('Error opening export activity modal:', error);
    }
  });

  // "Export Configuration" button from App Home
  app.action('export_configuration', async ({ ack, body, client }) => {
    await ack();

    try {
      // Open modal to select export type
      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: {
          type: 'modal',
          callback_id: 'export_config_modal',
          title: { type: 'plain_text', text: 'Export Configuration' },
          submit: { type: 'plain_text', text: 'Export' },
          close: { type: 'plain_text', text: 'Cancel' },
          blocks: [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: 'Select what configuration data to export.',
              },
            },
            {
              type: 'input',
              block_id: 'config_type_block',
              label: { type: 'plain_text', text: 'Export Type' },
              element: {
                type: 'static_select',
                action_id: 'config_type_select',
                placeholder: { type: 'plain_text', text: 'Select type' },
                initial_option: {
                  text: { type: 'plain_text', text: 'All Configuration' },
                  value: 'all',
                },
                options: [
                  { text: { type: 'plain_text', text: 'All Configuration' }, value: 'all' },
                  { text: { type: 'plain_text', text: 'Authorized Users' }, value: 'users' },
                  { text: { type: 'plain_text', text: 'User Rules' }, value: 'user_rules' },
                  { text: { type: 'plain_text', text: 'Groups' }, value: 'groups' },
                  { text: { type: 'plain_text', text: 'Scheduled Posts' }, value: 'scheduled' },
                  { text: { type: 'plain_text', text: 'Administrators' }, value: 'admins' },
                ],
              },
            },
          ],
        },
      });
    } catch (error) {
      console.error('Error opening export config modal:', error);
    }
  });

  // "View Statistics" button from App Home
  app.action('view_statistics', async ({ ack, body, client }) => {
    await ack();

    const teamId = body.team?.id ?? '';

    try {
      const postCounts = postsRepository.countByStatus(teamId);
      const userCount = usersRepository.countByTeam(teamId);
      const ruleCount = userRulesRepository.countByTeam(teamId);

      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: {
          type: 'modal',
          title: { type: 'plain_text', text: 'Statistics' },
          close: { type: 'plain_text', text: 'Close' },
          blocks: [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: `*Authorized Users:* ${userCount}\n*User Rules:* ${ruleCount}`,
              },
            },
            {
              type: 'divider',
            },
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: `*Post Statistics:*\n` +
                  `Posted: ${postCounts.posted}\n` +
                  `Scheduled: ${postCounts.scheduled}\n` +
                  `Pending Approval: ${postCounts.pending_approval}\n` +
                  `Approved: ${postCounts.approved}\n` +
                  `Rejected: ${postCounts.rejected}\n` +
                  `Edited: ${postCounts.edited}\n` +
                  `Deleted: ${postCounts.deleted}`,
              },
            },
          ],
        },
      });
    } catch (error) {
      console.error('Error viewing statistics:', error);
    }
  });

  // Delete user rule action (pattern match)
  app.action(/^delete_user_rule_\d+$/, async ({ ack, body, client, action }) => {
    await ack();

    const actionId = (action as ButtonAction).action_id;
    const ruleId = parseInt(actionId.replace('delete_user_rule_', ''), 10);
    const teamId = body.team?.id ?? '';
    const userId = body.user.id;

    try {
      userRulesRepository.delete(ruleId);

      logActivity(teamId, userId, 'user_rule_deleted', {
        targetType: 'user_rule',
        targetId: ruleId,
      });

      await client.chat.postMessage({
        channel: userId,
        text: ':white_check_mark: User rule deleted.',
      });
    } catch (error) {
      console.error('Error deleting user rule:', error);
    }
  });

  // Delete group action (pattern match)
  app.action(/^delete_group_\d+$/, async ({ ack, body, client, action }) => {
    await ack();

    const actionId = (action as ButtonAction).action_id;
    const groupId = parseInt(actionId.replace('delete_group_', ''), 10);
    const teamId = body.team?.id ?? '';
    const userId = body.user.id;

    try {
      groupsRepository.delete(groupId);

      logActivity(teamId, userId, 'group_deleted', {
        targetType: 'group',
        targetId: groupId,
      });

      await client.chat.postMessage({
        channel: userId,
        text: ':white_check_mark: Group deleted.',
      });
    } catch (error) {
      console.error('Error deleting group:', error);
    }
  });

  // Duration selector for export
  app.action('export_duration_select', async ({ ack }) => {
    await ack();
    // Just acknowledge - the value will be used when export button is clicked
  });

  // Configuration type selector for export
  app.action('export_config_select', async ({ ack }) => {
    await ack();
    // Just acknowledge - the value will be used when export button is clicked
  });
}
