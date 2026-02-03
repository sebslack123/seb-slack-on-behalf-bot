import type { App, BlockAction, ButtonAction } from '@slack/bolt';
import { approvalService } from '../../services/approval.js';
import { approvalsRepository } from '../../database/repositories/approvals.js';

export function registerApprovalActions(app: App): void {
  // "Approve" button from approval request DM
  app.action('approve_post', async ({ ack, body, client, respond }) => {
    await ack();

    const action = (body as BlockAction).actions[0] as ButtonAction;
    const approvalId = parseInt(action.value || '0', 10);

    if (!approvalId) {
      await respond({
        replace_original: true,
        text: ':warning: Invalid approval ID.',
      });
      return;
    }

    const result = await approvalService.approvePost(client, approvalId);

    if (result.success) {
      await respond({
        replace_original: true,
        text: ':white_check_mark: Message approved and posted!',
      });
    } else {
      await respond({
        replace_original: true,
        text: `:warning: Failed to approve: ${result.error}`,
      });
    }
  });

  // "Reject" button from approval request DM
  app.action('reject_post', async ({ ack, body, client, respond }) => {
    await ack();

    const action = (body as BlockAction).actions[0] as ButtonAction;
    const approvalId = parseInt(action.value || '0', 10);

    if (!approvalId) {
      await respond({
        replace_original: true,
        text: ':warning: Invalid approval ID.',
      });
      return;
    }

    // For now, reject without reason
    // In a full implementation, you might open a modal to ask for rejection reason
    const result = await approvalService.rejectPost(client, approvalId);

    if (result.success) {
      await respond({
        replace_original: true,
        text: ':x: Message rejected. The requester has been notified.',
      });
    } else {
      await respond({
        replace_original: true,
        text: `:warning: Failed to reject: ${result.error}`,
      });
    }
  });
}
