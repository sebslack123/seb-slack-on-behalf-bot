import type {
  Installation,
  InstallationQuery,
  InstallationStore,
} from '@slack/bolt';
import { getEncryption } from '../services/encryption.js';
import { queryOne, execute } from '../database/index.js';
import { usersRepository } from '../database/repositories/users.js';
import { administratorsRepository } from '../database/repositories/administrators.js';
import type { Installation as DbInstallation } from '../types/index.js';

export class CustomInstallationStore implements InstallationStore {
  /**
   * Store an installation (bot or user)
   */
  async storeInstallation(installation: Installation): Promise<void> {
    const encryption = getEncryption();

    // Handle bot installation
    if (installation.bot) {
      const { encrypted, iv } = encryption.encrypt(installation.bot.token);

      const teamId = installation.team?.id ?? installation.enterprise?.id ?? '';
      const teamName = installation.team?.name ?? installation.enterprise?.name ?? '';
      const installedBy = installation.user.id;

      // Check if this is a new installation
      const existing = queryOne<DbInstallation>(
        'SELECT * FROM installations WHERE slack_team_id = ?',
        [teamId]
      );

      if (existing) {
        // Update existing installation
        const now = Math.floor(Date.now() / 1000);
        execute(
          `UPDATE installations SET
            slack_team_name = ?,
            bot_token = ?,
            bot_token_iv = ?,
            bot_user_id = ?,
            updated_at = ?
           WHERE slack_team_id = ?`,
          [teamName, encrypted, iv, installation.bot.userId, now, teamId]
        );
      } else {
        // Create new installation
        execute(
          `INSERT INTO installations (
            slack_team_id, slack_team_name, bot_token, bot_token_iv,
            bot_user_id, installed_by
          ) VALUES (?, ?, ?, ?, ?, ?)`,
          [teamId, teamName, encrypted, iv, installation.bot.userId, installedBy]
        );

        // Make the first installer an admin
        const adminCount = administratorsRepository.countByTeam(teamId);
        if (adminCount === 0) {
          administratorsRepository.create({
            slack_user_id: installedBy,
            slack_team_id: teamId,
            granted_by: 'system',
          });
          console.log(`First installer ${installedBy} made admin for team ${teamId}`);
        }
      }
    }

    // Handle user token installation
    if (installation.user.token) {
      const { encrypted, iv } = encryption.encrypt(installation.user.token);
      const teamId = installation.team?.id ?? installation.enterprise?.id ?? '';

      // Get refresh token if available
      let refreshEncrypted: string | undefined;
      let refreshIv: string | undefined;
      if ('refreshToken' in installation.user && installation.user.refreshToken) {
        const refreshResult = encryption.encrypt(installation.user.refreshToken as string);
        refreshEncrypted = refreshResult.encrypted;
        refreshIv = refreshResult.iv;
      }

      // Get token expiration if available
      let expiresAt: number | undefined;
      if ('expiresAt' in installation.user && installation.user.expiresAt) {
        expiresAt = installation.user.expiresAt as number;
      }

      // Store user token
      usersRepository.upsert({
        slack_user_id: installation.user.id,
        slack_team_id: teamId,
        access_token: encrypted,
        token_iv: iv,
        refresh_token: refreshEncrypted,
        refresh_token_iv: refreshIv,
        token_expires_at: expiresAt,
      });

      console.log(`User ${installation.user.id} authorized for team ${teamId}`);
    }
  }

  /**
   * Fetch an installation
   */
  async fetchInstallation(
    query: InstallationQuery<boolean>
  ): Promise<Installation> {
    const encryption = getEncryption();

    const teamId = query.teamId ?? query.enterpriseId ?? '';

    // Fetch bot installation
    const botInstallation = queryOne<DbInstallation>(
      'SELECT * FROM installations WHERE slack_team_id = ?',
      [teamId]
    );

    if (!botInstallation) {
      throw new Error(`Installation not found for team ${teamId}`);
    }

    // Decrypt bot token
    const botToken = encryption.decrypt(
      botInstallation.bot_token,
      botInstallation.bot_token_iv
    );

    const installation: Installation = {
      team: {
        id: botInstallation.slack_team_id,
        name: botInstallation.slack_team_name ?? '',
      },
      enterprise: undefined,
      bot: {
        token: botToken,
        userId: botInstallation.bot_user_id,
        scopes: ['chat:write', 'commands', 'users:read'], // These are the scopes we requested
        id: botInstallation.bot_user_id,
      },
      user: {
        id: botInstallation.installed_by,
        token: undefined,
        scopes: undefined,
      },
    };

    // If user token is requested
    if (query.userId) {
      const userRecord = usersRepository.findBySlackId(query.userId, teamId);
      if (userRecord) {
        const userToken = encryption.decrypt(
          userRecord.access_token,
          userRecord.token_iv
        );
        installation.user = {
          id: userRecord.slack_user_id,
          token: userToken,
          scopes: ['chat:write', 'files:write'],
        };
      }
    }

    return installation;
  }

  /**
   * Delete an installation
   */
  async deleteInstallation(query: InstallationQuery<boolean>): Promise<void> {
    const teamId = query.teamId ?? query.enterpriseId ?? '';

    if (query.userId) {
      // Delete user token only
      usersRepository.deleteBySlackId(query.userId, teamId);
    } else {
      // Delete entire installation
      execute('DELETE FROM installations WHERE slack_team_id = ?', [teamId]);
    }
  }
}
