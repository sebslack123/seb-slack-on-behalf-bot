import type { App, ViewSubmitAction, SlackViewAction } from '@slack/bolt';
import { postingService } from '../../services/posting.js';
import { buildPreviewMessage } from '../../blocks/messages/preview.js';
import { userRulesRepository, groupsRepository, groupRulesRepository } from '../../database/repositories/rules.js';
import { administratorsRepository } from '../../database/repositories/administrators.js';
import { logActivity } from '../../database/repositories/activity-logs.js';
import { exportService } from '../../services/export.js';
import type { ComposerMetadata } from '../../types/index.js';

export function registerViewSubmissions(app: App): void {
  // Composer modal submission
  app.view('composer_modal', async ({ ack, body, view, client }) => {
    await ack();

    try {
      const userId = body.user.id;
      const teamId = body.team?.id ?? (body as any).team_id ?? '';
      const values = view.state.values;
      const metadata: ComposerMetadata = JSON.parse(view.private_metadata || '{}');

      // Validate team ID
      if (!teamId) {
        console.error('No team ID found in composer modal');
        await client.chat.postMessage({
          channel: userId,
          text: ':warning: Could not determine your workspace. Please try again.',
        });
        return;
      }

      // Extract form values
      // users_select returns selected_user directly (not selected_option.value)
      const targetUserId = values.target_block?.target_select?.selected_user;
      const messageText = values.message_block?.message_input?.value ?? '';
      const overflowText = values.overflow_block?.overflow_input?.value;
      const channelId = values.channel_block?.channel_select?.selected_conversation;
      const dateValue = values.date_block?.date_select?.selected_date;
      const timeValue = values.time_block?.time_select?.selected_time;

      // Validate target
      if (!targetUserId) {
        await client.chat.postMessage({
          channel: userId,
          text: ':warning: Please select a user to post as.',
        });
        return;
      }

      // Validate message
      if (!messageText.trim()) {
        await client.chat.postMessage({
          channel: userId,
          text: ':warning: Please enter a message.',
        });
        return;
      }

      // Validate channel (for non-thread mode)
      if (metadata.mode !== 'thread' && !channelId) {
        await client.chat.postMessage({
          channel: userId,
          text: ':warning: Please select a channel.',
        });
        return;
      }

      // Calculate scheduled timestamp if date/time provided
      let scheduledTs: number | undefined;
      let scheduledTimeStr: string | undefined;
      if (dateValue && timeValue) {
        const scheduledDate = new Date(`${dateValue}T${timeValue}`);
        scheduledTs = Math.floor(scheduledDate.getTime() / 1000);

        // Validate it's in the future
        const now = Math.floor(Date.now() / 1000);
        if (scheduledTs <= now) {
          await client.chat.postMessage({
            channel: userId,
            text: ':warning: Scheduled time must be in the future.',
          });
          return;
        }

        scheduledTimeStr = scheduledDate.toLocaleString();
      }

      // Create draft post (always posting as user with users_select)
      const post = postingService.createDraft({
        teamId,
        postedBy: userId,
        postedAsUserId: targetUserId,
        channelId: metadata.mode === 'thread' ? (metadata.originalChannelId ?? channelId ?? '') : (channelId ?? ''),
        messageText,
        overflowText: overflowText || undefined,
        threadTs: metadata.threadTs,
        scheduledTs,
      });

      // Check if post was created successfully
      if (!post || !post.id) {
        console.error('Failed to create draft post');
        await client.chat.postMessage({
          channel: userId,
          text: ':warning: Failed to create the message draft. Please try again.',
        });
        return;
      }

      // Get display name for the target user
      let postedAsName = targetUserId;
      try {
        const userInfo = await client.users.info({ user: targetUserId });
        if (userInfo.ok && userInfo.user) {
          postedAsName = `@${userInfo.user.real_name || userInfo.user.name}`;
        }
      } catch (error) {
        console.error('Error fetching user info:', error);
      }

      // Get channel name
      let channelName = channelId ?? metadata.originalChannelId ?? '';
      try {
        const convInfo = await client.conversations.info({ channel: channelId ?? metadata.originalChannelId ?? '' });
        if (convInfo.ok && convInfo.channel) {
          channelName = '#' + ((convInfo.channel as any).name || channelId);
        }
      } catch (error) {
        console.error('Error fetching channel info:', error);
      }

      // Send DM with preview and action buttons
      const previewBlocks = buildPreviewMessage({
        postId: post.id,
        postedAs: postedAsName,
        postedAsId: targetUserId,
        channel: channelName,
        channelId: channelId ?? metadata.originalChannelId ?? '',
        messageText,
        overflowText: overflowText || undefined,
        scheduledTime: scheduledTimeStr,
        isThread: metadata.mode === 'thread',
        draftedBy: userId,
      });

      await client.chat.postMessage({
        channel: userId,
        text: 'OnBehalf message preview',
        blocks: previewBlocks,
      });

    } catch (error) {
      console.error('Error processing composer modal:', error);
      await client.chat.postMessage({
        channel: body.user.id,
        text: ':warning: Sorry, something went wrong processing your message. Please try again.',
      });
    }
  });

  // Edit modal submission
  app.view('edit_modal', async ({ ack, body, view, client }) => {
    await ack();

    // TODO: Implement in Phase 4
    console.log('Edit modal submitted:', {
      user: body.user.id,
      values: view.state.values,
    });
  });

  // User rule modal submission
  app.view('user_rule_modal', async ({ ack, body, view, client }) => {
    await ack();

    const userId = body.user.id;
    const teamId = body.team?.id ?? '';
    const values = view.state.values;

    const authorizedUserId = values.authorized_user_block?.authorized_user_select?.selected_user;
    const targetUserId = values.target_user_block?.target_user_select?.selected_user;

    if (!authorizedUserId || !targetUserId) {
      await client.chat.postMessage({
        channel: userId,
        text: ':warning: Please select both users.',
      });
      return;
    }

    try {
      userRulesRepository.create({
        slack_team_id: teamId,
        authorized_user_id: authorizedUserId,
        target_user_id: targetUserId,
        created_by: userId,
      });

      logActivity(teamId, userId, 'user_rule_created', {
        targetType: 'user_rule',
        details: { authorized_user_id: authorizedUserId, target_user_id: targetUserId },
      });

      await client.chat.postMessage({
        channel: userId,
        text: `:white_check_mark: User rule created! <@${authorizedUserId}> can now post on behalf of <@${targetUserId}>.`,
      });
    } catch (error) {
      console.error('Error creating user rule:', error);
      await client.chat.postMessage({
        channel: userId,
        text: ':warning: Failed to create user rule. It may already exist.',
      });
    }
  });

  // Group creation modal submission (also creates initial group rule)
  app.view('create_group_modal', async ({ ack, body, view, client }) => {
    await ack();

    const userId = body.user.id;
    const teamId = body.team?.id ?? '';
    const values = view.state.values;

    const groupName = values.group_name_block?.group_name_input?.value;
    const authorizedUserId = values.group_users_block?.group_user_select?.selected_user;

    if (!groupName || !authorizedUserId) {
      await client.chat.postMessage({
        channel: userId,
        text: ':warning: Please provide a group name and select a user.',
      });
      return;
    }

    try {
      // Create the group
      const group = groupsRepository.create({
        slack_team_id: teamId,
        name: groupName,
        created_by: userId,
      });

      // Add the initial member
      groupRulesRepository.create({
        slack_team_id: teamId,
        group_id: group.id,
        authorized_user_id: authorizedUserId,
        created_by: userId,
      });

      logActivity(teamId, userId, 'group_created', {
        targetType: 'group',
        targetId: group.id,
        details: { name: groupName },
      });

      await client.chat.postMessage({
        channel: userId,
        text: `:white_check_mark: Group "${groupName}" created! <@${authorizedUserId}> can now post on behalf of this group.`,
      });
    } catch (error) {
      console.error('Error creating group:', error);
      await client.chat.postMessage({
        channel: userId,
        text: ':warning: Failed to create group. A group with this name may already exist.',
      });
    }
  });

  // Admin creation modal submission
  app.view('create_admin_modal', async ({ ack, body, view, client }) => {
    await ack();

    const userId = body.user.id;
    const teamId = body.team?.id ?? '';
    const values = view.state.values;

    const newAdminUserId = values.admin_user_block?.admin_user_select?.selected_user;

    if (!newAdminUserId) {
      await client.chat.postMessage({
        channel: userId,
        text: ':warning: Please select a user.',
      });
      return;
    }

    try {
      administratorsRepository.create({
        slack_user_id: newAdminUserId,
        slack_team_id: teamId,
        granted_by: userId,
      });

      logActivity(teamId, userId, 'admin_added', {
        targetType: 'administrator',
        details: { new_admin_id: newAdminUserId },
      });

      await client.chat.postMessage({
        channel: userId,
        text: `:white_check_mark: <@${newAdminUserId}> is now an administrator.`,
      });
    } catch (error) {
      console.error('Error creating admin:', error);
      await client.chat.postMessage({
        channel: userId,
        text: ':warning: Failed to add administrator. They may already be an admin.',
      });
    }
  });

  // Export activity log modal submission
  app.view('export_activity_modal', async ({ ack, body, view, client }) => {
    await ack();

    const userId = body.user.id;
    const teamId = body.team?.id ?? '';
    const values = view.state.values;

    const daysStr = values.duration_block?.duration_select?.selected_option?.value ?? '30';
    const days = parseInt(daysStr, 10);

    try {
      const csv = exportService.exportActivityLogs({ teamId, days });
      const filename = `activity_log_${days}d_${new Date().toISOString().split('T')[0]}.csv`;

      logActivity(teamId, userId, 'activity_log_exported', {
        targetType: 'export',
        details: { days },
      });

      // Upload as file snippet
      await client.files.uploadV2({
        channel_id: userId,
        content: csv,
        filename,
        title: `Activity Log (${days} days)`,
        initial_comment: `:page_facing_up: Here's your activity log export for the last ${days} days.`,
      });
    } catch (error) {
      console.error('Error exporting activity log:', error);
      await client.chat.postMessage({
        channel: userId,
        text: ':warning: Failed to export activity log. Please try again.',
      });
    }
  });

  // Export configuration modal submission
  app.view('export_config_modal', async ({ ack, body, view, client }) => {
    await ack();

    const userId = body.user.id;
    const teamId = body.team?.id ?? '';
    const values = view.state.values;

    const exportType = values.config_type_block?.config_type_select?.selected_option?.value ?? 'all';

    try {
      let csv: string;
      let filename: string;
      let title: string;

      switch (exportType) {
        case 'users':
          csv = exportService.exportUsers(teamId);
          filename = `authorized_users_${new Date().toISOString().split('T')[0]}.csv`;
          title = 'Authorized Users';
          break;
        case 'user_rules':
          csv = exportService.exportUserRules(teamId);
          filename = `user_rules_${new Date().toISOString().split('T')[0]}.csv`;
          title = 'User Rules';
          break;
        case 'groups':
          csv = exportService.exportGroups(teamId);
          filename = `groups_${new Date().toISOString().split('T')[0]}.csv`;
          title = 'Groups';
          break;
        case 'scheduled':
          csv = exportService.exportScheduledPosts(teamId);
          filename = `scheduled_posts_${new Date().toISOString().split('T')[0]}.csv`;
          title = 'Scheduled Posts';
          break;
        case 'admins':
          csv = exportService.exportAdministrators(teamId);
          filename = `administrators_${new Date().toISOString().split('T')[0]}.csv`;
          title = 'Administrators';
          break;
        default:
          csv = exportService.exportFullConfiguration(teamId);
          filename = `full_configuration_${new Date().toISOString().split('T')[0]}.txt`;
          title = 'Full Configuration';
      }

      logActivity(teamId, userId, 'configuration_exported', {
        targetType: 'export',
        details: { export_type: exportType },
      });

      // Upload as file snippet
      await client.files.uploadV2({
        channel_id: userId,
        content: csv,
        filename,
        title,
        initial_comment: `:page_facing_up: Here's your ${title.toLowerCase()} export.`,
      });
    } catch (error) {
      console.error('Error exporting configuration:', error);
      await client.chat.postMessage({
        channel: userId,
        text: ':warning: Failed to export configuration. Please try again.',
      });
    }
  });
}
