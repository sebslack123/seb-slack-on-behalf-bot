/**
 * Seed script to add the first administrator
 * Run with: npx ts-node --esm scripts/seed-admin.ts <user_id> <team_id>
 *
 * Or after building: node dist/scripts/seed-admin.js <user_id> <team_id>
 */

import { initDatabase, execute, queryOne, saveDatabase } from '../src/database/index.js';
import { initEncryption } from '../src/services/encryption.js';
import { config } from '../src/config/index.js';

async function seedAdmin() {
  const userId = process.argv[2];
  const teamId = process.argv[3];

  if (!userId || !teamId) {
    console.log('Usage: npx ts-node --esm scripts/seed-admin.ts <user_id> <team_id>');
    console.log('');
    console.log('To find your user ID and team ID:');
    console.log('1. Open Slack');
    console.log('2. Click on your profile picture -> Profile');
    console.log('3. Click the "..." menu -> Copy member ID (this is your user_id)');
    console.log('4. For team_id, go to your workspace settings or check the URL');
    console.log('   Format: https://app.slack.com/client/T12345678/... (T12345678 is team_id)');
    process.exit(1);
  }

  console.log('Initializing...');
  initEncryption(config.encryption.key);
  await initDatabase();

  // Check if admin already exists
  const existing = queryOne<{ id: number }>(
    'SELECT id FROM administrators WHERE slack_user_id = ? AND slack_team_id = ?',
    [userId, teamId]
  );

  if (existing) {
    console.log(`User ${userId} is already an administrator for team ${teamId}`);
    process.exit(0);
  }

  // Add admin
  const now = Math.floor(Date.now() / 1000);
  execute(
    `INSERT INTO administrators (slack_user_id, slack_team_id, granted_by, granted_at)
     VALUES (?, ?, ?, ?)`,
    [userId, teamId, 'SYSTEM', now]
  );
  saveDatabase();

  console.log(`Successfully added ${userId} as administrator for team ${teamId}`);
}

seedAdmin().catch(console.error);
