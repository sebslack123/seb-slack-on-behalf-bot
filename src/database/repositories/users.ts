import { queryAll, queryOne, execute } from '../index.js';
import type { User } from '../../types/index.js';

export interface CreateUserInput {
  slack_user_id: string;
  slack_team_id: string;
  display_name?: string;
  access_token: string;
  token_iv: string;
  refresh_token?: string;
  refresh_token_iv?: string;
  token_expires_at?: number;
}

export interface UpdateUserInput {
  display_name?: string;
  access_token?: string;
  token_iv?: string;
  refresh_token?: string;
  refresh_token_iv?: string;
  token_expires_at?: number;
}

export const usersRepository = {
  /**
   * Create a new user or update existing one (upsert)
   */
  upsert(input: CreateUserInput): User {
    const now = Math.floor(Date.now() / 1000);

    // Check if user exists
    const existing = this.findBySlackId(input.slack_user_id, input.slack_team_id);

    if (existing) {
      // Update existing user
      execute(
        `UPDATE users SET
          display_name = ?,
          access_token = ?,
          token_iv = ?,
          refresh_token = ?,
          refresh_token_iv = ?,
          token_expires_at = ?,
          updated_at = ?
        WHERE slack_user_id = ? AND slack_team_id = ?`,
        [
          input.display_name ?? existing.display_name,
          input.access_token,
          input.token_iv,
          input.refresh_token ?? null,
          input.refresh_token_iv ?? null,
          input.token_expires_at ?? null,
          now,
          input.slack_user_id,
          input.slack_team_id,
        ]
      );
      return this.findBySlackId(input.slack_user_id, input.slack_team_id)!;
    }

    // Create new user
    const id = execute(
      `INSERT INTO users (
        slack_user_id, slack_team_id, display_name, access_token, token_iv,
        refresh_token, refresh_token_iv, token_expires_at, authorized_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.slack_user_id,
        input.slack_team_id,
        input.display_name ?? null,
        input.access_token,
        input.token_iv,
        input.refresh_token ?? null,
        input.refresh_token_iv ?? null,
        input.token_expires_at ?? null,
        now,
      ]
    );

    return this.findById(id)!;
  },

  /**
   * Find a user by their database ID
   */
  findById(id: number): User | null {
    return queryOne<User>('SELECT * FROM users WHERE id = ?', [id]);
  },

  /**
   * Find a user by their Slack user ID and team ID
   */
  findBySlackId(slackUserId: string, slackTeamId: string): User | null {
    return queryOne<User>(
      'SELECT * FROM users WHERE slack_user_id = ? AND slack_team_id = ?',
      [slackUserId, slackTeamId]
    );
  },

  /**
   * Get all users for a team
   */
  findByTeam(slackTeamId: string): User[] {
    return queryAll<User>(
      'SELECT * FROM users WHERE slack_team_id = ? ORDER BY display_name',
      [slackTeamId]
    );
  },

  /**
   * Update a user
   */
  update(id: number, input: UpdateUserInput): User | null {
    const existing = this.findById(id);
    if (!existing) return null;

    const now = Math.floor(Date.now() / 1000);

    execute(
      `UPDATE users SET
        display_name = COALESCE(?, display_name),
        access_token = COALESCE(?, access_token),
        token_iv = COALESCE(?, token_iv),
        refresh_token = COALESCE(?, refresh_token),
        refresh_token_iv = COALESCE(?, refresh_token_iv),
        token_expires_at = COALESCE(?, token_expires_at),
        updated_at = ?
      WHERE id = ?`,
      [
        input.display_name ?? null,
        input.access_token ?? null,
        input.token_iv ?? null,
        input.refresh_token ?? null,
        input.refresh_token_iv ?? null,
        input.token_expires_at ?? null,
        now,
        id,
      ]
    );

    return this.findById(id);
  },

  /**
   * Delete a user
   */
  delete(id: number): boolean {
    const existing = this.findById(id);
    if (!existing) return false;

    execute('DELETE FROM users WHERE id = ?', [id]);
    return true;
  },

  /**
   * Delete a user by Slack ID
   */
  deleteBySlackId(slackUserId: string, slackTeamId: string): boolean {
    const existing = this.findBySlackId(slackUserId, slackTeamId);
    if (!existing) return false;

    execute(
      'DELETE FROM users WHERE slack_user_id = ? AND slack_team_id = ?',
      [slackUserId, slackTeamId]
    );
    return true;
  },

  /**
   * Check if a user is authorized (has a stored token)
   */
  isAuthorized(slackUserId: string, slackTeamId: string): boolean {
    const user = this.findBySlackId(slackUserId, slackTeamId);
    return user !== null;
  },

  /**
   * Count total authorized users for a team
   */
  countByTeam(slackTeamId: string): number {
    const result = queryOne<{ count: number }>(
      'SELECT COUNT(*) as count FROM users WHERE slack_team_id = ?',
      [slackTeamId]
    );
    return result?.count ?? 0;
  },
};
