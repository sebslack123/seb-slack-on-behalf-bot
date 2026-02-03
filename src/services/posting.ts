/**
 * Posting Service
 *
 * Handles all message posting operations including:
 * - Creating draft posts
 * - Posting messages immediately (using user tokens or bot token fallback)
 * - Scheduling messages for future delivery
 * - Updating and deleting posted/scheduled messages
 *
 * When posting as a user, the service first attempts to use their OAuth token
 * (if authorized). If unavailable, it falls back to the bot token with a
 * custom username/icon to indicate who the message is from.
 */
import type { WebClient } from '@slack/web-api';
import { tokenManager } from './token-manager.js';
import { postsRepository } from '../database/repositories/posts.js';
import { groupsRepository } from '../database/repositories/rules.js';
import { logActivity } from '../database/repositories/activity-logs.js';
import type { Post } from '../types/index.js';

export interface PostMessageOptions {
  teamId: string;
  postedBy: string;
  postedAsUserId?: string;
  postedAsGroupId?: number;
  channelId: string;
  messageText: string;
  overflowText?: string;
  threadTs?: string;
  scheduledTs?: number;
}

export interface PostingResult {
  success: boolean;
  post?: Post;
  messageTs?: string;
  scheduledMessageId?: string;
  error?: string;
}

