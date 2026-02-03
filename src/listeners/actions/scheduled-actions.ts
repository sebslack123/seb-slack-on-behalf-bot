import type { App } from '@slack/bolt';

export function registerScheduledActions(app: App): void {
  // "Edit" button for scheduled message
  app.action(/^edit_scheduled_\d+$/, async ({ ack, body, client, action }) => {
    await ack();
    // TODO: Implement in Phase 5
    console.log('Edit scheduled action triggered');
  });

  // "Delete" button for scheduled message
  app.action(/^delete_scheduled_\d+$/, async ({ ack, body, client, action }) => {
    await ack();
    // TODO: Implement in Phase 5
    console.log('Delete scheduled action triggered');
  });

  // Overflow menu for scheduled message (Edit/Delete)
  app.action(/^scheduled_overflow_\d+$/, async ({ ack, body, client, action }) => {
    await ack();
    // TODO: Implement in Phase 5
    console.log('Scheduled overflow action triggered');
  });
}
