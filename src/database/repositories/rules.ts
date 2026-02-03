import { queryAll, queryOne, execute } from '../index.js';
import type { UserRule, Group, GroupRule, AuthorizedTarget } from '../../types/index.js';

// ============ USER RULES ============

export interface CreateUserRuleInput {
  slack_team_id: string;
  authorized_user_id: string;
  target_user_id: string;
  created_by: string;
}

export const userRulesRepository = {
  /**
   * Create a new user rule
   */
  create(input: CreateUserRuleInput): UserRule {
    // Check if rule already exists
    const existing = this.findByUserPair(
      input.authorized_user_id,
      input.target_user_id,
      input.slack_team_id
    );
    if (existing) {
      return existing;
    }

    const id = execute(
      `INSERT INTO user_rules (slack_team_id, authorized_user_id, target_user_id, created_by)
       VALUES (?, ?, ?, ?)`,
      [input.slack_team_id, input.authorized_user_id, input.target_user_id, input.created_by]
    );

    return this.findById(id)!;
  },

  /**
   * Find a user rule by ID
   */
  findById(id: number): UserRule | null {
    return queryOne<UserRule>('SELECT * FROM user_rules WHERE id = ?', [id]);
  },

  /**
   * Find a user rule by user pair
   */
  findByUserPair(
    authorizedUserId: string,
    targetUserId: string,
    slackTeamId: string
  ): UserRule | null {
    return queryOne<UserRule>(
      `SELECT * FROM user_rules
       WHERE authorized_user_id = ? AND target_user_id = ? AND slack_team_id = ?`,
      [authorizedUserId, targetUserId, slackTeamId]
    );
  },

  /**
   * Get all rules for a team
   */
  findByTeam(slackTeamId: string): UserRule[] {
    return queryAll<UserRule>(
      'SELECT * FROM user_rules WHERE slack_team_id = ? ORDER BY created_at',
      [slackTeamId]
    );
  },

  /**
   * Get all target users that a user is authorized to post as
   */
  getAuthorizedTargets(authorizedUserId: string, slackTeamId: string): string[] {
    const rules = queryAll<UserRule>(
      'SELECT * FROM user_rules WHERE authorized_user_id = ? AND slack_team_id = ?',
      [authorizedUserId, slackTeamId]
    );
    return rules.map(r => r.target_user_id);
  },

  /**
   * Check if a user is authorized to post as another user
   */
  canPostAs(authorizedUserId: string, targetUserId: string, slackTeamId: string): boolean {
    const rule = this.findByUserPair(authorizedUserId, targetUserId, slackTeamId);
    return rule !== null;
  },

  /**
   * Delete a user rule
   */
  delete(id: number): boolean {
    const existing = this.findById(id);
    if (!existing) return false;

    execute('DELETE FROM user_rules WHERE id = ?', [id]);
    return true;
  },

  /**
   * Count rules for a team
   */
  countByTeam(slackTeamId: string): number {
    const result = queryOne<{ count: number }>(
      'SELECT COUNT(*) as count FROM user_rules WHERE slack_team_id = ?',
      [slackTeamId]
    );
    return result?.count ?? 0;
  },
};

// ============ GROUPS ============

export interface CreateGroupInput {
  slack_team_id: string;
  name: string;
  description?: string;
  created_by: string;
}

export const groupsRepository = {
  /**
   * Create a new group
   */
  create(input: CreateGroupInput): Group {
    const id = execute(
      `INSERT INTO groups (slack_team_id, name, description, created_by)
       VALUES (?, ?, ?, ?)`,
      [input.slack_team_id, input.name, input.description ?? null, input.created_by]
    );

    return this.findById(id)!;
  },

  /**
   * Find a group by ID
   */
  findById(id: number): Group | null {
    return queryOne<Group>('SELECT * FROM groups WHERE id = ?', [id]);
  },

  /**
   * Find a group by name
   */
  findByName(name: string, slackTeamId: string): Group | null {
    return queryOne<Group>(
      'SELECT * FROM groups WHERE name = ? AND slack_team_id = ?',
      [name, slackTeamId]
    );
  },

  /**
   * Get all groups for a team
   */
  findByTeam(slackTeamId: string): Group[] {
    return queryAll<Group>(
      'SELECT * FROM groups WHERE slack_team_id = ? ORDER BY name',
      [slackTeamId]
    );
  },

  /**
   * Update a group
   */
  update(id: number, name?: string, description?: string): Group | null {
    const existing = this.findById(id);
    if (!existing) return null;

    const now = Math.floor(Date.now() / 1000);

    execute(
      `UPDATE groups SET
        name = COALESCE(?, name),
        description = COALESCE(?, description),
        updated_at = ?
       WHERE id = ?`,
      [name ?? null, description ?? null, now, id]
    );

    return this.findById(id);
  },

  /**
   * Delete a group
   */
  delete(id: number): boolean {
    const existing = this.findById(id);
    if (!existing) return false;

    execute('DELETE FROM groups WHERE id = ?', [id]);
    return true;
  },
};