export const postingService = {
  /**
   * Create a draft post (before confirmation)
   */
  createDraft(options: PostMessageOptions): Post | null {
    return postsRepository.create({
      slack_team_id: options.teamId,
      posted_as_user_id: options.postedAsUserId,
      posted_as_group_id: options.postedAsGroupId,
      posted_by_user_id: options.postedBy,
      channel_id: options.channelId,
      thread_ts: options.threadTs,
      message_text: options.messageText,
      overflow_text: options.overflowText,
      scheduled_ts: options.scheduledTs,
      status: 'draft',
    });
  },

  /**
   * Post a message immediately
   */
  async postMessage(
    client: WebClient,
    postId: number
  ): Promise<PostingResult> {
    const post = postsRepository.findById(postId);
    if (!post) {
      return { success: false, error: 'Post not found' };
    }

    try {
      let result;

      if (post.posted_as_user_id) {
        // Post as user - try user's token first, fall back to bot token
        const userToken = tokenManager.getUserToken(
          post.posted_as_user_id,
          post.slack_team_id
        );

        // Combine message text
        const fullMessage = post.overflow_text
          ? `${post.message_text}\n\n${post.overflow_text}`
          : post.message_text;

        if (userToken) {
          // Try to join the user to the channel first (in case they're not a member)
          try {
            await client.conversations.join({
              token: userToken,
              channel: post.channel_id,
            });
          } catch (joinError: any) {
            // Ignore errors - user might already be in channel, or it's a private channel
            // they can't join. We'll let the postMessage call handle the actual error.
            if (joinError?.data?.error !== 'already_in_channel' &&
                joinError?.data?.error !== 'method_not_supported_for_channel_type') {
              console.log('Could not join user to channel:', joinError?.data?.error || joinError);
            }
          }

          // Post with user token (posts as the actual user)
          result = await client.chat.postMessage({
            token: userToken,
            channel: post.channel_id,
            text: fullMessage,
            thread_ts: post.thread_ts ?? undefined,
          });
        } else {
          // Fall back to bot token with custom username
          // Get user info to use their display name
          let username = post.posted_as_user_id;
          let iconUrl: string | undefined;
          try {
            const userInfo = await client.users.info({ user: post.posted_as_user_id });
            if (userInfo.ok && userInfo.user) {
              username = userInfo.user.real_name || userInfo.user.name || post.posted_as_user_id;
              iconUrl = userInfo.user.profile?.image_192;
            }
          } catch (e) {
            console.error('Error fetching user info for posting:', e);
          }

          result = await client.chat.postMessage({
            channel: post.channel_id,
            text: fullMessage,
            username: username,
            icon_url: iconUrl,
            thread_ts: post.thread_ts ?? undefined,
          });
        }
      } else if (post.posted_as_group_id) {
        // Post as group - use bot token with custom username
        const group = groupsRepository.findById(post.posted_as_group_id);
        if (!group) {
          return { success: false, error: 'Group not found' };
        }

        const fullMessage = post.overflow_text
          ? `${post.message_text}\n\n${post.overflow_text}`
          : post.message_text;

        result = await client.chat.postMessage({
          channel: post.channel_id,
          text: fullMessage,
          username: group.name,
          thread_ts: post.thread_ts ?? undefined,
        });
      } else {
        return { success: false, error: 'No target user or group specified' };
      }

      if (!result.ok || !result.ts) {
        return { success: false, error: result.error || 'Failed to post message' };
      }

      // Update post record
      postsRepository.markAsPosted(postId, result.ts);

      // Log activity
      logActivity(post.slack_team_id, post.posted_by_user_id, 'post_posted', {
        targetType: 'post',
        targetId: postId,
        details: {
          channel_id: post.channel_id,
          posted_as_user_id: post.posted_as_user_id,
          posted_as_group_id: post.posted_as_group_id,
        },
      });

      return {
        success: true,
        post: postsRepository.findById(postId)!,
        messageTs: result.ts,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('Error posting message:', error);
      return { success: false, error: errorMessage };
    }
  },

  /**
   * Schedule a message for later
   */
  async scheduleMessage(
    client: WebClient,
    postId: number
  ): Promise<PostingResult> {
    const post = postsRepository.findById(postId);
    if (!post) {
      return { success: false, error: 'Post not found' };
    }

    if (!post.scheduled_ts) {
      return { success: false, error: 'No scheduled time specified' };
    }

    // Validate scheduled time is in the future
    const now = Math.floor(Date.now() / 1000);
    if (post.scheduled_ts <= now) {
      return { success: false, error: 'Scheduled time must be in the future' };
    }

    try {
      let result;

      if (post.posted_as_user_id) {
        // Schedule as user - try user's token first, fall back to bot
        const userToken = tokenManager.getUserToken(
          post.posted_as_user_id,
          post.slack_team_id
        );

        const fullMessage = post.overflow_text
          ? `${post.message_text}\n\n${post.overflow_text}`
          : post.message_text;

        if (userToken) {
          result = await client.chat.scheduleMessage({
            token: userToken,
            channel: post.channel_id,
            text: fullMessage,
            post_at: post.scheduled_ts,
            thread_ts: post.thread_ts ?? undefined,
          });
        } else {
          // Fall back to bot token - scheduled messages don't support custom username
          // So we'll prefix the message with who it's from
          let username = post.posted_as_user_id;
          try {
            const userInfo = await client.users.info({ user: post.posted_as_user_id });
            if (userInfo.ok && userInfo.user) {
              username = userInfo.user.real_name || userInfo.user.name || post.posted_as_user_id;
            }
          } catch (e) {
            console.error('Error fetching user info for scheduling:', e);
          }

          result = await client.chat.scheduleMessage({
            channel: post.channel_id,
            text: `[On behalf of ${username}]\n\n${fullMessage}`,
            post_at: post.scheduled_ts,
            thread_ts: post.thread_ts ?? undefined,
          });
        }
      } else if (post.posted_as_group_id) {
        // Schedule as group
        const group = groupsRepository.findById(post.posted_as_group_id);
        if (!group) {
          return { success: false, error: 'Group not found' };
        }

        const fullMessage = post.overflow_text
          ? `${post.message_text}\n\n${post.overflow_text}`
          : post.message_text;

        // Note: scheduled messages can't have custom username with bot token
        // We'll need to handle this differently
        result = await client.chat.scheduleMessage({
          channel: post.channel_id,
          text: `[${group.name}]\n${fullMessage}`,
          post_at: post.scheduled_ts,
          thread_ts: post.thread_ts ?? undefined,
        });
      } else {
        return { success: false, error: 'No target user or group specified' };
      }

      if (!result.ok || !result.scheduled_message_id) {
        return { success: false, error: result.error || 'Failed to schedule message' };
      }

      // Update post record
      postsRepository.update(postId, {
        scheduled_message_id: result.scheduled_message_id,
        status: 'scheduled',
      });

      // Log activity
      logActivity(post.slack_team_id, post.posted_by_user_id, 'post_scheduled', {
        targetType: 'post',
        targetId: postId,
        details: {
          scheduled_ts: post.scheduled_ts,
          channel_id: post.channel_id,
        },
      });

      return {
        success: true,
        post: postsRepository.findById(postId)!,
        scheduledMessageId: result.scheduled_message_id,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('Error scheduling message:', error);
      return { success: false, error: errorMessage };
    }
  },

  /**
   * Cancel a draft post
   */
  cancelPost(postId: number): boolean {
    const post = postsRepository.findById(postId);
    if (!post) return false;

    postsRepository.updateStatus(postId, 'deleted');
    return true;
  },

  /**
   * Delete a scheduled message
   */
  async deleteScheduledMessage(
    client: WebClient,
    postId: number
  ): Promise<PostingResult> {
    const post = postsRepository.findById(postId);
    if (!post) {
      return { success: false, error: 'Post not found' };
    }

    if (!post.scheduled_message_id) {
      return { success: false, error: 'No scheduled message ID found' };
    }

    try {
      // Get the appropriate token
      let token: string | undefined;
      if (post.posted_as_user_id) {
        token = tokenManager.getUserToken(post.posted_as_user_id, post.slack_team_id) ?? undefined;
      }

      await client.chat.deleteScheduledMessage({
        token,
        channel: post.channel_id,
        scheduled_message_id: post.scheduled_message_id,
      });

      // Update post status
      postsRepository.updateStatus(postId, 'deleted');

      // Log activity
      logActivity(post.slack_team_id, post.posted_by_user_id, 'post_deleted', {
        targetType: 'post',
        targetId: postId,
      });

      return { success: true, post: postsRepository.findById(postId)! };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('Error deleting scheduled message:', error);
      return { success: false, error: errorMessage };
    }
  },

  /**
   * Update a posted message
   */
  async updateMessage(
    client: WebClient,
    postId: number,
    newText: string,
    newOverflowText?: string
  ): Promise<PostingResult> {
    const post = postsRepository.findById(postId);
    if (!post) {
      return { success: false, error: 'Post not found' };
    }

    if (!post.message_ts) {
      return { success: false, error: 'No message timestamp found' };
    }

    try {
      const fullMessage = newOverflowText
        ? `${newText}\n\n${newOverflowText}`
        : newText;

      let token: string | undefined;
      if (post.posted_as_user_id) {
        token = tokenManager.getUserToken(post.posted_as_user_id, post.slack_team_id) ?? undefined;
      }

      const result = await client.chat.update({
        token,
        channel: post.channel_id,
        ts: post.message_ts,
        text: fullMessage,
      });

      if (!result.ok) {
        return { success: false, error: result.error || 'Failed to update message' };
      }

      // Update post record
      postsRepository.update(postId, {
        message_text: newText,
        overflow_text: newOverflowText,
        status: 'edited',
      });

      // Log activity
      logActivity(post.slack_team_id, post.posted_by_user_id, 'post_edited', {
        targetType: 'post',
        targetId: postId,
      });

      return { success: true, post: postsRepository.findById(postId)! };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('Error updating message:', error);
      return { success: false, error: errorMessage };
    }
  },
};
