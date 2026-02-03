import type { WebClient } from '@slack/web-api';
import { approvalsRepository } from '../database/repositories/approvals.js';
import { postsRepository } from '../database/repositories/posts.js';
import { logActivity } from '../database/repositories/activity-logs.js';
import { postingService } from './posting.js';
import type { Approval, Post } from '../types/index.js';

export interface ApprovalRequestResult {
  success: boolean;
  approval?: Approval;
  error?: string;
}

export const approvalService = {
  /**
   * Request approval for a post
   */
  async requestApproval(
    client: WebClient,
    postId: number,
    requestedBy: string
  ): Promise<ApprovalRequestResult> {
    const post = postsRepository.findById(postId);
    if (!post) {
      return { success: false, error: 'Post not found' };
    }

    // The approver is the person being posted as (the leader)
    const approverId = post.posted_as_user_id;
    if (!approverId) {
      return { success: false, error: 'No target user to request approval from' };
    }

    try {
      // Create approval record
      const approval = approvalsRepository.create({
        post_id: postId,
        approver_id: approverId,
      });

      // Update post status
      postsRepository.update(postId, {
        status: 'pending_approval',
        approval_id: approval.id,
      });

      // Get requester info
      let requesterName = requestedBy;
      try {
        const requesterInfo = await client.users.info({ user: requestedBy });
        if (requesterInfo.ok && requesterInfo.user) {
          requesterName = `@${requesterInfo.user.real_name || requesterInfo.user.name}`;
        }
      } catch (error) {
        console.error('Error fetching requester info:', error);
      }

      // Get channel name
      let channelName = post.channel_id;
      try {
        const channelInfo = await client.conversations.info({ channel: post.channel_id });
        if (channelInfo.ok && channelInfo.channel) {
          channelName = `#${(channelInfo.channel as any).name}`;
        }
      } catch (error) {
        console.error('Error fetching channel info:', error);
      }

      // Truncate message preview
      const previewText = post.message_text.length > 200
        ? post.message_text.substring(0, 200) + '...'
        : post.message_text;

      // Build scheduled time string if applicable
      let scheduledStr = '';
      if (post.scheduled_ts) {
        const scheduledDate = new Date(post.scheduled_ts * 1000);
        scheduledStr = `\n*Scheduled for:* ${scheduledDate.toLocaleString()}`;
      }

      // Send approval request DM to the leader
      const result = await client.chat.postMessage({
        channel: approverId,
        text: 'Approval requested for message',
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: '*Approval Request*',
            },
          },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `<@${requestedBy}> wants to post a message on your behalf.`,
            },
          },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*To:* <#${post.channel_id}>${scheduledStr}`,
            },
          },
          {
            type: 'divider',
          },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `_Message preview:_\n${previewText}`,
            },
          },
          {
            type: 'divider',
          },
          {
            type: 'actions',
            elements: [
              {
                type: 'button',
                text: { type: 'plain_text', text: 'Approve' },
                action_id: 'approve_post',
                value: String(approval.id),
                style: 'primary',
              },
              {
                type: 'button',
                text: { type: 'plain_text', text: 'Reject' },
                action_id: 'reject_post',
                value: String(approval.id),
                style: 'danger',
              },
            ],
          },
          {
            type: 'context',
            elements: [
              {
                type: 'mrkdwn',
                text: '_This request will expire in 24 hours._',
              },
            ],
          },
        ],
      });

      // Store the message timestamp
      if (result.ok && result.ts) {
        approvalsRepository.setDecisionMessageTs(approval.id, result.ts);
      }

      // Log activity
      logActivity(post.slack_team_id, requestedBy, 'approval_requested', {
        targetType: 'approval',
        targetId: approval.id,
        details: {
          post_id: postId,
          approver_id: approverId,
        },
      });

      // Notify the requester
      await client.chat.postMessage({
        channel: requestedBy,
        text: `:hourglass_flowing_sand: Approval request sent to <@${approverId}>. You will be notified when they respond.`,
      });

      return { success: true, approval };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('Error requesting approval:', error);
      return { success: false, error: errorMessage };
    }
  },

  /**
   * Approve a post
   */
  async approvePost(
    client: WebClient,
    approvalId: number
  ): Promise<{ success: boolean; error?: string }> {
    const approval = approvalsRepository.findById(approvalId);
    if (!approval) {
      return { success: false, error: 'Approval not found' };
    }

    const post = postsRepository.findById(approval.post_id);
    if (!post) {
      return { success: false, error: 'Post not found' };
    }

    try {
      // Approve the request
      approvalsRepository.approve(approvalId);

      // Update post status
      postsRepository.updateStatus(post.id, 'approved');

      // Post the message
      let result;
      if (post.scheduled_ts) {
        result = await postingService.scheduleMessage(client, post.id);
      } else {
        result = await postingService.postMessage(client, post.id);
      }

      // Log activity
      logActivity(post.slack_team_id, approval.approver_id, 'approval_approved', {
        targetType: 'approval',
        targetId: approvalId,
        details: { post_id: post.id },
      });

      // Notify the requester
      const statusText = post.scheduled_ts
        ? `scheduled for ${new Date(post.scheduled_ts * 1000).toLocaleString()}`
        : 'posted';

      await client.chat.postMessage({
        channel: post.posted_by_user_id,
        text: `:white_check_mark: Your message has been approved by <@${approval.approver_id}> and ${statusText} in <#${post.channel_id}>.`,
      });

      return { success: true };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('Error approving post:', error);
      return { success: false, error: errorMessage };
    }
  },

  /**
   * Reject a post
   */
  async rejectPost(
    client: WebClient,
    approvalId: number,
    reason?: string
  ): Promise<{ success: boolean; error?: string }> {
    const approval = approvalsRepository.findById(approvalId);
    if (!approval) {
      return { success: false, error: 'Approval not found' };
    }

    const post = postsRepository.findById(approval.post_id);
    if (!post) {
      return { success: false, error: 'Post not found' };
    }

    try {
      // Reject the request
      approvalsRepository.reject(approvalId, reason);

      // Update post status
      postsRepository.updateStatus(post.id, 'rejected');

      // Log activity
      logActivity(post.slack_team_id, approval.approver_id, 'approval_rejected', {
        targetType: 'approval',
        targetId: approvalId,
        details: { post_id: post.id, reason },
      });

      // Notify the requester
      const reasonText = reason ? `\n_Reason: ${reason}_` : '';
      await client.chat.postMessage({
        channel: post.posted_by_user_id,
        text: `:x: Your message was rejected by <@${approval.approver_id}>.${reasonText}`,
      });

      return { success: true };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('Error rejecting post:', error);
      return { success: false, error: errorMessage };
    }
  },

  /**
   * Process expired approvals
   */
  async processExpiredApprovals(client: WebClient): Promise<number> {
    const expiredCount = approvalsRepository.expireOld();

    // Note: In production, you'd want to notify users about expired approvals
    // This would require querying the expired approvals and sending notifications

    return expiredCount;
  },
};
