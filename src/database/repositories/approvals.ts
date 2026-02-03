import { queryAll, queryOne, execute } from '../index.js';
import type { Approval, ApprovalStatus } from '../../types/index.js';

export interface CreateApprovalInput {
  post_id: number;
  approver_id: string;
}

export const approvalsRepository = {
  /**
   * Create a new approval request
   */
  create(input: CreateApprovalInput): Approval {
    const id = execute(
      'INSERT INTO approvals (post_id, approver_id) VALUES (?, ?)',
      [input.post_id, input.approver_id]
    );

    return this.findById(id)!;
  },

  /**
   * Find an approval by ID
   */
  findById(id: number): Approval | null {
    return queryOne<Approval>('SELECT * FROM approvals WHERE id = ?', [id]);
  },

  /**
   * Find an approval by post ID
   */
  findByPostId(postId: number): Approval | null {
    return queryOne<Approval>('SELECT * FROM approvals WHERE post_id = ?', [postId]);
  },

  /**
   * Get all pending approvals for an approver
   */
  getPendingForApprover(approverId: string): Approval[] {
    return queryAll<Approval>(
      `SELECT * FROM approvals
       WHERE approver_id = ? AND status = 'pending'
       ORDER BY created_at DESC`,
      [approverId]
    );
  },

  /**
   * Update the decision message timestamp
   */
  setDecisionMessageTs(id: number, messageTs: string): boolean {
    const existing = this.findById(id);
    if (!existing) return false;

    const now = Math.floor(Date.now() / 1000);

    execute(
      'UPDATE approvals SET decision_message_ts = ?, updated_at = ? WHERE id = ?',
      [messageTs, now, id]
    );

    return true;
  },

  /**
   * Approve a request
   */
  approve(id: number): boolean {
    const existing = this.findById(id);
    if (!existing) return false;

    const now = Math.floor(Date.now() / 1000);

    execute(
      `UPDATE approvals SET
        status = 'approved',
        approved_at = ?,
        updated_at = ?
       WHERE id = ?`,
      [now, now, id]
    );

    return true;
  },

  /**
   * Reject a request
   */
  reject(id: number, reason?: string): boolean {
    const existing = this.findById(id);
    if (!existing) return false;

    const now = Math.floor(Date.now() / 1000);

    execute(
      `UPDATE approvals SET
        status = 'rejected',
        rejected_at = ?,
        rejection_reason = ?,
        updated_at = ?
       WHERE id = ?`,
      [now, reason ?? null, now, id]
    );

    return true;
  },

  /**
   * Delete an approval
   */
  delete(id: number): boolean {
    const existing = this.findById(id);
    if (!existing) return false;

    execute('DELETE FROM approvals WHERE id = ?', [id]);
    return true;
  },

  /**
   * Count pending approvals for an approver
   */
  countPendingFor(approverId: string): number {
    const result = queryOne<{ count: number }>(
      `SELECT COUNT(*) as count FROM approvals
       WHERE approver_id = ? AND status = 'pending'`,
      [approverId]
    );
    return result?.count ?? 0;
  },

  /**
   * Get expired pending approvals (older than 24 hours)
   */
  getExpired(): Approval[] {
    const expiryTime = Math.floor(Date.now() / 1000) - (24 * 60 * 60);

    return queryAll<Approval>(
      `SELECT * FROM approvals
       WHERE status = 'pending' AND created_at < ?`,
      [expiryTime]
    );
  },

  /**
   * Expire old pending approvals
   */
  expireOld(): number {
    const expiryTime = Math.floor(Date.now() / 1000) - (24 * 60 * 60);
    const now = Math.floor(Date.now() / 1000);

    // Get count before deletion
    const expired = this.getExpired();

    if (expired.length > 0) {
      execute(
        `UPDATE approvals SET
          status = 'rejected',
          rejected_at = ?,
          rejection_reason = 'Expired after 24 hours',
          updated_at = ?
         WHERE status = 'pending' AND created_at < ?`,
        [now, now, expiryTime]
      );
    }

    return expired.length;
  },
};
