import { queryAll } from '../database/index.js';

export interface ExportOptions {
  teamId: string;
  days?: number; // For activity logs
  type?: 'users' | 'rules' | 'scheduled' | 'all'; // For configuration
}

/**
 * Export activity logs as CSV
 */
export function exportActivityLogs(options: ExportOptions): string {
  const { teamId, days = 30 } = options;

  const cutoffTime = Math.floor(Date.now() / 1000) - (days * 24 * 60 * 60);

  const logs = queryAll<{
    id: number;
    actor_user_id: string;
    action_type: string;
    target_type: string | null;
    target_id: number | null;
    details: string | null;
    created_at: number;
  }>(
    `SELECT id, actor_user_id, action_type, target_type, target_id, details, created_at
     FROM activity_logs
     WHERE slack_team_id = ? AND created_at >= ?
     ORDER BY created_at DESC`,
    [teamId, cutoffTime]
  );

  const headers = ['ID', 'Timestamp', 'Actor User ID', 'Action Type', 'Target Type', 'Target ID', 'Details'];
  const rows = logs.map(log => [
    log.id.toString(),
    new Date(log.created_at * 1000).toISOString(),
    log.actor_user_id,
    log.action_type,
    log.target_type || '',
    log.target_id?.toString() || '',
    log.details || '',
  ]);

  return generateCSV(headers, rows);
}

/**
 * Export authorized users as CSV
 */
export function exportUsers(teamId: string): string {
  const users = queryAll<{
    id: number;
    slack_user_id: string;
    display_name: string | null;
    authorized_at: number;
    created_at: number;
  }>(
    `SELECT id, slack_user_id, display_name, authorized_at, created_at
     FROM users
     WHERE slack_team_id = ?
     ORDER BY authorized_at DESC`,
    [teamId]
  );

  const headers = ['ID', 'Slack User ID', 'Display Name', 'Authorized At', 'Created At'];
  const rows = users.map(user => [
    user.id.toString(),
    user.slack_user_id,
    user.display_name || '',
    new Date(user.authorized_at * 1000).toISOString(),
    new Date(user.created_at * 1000).toISOString(),
  ]);

  return generateCSV(headers, rows);
}

/**
 * Export user rules as CSV
 */
export function exportUserRules(teamId: string): string {
  const rules = queryAll<{
    id: number;
    authorized_user_id: string;
    target_user_id: string;
    created_by: string;
    created_at: number;
  }>(
    `SELECT id, authorized_user_id, target_user_id, created_by, created_at
     FROM user_rules
     WHERE slack_team_id = ?
     ORDER BY created_at DESC`,
    [teamId]
  );

  const headers = ['ID', 'Authorized User ID', 'Target User ID', 'Created By', 'Created At'];
  const rows = rules.map(rule => [
    rule.id.toString(),
    rule.authorized_user_id,
    rule.target_user_id,
    rule.created_by,
    new Date(rule.created_at * 1000).toISOString(),
  ]);

  return generateCSV(headers, rows);
}

/**
 * Export groups and group rules as CSV
 */
export function exportGroups(teamId: string): string {
  const groups = queryAll<{
    id: number;
    name: string;
    description: string | null;
    created_by: string;
    created_at: number;
  }>(
    `SELECT id, name, description, created_by, created_at
     FROM groups
     WHERE slack_team_id = ?
     ORDER BY created_at DESC`,
    [teamId]
  );

  const groupRules = queryAll<{
    group_id: number;
    authorized_user_id: string;
  }>(
    `SELECT group_id, authorized_user_id
     FROM group_rules
     WHERE slack_team_id = ?`,
    [teamId]
  );

  // Group rules by group_id
  const rulesByGroup = new Map<number, string[]>();
  for (const rule of groupRules) {
    if (!rulesByGroup.has(rule.group_id)) {
      rulesByGroup.set(rule.group_id, []);
    }
    rulesByGroup.get(rule.group_id)!.push(rule.authorized_user_id);
  }

  const headers = ['ID', 'Name', 'Description', 'Members', 'Created By', 'Created At'];
  const rows = groups.map(group => [
    group.id.toString(),
    group.name,
    group.description || '',
    (rulesByGroup.get(group.id) || []).join('; '),
    group.created_by,
    new Date(group.created_at * 1000).toISOString(),
  ]);

  return generateCSV(headers, rows);
}

