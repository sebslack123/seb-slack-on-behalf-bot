// Database entity types

export interface User {
  id: number;
  slack_user_id: string;
  slack_team_id: string;
  display_name: string | null;
  access_token: string;
  token_iv: string;
  refresh_token: string | null;
  refresh_token_iv: string | null;
  token_expires_at: number | null;
  authorized_at: number;
  created_at: number;
  updated_at: number;
}

export interface UserRule {
  id: number;
  slack_team_id: string;
  authorized_user_id: string;
  target_user_id: string;
  created_by: string;
  created_at: number;
  updated_at: number;
}

export interface Group {
  id: number;
  slack_team_id: string;
  name: string;
  description: string | null;
  created_by: string;
  created_at: number;
  updated_at: number;
}

export interface GroupRule {
  id: number;
  slack_team_id: string;
  group_id: number;
  authorized_user_id: string;
  created_by: string;
  created_at: number;
}

export interface Administrator {
  id: number;
  slack_user_id: string;
  slack_team_id: string;
  granted_by: string;
  granted_at: number;
}

export type PostStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'scheduled'
  | 'posted'
  | 'edited'
  | 'deleted';

export interface Post {
  id: number;
  slack_team_id: string;
  posted_as_user_id: string | null;
  posted_as_group_id: number | null;
  posted_by_user_id: string;
  channel_id: string;
  thread_ts: string | null;
  message_ts: string | null;
  scheduled_message_id: string | null;
  scheduled_ts: number | null;
  message_text: string;
  overflow_text: string | null;
  attachments: string | null;
  status: PostStatus;
  approval_id: number | null;
  created_at: number;
  updated_at: number;
  posted_at: number | null;
}

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface Approval {
  id: number;
  post_id: number;
  approver_id: string;
  status: ApprovalStatus;
  decision_message_ts: string | null;
  approved_at: number | null;
  rejected_at: number | null;
  rejection_reason: string | null;
  created_at: number;
  updated_at: number;
}

export type ActionType =
  | 'user_authorized'
  | 'post_created'
  | 'post_scheduled'
  | 'post_posted'
  | 'post_edited'
  | 'post_deleted'
  | 'approval_requested'
  | 'approval_approved'
  | 'approval_rejected'
  | 'user_rule_created'
  | 'user_rule_deleted'
  | 'group_created'
  | 'group_deleted'
  | 'group_rule_created'
  | 'group_rule_deleted'
  | 'admin_added'
  | 'admin_removed'
  | 'export_generated'
  | 'activity_log_exported'
  | 'configuration_exported';

export interface ActivityLog {
  id: number;
  slack_team_id: string;
  actor_user_id: string;
  action_type: ActionType;
  target_type: string | null;
  target_id: number | null;
  details: string | null;
  created_at: number;
}

export interface Installation {
  id: number;
  slack_team_id: string;
  slack_team_name: string | null;
  bot_token: string;
  bot_token_iv: string;
  bot_user_id: string;
  installed_by: string;
  installed_at: number;
  updated_at: number;
}

export interface RateLimit {
  id: number;
  slack_user_id: string;
  slack_team_id: string;
  window_start: number;
  request_count: number;
}

// Slack-related types

export interface AuthorizedTarget {
  type: 'user' | 'group';
  id: string;
  name: string;
  displayName?: string;
}

export interface PostingContext {
  teamId: string;
  postedBy: string;
  postedAs: AuthorizedTarget;
  channelId: string;
  messageText: string;
  overflowText?: string;
  threadTs?: string;
  scheduledTs?: number;
  attachments?: string[];
}

export interface ApprovalRequest {
  postId: number;
  approverId: string;
}

// Modal private metadata

export interface ComposerMetadata {
  mode: 'post' | 'thread' | 'edit';
  targetType: 'user' | 'group';
  originalMessageTs?: string;
  originalChannelId?: string;
  threadTs?: string;
}

export interface EditMetadata {
  postId: number;
  originalMessageTs: string;
  channelId: string;
}