// ============ GROUP RULES ============

export interface CreateGroupRuleInput {
  slack_team_id: string;
  group_id: number;
  authorized_user_id: string;
  created_by: string;
}

export const groupRulesRepository = {
  /**
   * Create a new group rule
   */
  create(input: CreateGroupRuleInput): GroupRule {
    // Check if rule already exists
    const existing = this.findByUserGroup(
      input.authorized_user_id,
      input.group_id,
      input.slack_team_id
    );
    if (existing) {
      return existing;
    }

    const id = execute(
      `INSERT INTO group_rules (slack_team_id, group_id, authorized_user_id, created_by)
       VALUES (?, ?, ?, ?)`,
      [input.slack_team_id, input.group_id, input.authorized_user_id, input.created_by]
    );

    return this.findById(id)!;
  },

  /**
   * Find a group rule by ID
   */
  findById(id: number): GroupRule | null {
    return queryOne<GroupRule>('SELECT * FROM group_rules WHERE id = ?', [id]);
  },

  /**
   * Find a group rule by user and group
   */
  findByUserGroup(
    authorizedUserId: string,
    groupId: number,
    slackTeamId: string
  ): GroupRule | null {
    return queryOne<GroupRule>(
      `SELECT * FROM group_rules
       WHERE authorized_user_id = ? AND group_id = ? AND slack_team_id = ?`,
      [authorizedUserId, groupId, slackTeamId]
    );
  },

  /**
   * Get all group rules for a team
   */
  findByTeam(slackTeamId: string): GroupRule[] {
    return queryAll<GroupRule>(
      'SELECT * FROM group_rules WHERE slack_team_id = ? ORDER BY created_at',
      [slackTeamId]
    );
  },

  /**
   * Get all groups that a user is authorized to post as
   */
  getAuthorizedGroups(authorizedUserId: string, slackTeamId: string): number[] {
    const rules = queryAll<GroupRule>(
      'SELECT * FROM group_rules WHERE authorized_user_id = ? AND slack_team_id = ?',
      [authorizedUserId, slackTeamId]
    );
    return rules.map(r => r.group_id);
  },

  /**
   * Check if a user is authorized to post as a group
   */
  canPostAsGroup(authorizedUserId: string, groupId: number, slackTeamId: string): boolean {
    const rule = this.findByUserGroup(authorizedUserId, groupId, slackTeamId);
    return rule !== null;
  },

  /**
   * Delete a group rule
   */
  delete(id: number): boolean {
    const existing = this.findById(id);
    if (!existing) return false;

    execute('DELETE FROM group_rules WHERE id = ?', [id]);
    return true;
  },

  /**
   * Get all users authorized to post as a specific group
   */
  getUsersForGroup(groupId: number, slackTeamId: string): string[] {
    const rules = queryAll<GroupRule>(
      'SELECT * FROM group_rules WHERE group_id = ? AND slack_team_id = ?',
      [groupId, slackTeamId]
    );
    return rules.map(r => r.authorized_user_id);
  },
};

// ============ COMBINED HELPERS ============

/**
 * Get all authorized targets (users and groups) for a user
 */
export function getAllAuthorizedTargets(
  authorizedUserId: string,
  slackTeamId: string
): AuthorizedTarget[] {
  const targets: AuthorizedTarget[] = [];

  // Get authorized users
  const userTargets = userRulesRepository.getAuthorizedTargets(authorizedUserId, slackTeamId);
  for (const userId of userTargets) {
    targets.push({
      type: 'user',
      id: userId,
      name: userId, // Will be replaced with actual name from Slack API
    });
  }

  // Get authorized groups
  const groupIds = groupRulesRepository.getAuthorizedGroups(authorizedUserId, slackTeamId);
  for (const groupId of groupIds) {
    const group = groupsRepository.findById(groupId);
    if (group) {
      targets.push({
        type: 'group',
        id: String(group.id),
        name: group.name,
      });
    }
  }

  return targets;
}
