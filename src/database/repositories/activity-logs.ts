import { queryAll, queryOne, execute } from '../index.js';
import type { ActivityLog, ActionType } from '../../types/index.js';

export interface CreateActivityLogInput {
  slack_team_id: string;
  actor_user_id: string;
  action_type: ActionType;
  target_type?: string;
  target_id?: number;
  details?: Record<string, unknown>;
}

export const activityLogsRepository = {
  /**
   * Create a new activity log entry
   */
  create(input: CreateActivityLogInput): ActivityLog {
    const detailsJson = input.details ? JSON.stringify(input.details) : null;

    const id = execute(
      `INSERT INTO activity_logs (
        slack_team_id, actor_user_id, action_type, target_type, target_id, details
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        input.slack_team_id,
        input.actor_user_id,
        input.action_type,
        input.target_type ?? null,
        input.target_id ?? null,
        detailsJson,
      ]
    );

    return this.findById(id)!;
  },

  /**
   * Find an activity log by ID
   */
  findById(id: number): ActivityLog | null {
    return queryOne<ActivityLog>('SELECT * FROM activity_logs WHERE id = ?', [id]);
  },

  /**
   * Get activity logs for a team
   */
  findByTeam(slackTeamId: string, limit = 100): ActivityLog[] {
    return queryAll<ActivityLog>(
      `SELECT * FROM activity_logs
       WHERE slack_team_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
      [slackTeamId, limit]
    );
  },

  /**
   * Get activity logs for a team within a time range
   */
  findByTeamInRange(slackTeamId: string, daysBack: number): ActivityLog[] {
    const since = Math.floor(Date.now() / 1000) - (daysBack * 24 * 60 * 60);

    return queryAll<ActivityLog>(
      `SELECT * FROM activity_logs
       WHERE slack_team_id = ? AND created_at >= ?
       ORDER BY created_at DESC`,
      [slackTeamId, since]
    );
  },

  /**
   * Get activity logs for a specific user
   */
  findByUser(actorUserId: string, slackTeamId: string, limit = 50): ActivityLog[] {
    return queryAll<ActivityLog>(
      `SELECT * FROM activity_logs
       WHERE actor_user_id = ? AND slack_team_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
      [actorUserId, slackTeamId, limit]
    );
  },

  /**
   * Get activity logs by action type
   */
  findByActionType(slackTeamId: string, actionType: ActionType, limit = 50): ActivityLog[] {
    return queryAll<ActivityLog>(
      `SELECT * FROM activity_logs
       WHERE slack_team_id = ? AND action_type = ?
       ORDER BY created_at DESC
       LIMIT ?`,
      [slackTeamId, actionType, limit]
    );
  },

  /**
   * Get activity logs for a specific target
   */
  findByTarget(targetType: string, targetId: number, slackTeamId: string): ActivityLog[] {
    return queryAll<ActivityLog>(
      `SELECT * FROM activity_logs
       WHERE target_type = ? AND target_id = ? AND slack_team_id = ?
       ORDER BY created_at DESC`,
      [targetType, targetId, slackTeamId]
    );
  },

  /**
   * Count activity logs for a team
   */
  countByTeam(slackTeamId: string): number {
    const result = queryOne<{ count: number }>(
      'SELECT COUNT(*) as count FROM activity_logs WHERE slack_team_id = ?',
      [slackTeamId]
    );
    return result?.count ?? 0;
  },

  /**
   * Count activity logs by action type for a team
   */
  countByActionType(slackTeamId: string): Record<string, number> {
    const logs = queryAll<{ action_type: string; count: number }>(
      `SELECT action_type, COUNT(*) as count FROM activity_logs
       WHERE slack_team_id = ?
       GROUP BY action_type`,
      [slackTeamId]
    );

    const counts: Record<string, number> = {};
    for (const log of logs) {
      counts[log.action_type] = log.count;
    }
    return counts;
  },

  /**
   * Delete old activity logs (retention policy)
   */
  deleteOlderThan(daysOld: number, slackTeamId: string): number {
    const cutoff = Math.floor(Date.now() / 1000) - (daysOld * 24 * 60 * 60);

    // Get count before deletion
    const result = queryOne<{ count: number }>(
      `SELECT COUNT(*) as count FROM activity_logs
       WHERE slack_team_id = ? AND created_at < ?`,
      [slackTeamId, cutoff]
    );

    const count = result?.count ?? 0;

    if (count > 0) {
      execute(
        'DELETE FROM activity_logs WHERE slack_team_id = ? AND created_at < ?',
        [slackTeamId, cutoff]
      );
    }

    return count;
  },
};

// Helper function to log an activity
export function logActivity(
  slackTeamId: string,
  actorUserId: string,
  actionType: ActionType,
  options?: {
    targetType?: string;
    targetId?: number;
    details?: Record<string, unknown>;
  }
): ActivityLog {
  return activityLogsRepository.create({
    slack_team_id: slackTeamId,
    actor_user_id: actorUserId,
    action_type: actionType,
    target_type: options?.targetType,
    target_id: options?.targetId,
    details: options?.details,
  });
}
