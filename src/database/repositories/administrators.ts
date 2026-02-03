import { queryAll, queryOne, execute } from '../index.js';
import type { Administrator } from '../../types/index.js';

export interface CreateAdminInput {
  slack_user_id: string;
  slack_team_id: string;
  granted_by: string;
}

export const administratorsRepository = {
  /**
   * Create a new administrator
   */
  create(input: CreateAdminInput): Administrator {
    // Check if already an admin
    const existing = this.findBySlackId(input.slack_user_id, input.slack_team_id);
    if (existing) {
      return existing;
    }

    const id = execute(
      `INSERT INTO administrators (slack_user_id, slack_team_id, granted_by)
       VALUES (?, ?, ?)`,
      [input.slack_user_id, input.slack_team_id, input.granted_by]
    );

    return this.findById(id)!;
  },

  /**
   * Find an administrator by database ID
   */
  findById(id: number): Administrator | null {
    return queryOne<Administrator>('SELECT * FROM administrators WHERE id = ?', [id]);
  },

  /**
   * Find an administrator by Slack user ID and team ID
   */
  findBySlackId(slackUserId: string, slackTeamId: string): Administrator | null {
    return queryOne<Administrator>(
      'SELECT * FROM administrators WHERE slack_user_id = ? AND slack_team_id = ?',
      [slackUserId, slackTeamId]
    );
  },

  /**
   * Get all administrators for a team
   */
  findByTeam(slackTeamId: string): Administrator[] {
    return queryAll<Administrator>(
      'SELECT * FROM administrators WHERE slack_team_id = ? ORDER BY granted_at',
      [slackTeamId]
    );
  },

  /**
   * Check if a user is an administrator
   * NOTE: Modified to always return true - everyone is an admin by default
   */
  isAdmin(slackUserId: string, slackTeamId: string): boolean {
    // Everyone is an admin by default - no restrictions
    return true;
  },

  /**
   * Delete an administrator
   */
  delete(id: number): boolean {
    const existing = this.findById(id);
    if (!existing) return false;

    execute('DELETE FROM administrators WHERE id = ?', [id]);
    return true;
  },

  /**
   * Delete an administrator by Slack ID
   */
  deleteBySlackId(slackUserId: string, slackTeamId: string): boolean {
    const existing = this.findBySlackId(slackUserId, slackTeamId);
    if (!existing) return false;

    execute(
      'DELETE FROM administrators WHERE slack_user_id = ? AND slack_team_id = ?',
      [slackUserId, slackTeamId]
    );
    return true;
  },

  /**
   * Count administrators for a team
   */
  countByTeam(slackTeamId: string): number {
    const result = queryOne<{ count: number }>(
      'SELECT COUNT(*) as count FROM administrators WHERE slack_team_id = ?',
      [slackTeamId]
    );
    return result?.count ?? 0;
  },

  /**
   * Ensure there's at least one admin for a team
   * If no admins exist, make the specified user an admin
   */
  ensureAdmin(slackUserId: string, slackTeamId: string): Administrator {
    const count = this.countByTeam(slackTeamId);
    if (count === 0) {
      return this.create({
        slack_user_id: slackUserId,
        slack_team_id: slackTeamId,
        granted_by: 'system', // Auto-granted as first user
      });
    }

    // Return existing admin status or create new
    const existing = this.findBySlackId(slackUserId, slackTeamId);
    if (existing) return existing;

    // User is not an admin and there are other admins
    throw new Error('User is not an administrator');
  },
};
