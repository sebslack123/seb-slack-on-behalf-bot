/**
 * Token Manager
 *
 * Manages OAuth user tokens for the On Behalf Bot. When users authorize the app,
 * their tokens are encrypted and stored in the database. This allows the bot to
 * post messages as those users (with their permission).
 *
 * All tokens are encrypted at rest using AES-256-CBC encryption.
 */
import { getEncryption } from './encryption.js';
import { usersRepository } from '../database/repositories/users.js';

export interface StoredToken {
  userId: string;
  teamId: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
}

export const tokenManager = {
  /**
   * Store an encrypted user token
   */
  storeUserToken(
    slackUserId: string,
    slackTeamId: string,
    accessToken: string,
    displayName?: string,
    refreshToken?: string,
    expiresAt?: number
  ): void {
    const encryption = getEncryption();

    // Encrypt the access token
    const { encrypted: encryptedToken, iv: tokenIv } = encryption.encrypt(accessToken);

    // Encrypt refresh token if provided
    let encryptedRefresh: string | undefined;
    let refreshIv: string | undefined;
    if (refreshToken) {
      const result = encryption.encrypt(refreshToken);
      encryptedRefresh = result.encrypted;
      refreshIv = result.iv;
    }

    // Store in database
    usersRepository.upsert({
      slack_user_id: slackUserId,
      slack_team_id: slackTeamId,
      display_name: displayName,
      access_token: encryptedToken,
      token_iv: tokenIv,
      refresh_token: encryptedRefresh,
      refresh_token_iv: refreshIv,
      token_expires_at: expiresAt,
    });
  },

  /**
   * Retrieve and decrypt a user token
   */
  getUserToken(slackUserId: string, slackTeamId: string): string | null {
    const user = usersRepository.findBySlackId(slackUserId, slackTeamId);
    if (!user) return null;

    const encryption = getEncryption();
    try {
      return encryption.decrypt(user.access_token, user.token_iv);
    } catch (error) {
      console.error('Failed to decrypt user token:', error);
      return null;
    }
  },

  /**
   * Retrieve full token info (decrypted)
   */
  getFullTokenInfo(slackUserId: string, slackTeamId: string): StoredToken | null {
    const user = usersRepository.findBySlackId(slackUserId, slackTeamId);
    if (!user) return null;

    const encryption = getEncryption();

    try {
      const accessToken = encryption.decrypt(user.access_token, user.token_iv);

      let refreshToken: string | undefined;
      if (user.refresh_token && user.refresh_token_iv) {
        refreshToken = encryption.decrypt(user.refresh_token, user.refresh_token_iv);
      }

      return {
        userId: user.slack_user_id,
        teamId: user.slack_team_id,
        accessToken,
        refreshToken,
        expiresAt: user.token_expires_at ?? undefined,
      };
    } catch (error) {
      console.error('Failed to decrypt token info:', error);
      return null;
    }
  },

  /**
   * Check if a user has a valid token stored
   */
  hasToken(slackUserId: string, slackTeamId: string): boolean {
    return usersRepository.isAuthorized(slackUserId, slackTeamId);
  },

  /**
   * Check if a token is expired
   */
  isTokenExpired(slackUserId: string, slackTeamId: string): boolean {
    const user = usersRepository.findBySlackId(slackUserId, slackTeamId);
    if (!user) return true;

    // If no expiration time, assume not expired
    if (!user.token_expires_at) return false;

    const now = Math.floor(Date.now() / 1000);
    // Consider expired if less than 5 minutes remaining
    return user.token_expires_at < now + 300;
  },

  /**
   * Remove a user's token
   */
  removeToken(slackUserId: string, slackTeamId: string): boolean {
    return usersRepository.deleteBySlackId(slackUserId, slackTeamId);
  },

  /**
   * Get all users with tokens for a team
   */
  getAuthorizedUsers(slackTeamId: string): Array<{ userId: string; displayName: string | null }> {
    const users = usersRepository.findByTeam(slackTeamId);
    return users.map(u => ({
      userId: u.slack_user_id,
      displayName: u.display_name,
    }));
  },
};
