import { queryAll, queryOne, execute } from '../index.js';
import type { Post, PostStatus } from '../../types/index.js';

export interface CreatePostInput {
  slack_team_id: string;
  posted_as_user_id?: string;
  posted_as_group_id?: number;
  posted_by_user_id: string;
  channel_id: string;
  thread_ts?: string;
  message_text: string;
  overflow_text?: string;
  attachments?: string[];
  scheduled_ts?: number;
  status?: PostStatus;
}

export interface UpdatePostInput {
  message_ts?: string;
  scheduled_message_id?: string;
  scheduled_ts?: number;
  message_text?: string;
  overflow_text?: string;
  attachments?: string[];
  status?: PostStatus;
  posted_at?: number;
  approval_id?: number;
}

export const postsRepository = {
  /**
   * Create a new post
   */
  create(input: CreatePostInput): Post | null {
    const attachmentsJson = input.attachments ? JSON.stringify(input.attachments) : null;

    try {
      // execute() now returns the last insert ID directly
      const id = execute(
        `INSERT INTO posts (
          slack_team_id, posted_as_user_id, posted_as_group_id, posted_by_user_id,
          channel_id, thread_ts, message_text, overflow_text, attachments,
          scheduled_ts, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.slack_team_id,
          input.posted_as_user_id ?? null,
          input.posted_as_group_id ?? null,
          input.posted_by_user_id,
          input.channel_id,
          input.thread_ts ?? null,
          input.message_text,
          input.overflow_text ?? null,
          attachmentsJson,
          input.scheduled_ts ?? null,
          input.status ?? 'draft',
        ]
      );

      if (!id || id === 0) {
        console.error('Post insert returned invalid ID:', id);
        return null;
      }

      const post = this.findById(id);
      if (!post) {
        console.error('Failed to find post after insert, ID:', id);
        return null;
      }
      return post;
    } catch (error) {
      console.error('Error creating post:', error);
      return null;
    }
  },

  /**
   * Find a post by ID
   */
  findById(id: number): Post | null {
    return queryOne<Post>('SELECT * FROM posts WHERE id = ?', [id]);
  },

  /**
   * Find a post by message timestamp
   */
  findByMessageTs(messageTs: string, channelId: string): Post | null {
    return queryOne<Post>(
      'SELECT * FROM posts WHERE message_ts = ? AND channel_id = ?',
      [messageTs, channelId]
    );
  },

  /**
   * Get all posts for a team
   */
  findByTeam(slackTeamId: string, limit = 100): Post[] {
    return queryAll<Post>(
      'SELECT * FROM posts WHERE slack_team_id = ? ORDER BY created_at DESC LIMIT ?',
      [slackTeamId, limit]
    );
  },

  /**
   * Get posts by status
   */
  findByStatus(slackTeamId: string, status: PostStatus): Post[] {
    return queryAll<Post>(
      'SELECT * FROM posts WHERE slack_team_id = ? AND status = ? ORDER BY created_at DESC',
      [slackTeamId, status]
    );
  },

  /**
   * Get scheduled posts for a user
   */
  getScheduledPosts(postedByUserId: string, slackTeamId: string): Post[] {
    return queryAll<Post>(
      `SELECT * FROM posts
       WHERE posted_by_user_id = ? AND slack_team_id = ? AND status = 'scheduled'
       ORDER BY scheduled_ts ASC`,
      [postedByUserId, slackTeamId]
    );
  },

  /**
   * Get all scheduled posts for a team (admin view)
   */
  getAllScheduledPosts(slackTeamId: string): Post[] {
    return queryAll<Post>(
      `SELECT * FROM posts WHERE slack_team_id = ? AND status = 'scheduled'
       ORDER BY scheduled_ts ASC`,
      [slackTeamId]
    );
  },

  /**
   * Get posts pending approval for a specific approver
   */
  getPendingApprovalFor(approverId: string, slackTeamId: string): Post[] {
    return queryAll<Post>(
      `SELECT p.* FROM posts p
       JOIN approvals a ON p.id = a.post_id
       WHERE a.approver_id = ? AND p.slack_team_id = ? AND p.status = 'pending_approval'
       ORDER BY p.created_at DESC`,
      [approverId, slackTeamId]
    );
  },

  /**
   * Get posts created by a user
   */
  getPostsByUser(postedByUserId: string, slackTeamId: string, limit = 50): Post[] {
    return queryAll<Post>(
      `SELECT * FROM posts
       WHERE posted_by_user_id = ? AND slack_team_id = ?
       ORDER BY created_at DESC LIMIT ?`,
      [postedByUserId, slackTeamId, limit]
    );
  },

  /**
   * Get posts posted as a specific user
   */
  getPostsAsUser(postedAsUserId: string, slackTeamId: string, limit = 50): Post[] {
    return queryAll<Post>(
      `SELECT * FROM posts
       WHERE posted_as_user_id = ? AND slack_team_id = ?
       ORDER BY created_at DESC LIMIT ?`,
      [postedAsUserId, slackTeamId, limit]
    );
  },

  /**
   * Update a post
   */
  update(id: number, input: UpdatePostInput): Post | null {
    const existing = this.findById(id);
    if (!existing) return null;

    const now = Math.floor(Date.now() / 1000);
    const attachmentsJson = input.attachments ? JSON.stringify(input.attachments) : null;

    execute(
      `UPDATE posts SET
        message_ts = COALESCE(?, message_ts),
        scheduled_message_id = COALESCE(?, scheduled_message_id),
        scheduled_ts = COALESCE(?, scheduled_ts),
        message_text = COALESCE(?, message_text),
        overflow_text = COALESCE(?, overflow_text),
        attachments = COALESCE(?, attachments),
        status = COALESCE(?, status),
        posted_at = COALESCE(?, posted_at),
        approval_id = COALESCE(?, approval_id),
        updated_at = ?
       WHERE id = ?`,
      [
        input.message_ts ?? null,
        input.scheduled_message_id ?? null,
        input.scheduled_ts ?? null,
        input.message_text ?? null,
        input.overflow_text ?? null,
        attachmentsJson,
        input.status ?? null,
        input.posted_at ?? null,
        input.approval_id ?? null,
        now,
        id,
      ]
    );

    return this.findById(id);
  },

  /**
   * Update post status
   */
  updateStatus(id: number, status: PostStatus): boolean {
    const existing = this.findById(id);
    if (!existing) return false;

    const now = Math.floor(Date.now() / 1000);

    execute(
      'UPDATE posts SET status = ?, updated_at = ? WHERE id = ?',
      [status, now, id]
    );

    return true;
  },

  /**
   * Mark a post as posted
   */
  markAsPosted(id: number, messageTs: string): boolean {
    const existing = this.findById(id);
    if (!existing) return false;

    const now = Math.floor(Date.now() / 1000);

    execute(
      `UPDATE posts SET
        status = 'posted',
        message_ts = ?,
        posted_at = ?,
        updated_at = ?
       WHERE id = ?`,
      [messageTs, now, now, id]
    );

    return true;
  },

  /**
   * Delete a post
   */
  delete(id: number): boolean {
    const existing = this.findById(id);
    if (!existing) return false;

    execute('DELETE FROM posts WHERE id = ?', [id]);
    return true;
  },

  /**
   * Get activity history for export
   */
  getActivityHistory(slackTeamId: string, daysBack: number): Post[] {
    const since = Math.floor(Date.now() / 1000) - (daysBack * 24 * 60 * 60);

    return queryAll<Post>(
      `SELECT * FROM posts
       WHERE slack_team_id = ? AND created_at >= ?
       ORDER BY created_at DESC`,
      [slackTeamId, since]
    );
  },

  /**
   * Count posts by status for a team
   */
  countByStatus(slackTeamId: string): Record<PostStatus, number> {
    const statuses: PostStatus[] = [
      'draft', 'pending_approval', 'approved', 'rejected',
      'scheduled', 'posted', 'edited', 'deleted'
    ];

    const counts: Record<string, number> = {};
    for (const status of statuses) {
      const result = queryOne<{ count: number }>(
        'SELECT COUNT(*) as count FROM posts WHERE slack_team_id = ? AND status = ?',
        [slackTeamId, status]
      );
      counts[status] = result?.count ?? 0;
    }

    return counts as Record<PostStatus, number>;
  },
};