/**
 * Export scheduled posts as CSV
 */
export function exportScheduledPosts(teamId: string): string {
  const posts = queryAll<{
    id: number;
    posted_as_user_id: string | null;
    posted_as_group_id: number | null;
    posted_by_user_id: string;
    channel_id: string;
    message_text: string;
    scheduled_ts: number | null;
    status: string;
    created_at: number;
  }>(
    `SELECT id, posted_as_user_id, posted_as_group_id, posted_by_user_id,
            channel_id, message_text, scheduled_ts, status, created_at
     FROM posts
     WHERE slack_team_id = ? AND status = 'scheduled'
     ORDER BY scheduled_ts ASC`,
    [teamId]
  );

  const headers = ['ID', 'Posted As User', 'Posted As Group ID', 'Posted By', 'Channel', 'Message Preview', 'Scheduled Time', 'Status', 'Created At'];
  const rows = posts.map(post => [
    post.id.toString(),
    post.posted_as_user_id || '',
    post.posted_as_group_id?.toString() || '',
    post.posted_by_user_id,
    post.channel_id,
    post.message_text.substring(0, 100) + (post.message_text.length > 100 ? '...' : ''),
    post.scheduled_ts ? new Date(post.scheduled_ts * 1000).toISOString() : '',
    post.status,
    new Date(post.created_at * 1000).toISOString(),
  ]);

  return generateCSV(headers, rows);
}

/**
 * Export administrators as CSV
 */
export function exportAdministrators(teamId: string): string {
  const admins = queryAll<{
    id: number;
    slack_user_id: string;
    granted_by: string;
    granted_at: number;
  }>(
    `SELECT id, slack_user_id, granted_by, granted_at
     FROM administrators
     WHERE slack_team_id = ?
     ORDER BY granted_at DESC`,
    [teamId]
  );

  const headers = ['ID', 'Slack User ID', 'Granted By', 'Granted At'];
  const rows = admins.map(admin => [
    admin.id.toString(),
    admin.slack_user_id,
    admin.granted_by,
    new Date(admin.granted_at * 1000).toISOString(),
  ]);

  return generateCSV(headers, rows);
}

/**
 * Export full configuration (all data types)
 */
export function exportFullConfiguration(teamId: string): string {
  let output = '';

  output += '=== AUTHORIZED USERS ===\n';
  output += exportUsers(teamId);
  output += '\n\n';

  output += '=== USER RULES ===\n';
  output += exportUserRules(teamId);
  output += '\n\n';

  output += '=== GROUPS ===\n';
  output += exportGroups(teamId);
  output += '\n\n';

  output += '=== SCHEDULED POSTS ===\n';
  output += exportScheduledPosts(teamId);
  output += '\n\n';

  output += '=== ADMINISTRATORS ===\n';
  output += exportAdministrators(teamId);

  return output;
}

/**
 * Generate CSV from headers and rows
 */
function generateCSV(headers: string[], rows: string[][]): string {
  const escapeCsvValue = (value: string): string => {
    // If value contains comma, newline, or quote, wrap in quotes and escape quotes
    if (value.includes(',') || value.includes('\n') || value.includes('"')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  };

  const headerLine = headers.map(escapeCsvValue).join(',');
  const dataLines = rows.map(row => row.map(escapeCsvValue).join(','));

  return [headerLine, ...dataLines].join('\n');
}

export const exportService = {
  exportActivityLogs,
  exportUsers,
  exportUserRules,
  exportGroups,
  exportScheduledPosts,
  exportAdministrators,
  exportFullConfiguration,
};
