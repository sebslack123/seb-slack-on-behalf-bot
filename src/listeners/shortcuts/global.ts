import type { App } from '@slack/bolt';
import { getAllAuthorizedTargets } from '../../database/repositories/rules.js';
import { administratorsRepository } from '../../database/repositories/administrators.js';
import { buildComposerModal, buildNoPermissionsModal } from '../../blocks/modals/composer.js';
import type { AuthorizedTarget } from '../../types/index.js';

export function registerGlobalShortcut(app: App): void {
  // Global shortcut - "Post on Behalf"
  app.shortcut('global_obo_shortcut', async ({ shortcut, ack, client }) => {
    await ack();

    const userId = shortcut.user.id;
    const teamId = shortcut.team?.id ?? '';

    try {
      // Check if user is admin - admins can post as any user
      const isAdmin = administratorsRepository.isAdmin(userId, teamId);

      let enrichedTargets: AuthorizedTarget[];

      if (isAdmin) {
        // Admins can post as any user in the workspace
        enrichedTargets = await getAllWorkspaceUsers(client);
      } else {
        // Get authorized targets for this user
        const authorizedTargets = getAllAuthorizedTargets(userId, teamId);
        // Enrich with display names from Slack
        enrichedTargets = await enrichTargetsWithNames(client, authorizedTargets);
      }

      if (enrichedTargets.length === 0) {
        // No permissions - show error modal
        await client.views.open({
          trigger_id: shortcut.trigger_id,
          view: buildNoPermissionsModal(),
        });
        return;
      }

      // Build and open the composer modal
      const modal = buildComposerModal({
        authorizedTargets: enrichedTargets,
        mode: 'post',
      });

      await client.views.open({
        trigger_id: shortcut.trigger_id,
        view: modal,
      });
    } catch (error) {
      console.error('Error opening global shortcut modal:', error);
    }
  });
}

/**
 * Get all workspace users for admin access
 */
async function getAllWorkspaceUsers(client: any): Promise<AuthorizedTarget[]> {
  const targets: AuthorizedTarget[] = [];
  let cursor: string | undefined;

  do {
    const result = await client.users.list({ cursor, limit: 200 });
    if (result.ok && result.members) {
      for (const member of result.members) {
        // Skip bots, deleted users, and restricted users
        if (member.is_bot || member.deleted || member.is_restricted || member.is_ultra_restricted) {
          continue;
        }
        targets.push({
          type: 'user',
          id: member.id,
          name: member.name || member.id,
          displayName: member.real_name || member.name || member.id,
        });
      }
    }
    cursor = result.response_metadata?.next_cursor;
  } while (cursor);

  // Sort by display name
  targets.sort((a, b) => (a.displayName || a.name).localeCompare(b.displayName || b.name));

  return targets;
}

/**
 * Enrich authorized targets with display names from Slack API
 */
async function enrichTargetsWithNames(
  client: any,
  targets: AuthorizedTarget[]
): Promise<AuthorizedTarget[]> {
  const enriched: AuthorizedTarget[] = [];

  for (const target of targets) {
    if (target.type === 'user') {
      try {
        const userInfo = await client.users.info({ user: target.id });
        if (userInfo.ok && userInfo.user) {
          enriched.push({
            ...target,
            displayName: userInfo.user.real_name || userInfo.user.name || target.id,
            name: userInfo.user.name || target.id,
          });
        } else {
          enriched.push(target);
        }
      } catch (error) {
        console.error(`Error fetching user info for ${target.id}:`, error);
        enriched.push(target);
      }
    } else {
      // Groups already have names
      enriched.push(target);
    }
  }

  return enriched;
}
