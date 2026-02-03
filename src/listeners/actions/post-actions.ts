import type { App, BlockAction, ButtonAction } from '@slack/bolt';
import { postingService } from '../../services/posting.js';
import { approvalService } from '../../services/approval.js';
import { postsRepository } from '../../database/repositories/posts.js';
import {
  buildPostedConfirmation,
  buildCancelledConfirmation,
  buildErrorMessage,
} from '../../blocks/messages/preview.js';
import { getAllAuthorizedTargets } from '../../database/repositories/rules.js';
import { administratorsRepository } from '../../database/repositories/administrators.js';
import { buildComposerModal, buildNoPermissionsModal } from '../../blocks/modals/composer.js';
import { rateLimiter } from '../../services/rate-limiter.js';
import type { AuthorizedTarget } from '../../types/index.js';

export function registerActions(app: App): void {
  // "Post as User" button from message action menu
  app.action('post_as_user', async ({ ack, body, client }) => {
    await ack();

    const action = (body as BlockAction).actions[0] as ButtonAction;
    const userId = body.user.id;
    const teamId = body.team?.id ?? '';

    try {
      const data = JSON.parse(action.value || '{}');

      // Check if user is admin - admins can post as any user
      const isAdmin = administratorsRepository.isAdmin(userId, teamId);

      let enrichedTargets: AuthorizedTarget[];

      if (isAdmin) {
        enrichedTargets = await getAllWorkspaceUsers(client);
      } else {
        const authorizedTargets = getAllAuthorizedTargets(userId, teamId);
        enrichedTargets = await enrichTargetsWithNames(client, authorizedTargets.filter(t => t.type === 'user'));
      }

      if (enrichedTargets.length === 0) {
        await client.views.open({
          trigger_id: (body as any).trigger_id,
          view: buildNoPermissionsModal(),
        });
        return;
      }

      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: buildComposerModal({
          authorizedTargets: enrichedTargets,
          mode: 'post',
          prefillText: data.messageText || '',
          prefillChannel: data.channelId,
        }),
      });
    } catch (error) {
      console.error('Error opening post as user modal:', error);
    }
  });

  // "Post as Group" button from message action menu
  app.action('post_as_group', async ({ ack, body, client }) => {
    await ack();

    const action = (body as BlockAction).actions[0] as ButtonAction;
    const userId = body.user.id;
    const teamId = body.team?.id ?? '';

    try {
      const data = JSON.parse(action.value || '{}');
      const authorizedTargets = getAllAuthorizedTargets(userId, teamId);

      // Filter to only groups
      const groupTargets = authorizedTargets.filter(t => t.type === 'group');

      if (groupTargets.length === 0) {
        await client.views.open({
          trigger_id: (body as any).trigger_id,
          view: buildNoPermissionsModal(),
        });
        return;
      }

      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: buildComposerModal({
          authorizedTargets: groupTargets,
          mode: 'post',
          prefillText: data.messageText || '',
          prefillChannel: data.channelId,
        }),
      });
    } catch (error) {
      console.error('Error opening post as group modal:', error);
    }
  });

  // "Edit Post" button from message action menu
  app.action('edit_post', async ({ ack, body, client }) => {
    await ack();
    // TODO: Implement in Phase 4
    console.log('Edit post action triggered');
  });

  // "Thread as User" button from message action menu
  app.action('thread_as_user', async ({ ack, body, client }) => {
    await ack();

    const action = (body as BlockAction).actions[0] as ButtonAction;
    const userId = body.user.id;
    const teamId = body.team?.id ?? '';

    try {
      const data = JSON.parse(action.value || '{}');

      // Check if user is admin - admins can post as any user
      const isAdmin = administratorsRepository.isAdmin(userId, teamId);

      let enrichedTargets: AuthorizedTarget[];

      if (isAdmin) {
        enrichedTargets = await getAllWorkspaceUsers(client);
      } else {
        const authorizedTargets = getAllAuthorizedTargets(userId, teamId);
        enrichedTargets = await enrichTargetsWithNames(client, authorizedTargets.filter(t => t.type === 'user'));
      }

      if (enrichedTargets.length === 0) {
        await client.views.open({
          trigger_id: (body as any).trigger_id,
          view: buildNoPermissionsModal(),
        });
        return;
      }

      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: buildComposerModal({
          authorizedTargets: enrichedTargets,
          mode: 'thread',
          threadTs: data.messageTs,
          originalChannelId: data.channelId,
        }),
      });
    } catch (error) {
      console.error('Error opening thread as user modal:', error);
    }
  });

  // "Thread as Group" button from message action menu
  app.action('thread_as_group', async ({ ack, body, client }) => {
    await ack();

    const action = (body as BlockAction).actions[0] as ButtonAction;
    const userId = body.user.id;
    const teamId = body.team?.id ?? '';

    try {
      const data = JSON.parse(action.value || '{}');
      const authorizedTargets = getAllAuthorizedTargets(userId, teamId);
      const groupTargets = authorizedTargets.filter(t => t.type === 'group');

      if (groupTargets.length === 0) {
        await client.views.open({
          trigger_id: (body as any).trigger_id,
          view: buildNoPermissionsModal(),
        });
        return;
      }

      await client.views.open({
        trigger_id: (body as any).trigger_id,
        view: buildComposerModal({
          authorizedTargets: groupTargets,
          mode: 'thread',
          threadTs: data.messageTs,
          originalChannelId: data.channelId,
        }),
      });
    } catch (error) {
      console.error('Error opening thread as group modal:', error);
    }
  });

  // "Post without approval" button from DM confirmation
  app.action('post_without_approval', async ({ ack, body, client, respond }) => {
    await ack();

    const action = (body as BlockAction).actions[0] as ButtonAction;
    const postId = parseInt(action.value || '0', 10);
    const userId = body.user.id;
    const teamId = body.team?.id ?? '';

    if (!postId) {
      await respond({
        replace_original: true,
        blocks: buildErrorMessage('Invalid post ID'),
      });
      return;
    }

    const post = postsRepository.findById(postId);
    if (!post) {
      await respond({
        replace_original: true,
        blocks: buildErrorMessage('Post not found'),
      });
      return;
    }

    // Check rate limit
    const allowed = rateLimiter.check(userId, teamId);
    if (!allowed) {
      const resetTime = rateLimiter.getResetTime(userId, teamId);
      await respond({
        replace_original: false,
        text: `:warning: You've reached the rate limit (10 posts per minute). Please wait ${resetTime} seconds before trying again.`,
      });
      return;
    }

    // Determine if scheduled or immediate
    let result;
    if (post.scheduled_ts) {
      result = await postingService.scheduleMessage(client, postId);
    } else {
      result = await postingService.postMessage(client, postId);
    }

    if (result.success) {
      // Get target name for confirmation
      let postedAsName = 'Unknown';
      if (post.posted_as_user_id) {
        try {
          const userInfo = await client.users.info({ user: post.posted_as_user_id });
          if (userInfo.ok && userInfo.user) {
            postedAsName = `@${userInfo.user.real_name || userInfo.user.name}`;
          }
        } catch (error) {
          postedAsName = `@${post.posted_as_user_id}`;
        }
      }

      const scheduledTime = post.scheduled_ts
        ? new Date(post.scheduled_ts * 1000).toLocaleString()
        : undefined;

      await respond({
        replace_original: true,
        blocks: buildPostedConfirmation(
          postedAsName,
          post.channel_id,
          !!post.scheduled_ts,
          scheduledTime
        ),
      });
    } else {
      await respond({
        replace_original: true,
        blocks: buildErrorMessage(result.error || 'Failed to post message'),
      });
    }
  });

  // "Request Approval" button from DM confirmation
  app.action('request_approval', async ({ ack, body, client, respond }) => {
    await ack();

    const action = (body as BlockAction).actions[0] as ButtonAction;
    const postId = parseInt(action.value || '0', 10);
    const userId = body.user.id;

    if (!postId) {
      await respond({
        replace_original: true,
        blocks: buildErrorMessage('Invalid post ID'),
      });
      return;
    }

    const post = postsRepository.findById(postId);
    if (!post) {
      await respond({
        replace_original: true,
        blocks: buildErrorMessage('Post not found'),
      });
      return;
    }

    // Can only request approval when posting as a user (not a group)
    if (!post.posted_as_user_id) {
      await respond({
        replace_original: true,
        blocks: buildErrorMessage('Approval can only be requested when posting as a user, not a group'),
      });
      return;
    }

    const result = await approvalService.requestApproval(client, postId, userId);

    if (result.success) {
      await respond({
        replace_original: true,
        text: `:hourglass_flowing_sand: Approval request sent to <@${post.posted_as_user_id}>. You will be notified when they respond.`,
      });
    } else {
      await respond({
        replace_original: true,
        blocks: buildErrorMessage(result.error || 'Failed to request approval'),
      });
    }
  });

  // "Cancel" button from DM confirmation
  app.action('cancel_post', async ({ ack, body, client, respond }) => {
    await ack();

    const action = (body as BlockAction).actions[0] as ButtonAction;
    const postId = parseInt(action.value || '0', 10);

    if (postId) {
      postingService.cancelPost(postId);
    }

    await respond({
      replace_original: true,
      blocks: buildCancelledConfirmation(),
    });
  });
}

/**
 * Get all workspace users for admin access
 */
async function getAllWorkspaceUsers(client: any): Promise<AuthorizedTarget[]> {
  const targets: AuthorizedTarget[] = [];
  let cursor: string | undefined;

  do {
    const result = await client.users.list({ cursor, limit: 200 });
    if (result.ok && result.members) {
      for (const member of result.members) {
        // Skip bots, deleted users, and restricted users
        if (member.is_bot || member.deleted || member.is_restricted || member.is_ultra_restricted) {
          continue;
        }
        targets.push({
          type: 'user',
          id: member.id,
          name: member.name || member.id,
          displayName: member.real_name || member.name || member.id,
        });
      }
    }
    cursor = result.response_metadata?.next_cursor;
  } while (cursor);

  // Sort by display name
  targets.sort((a, b) => (a.displayName || a.name).localeCompare(b.displayName || b.name));

  return targets;
}

/**
 * Enrich authorized targets with display names from Slack API
 */
async function enrichTargetsWithNames(
  client: any,
  targets: AuthorizedTarget[]
): Promise<AuthorizedTarget[]> {
  const enriched: AuthorizedTarget[] = [];

  for (const target of targets) {
    if (target.type === 'user') {
      try {
        const userInfo = await client.users.info({ user: target.id });
        if (userInfo.ok && userInfo.user) {
          enriched.push({
            ...target,
            displayName: userInfo.user.real_name || userInfo.user.name || target.id,
            name: userInfo.user.name || target.id,
          });
        } else {
          enriched.push(target);
        }
      } catch (error) {
        console.error(`Error fetching user info for ${target.id}:`, error);
        enriched.push(target);
      }
    } else {
      enriched.push(target);
    }
  }

  return enriched;
}
