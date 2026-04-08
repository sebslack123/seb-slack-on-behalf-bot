import pkg from '@slack/bolt';
const { App, LogLevel } = pkg;
import express from 'express';
import { config } from './config/index.js';
import { initDatabase } from './database/index.js';
import { initEncryption, getEncryption } from './services/encryption.js';
import { rateLimiter } from './services/rate-limiter.js';
import { usersRepository } from './database/repositories/users.js';

// Import listeners
import { registerCommands } from './listeners/commands/obo.js';
import { registerHelloCommand } from './listeners/commands/hello.js';
import { registerShortcuts } from './listeners/shortcuts/message-actions.js';
import { registerGlobalShortcut } from './listeners/shortcuts/global.js';
import { registerViewSubmissions } from './listeners/views/composer-modal.js';
import { registerActions } from './listeners/actions/post-actions.js';
import { registerApprovalActions } from './listeners/actions/approval-actions.js';
import { registerAdminActions } from './listeners/actions/admin-actions.js';
import { registerScheduledActions } from './listeners/actions/scheduled-actions.js';
import { registerEvents } from './listeners/events/app-home-opened.js';

async function main() {
  console.log('Initializing On Behalf Bot...');

  // Initialize encryption first
  initEncryption(config.encryption.key);
  console.log('Encryption service initialized');

  // Initialize database (async for sql.js)
  await initDatabase();
  console.log('Database initialized');

  // Create Slack app with Socket Mode
  const app = new App({
    token: config.slack.botToken,
    appToken: config.slack.appToken,
    socketMode: true,
    logLevel: LogLevel.INFO,
  });

  // Register all listeners
  registerCommands(app);
  registerHelloCommand(app);
  registerShortcuts(app);
  registerGlobalShortcut(app);
  registerViewSubmissions(app);
  registerActions(app);
  registerApprovalActions(app);
  registerAdminActions(app);
  registerScheduledActions(app);
  registerEvents(app);

  // Start the app
  try {
    await app.start();
    console.log('On Behalf Bot is running!');

    // Set up periodic rate limit cleanup (every 2 minutes)
    setInterval(() => {
      rateLimiter.cleanup();
    }, 2 * 60 * 1000);
    console.log('Rate limiter cleanup scheduled');

    // Start Express server for OAuth
    startOAuthServer();
  } catch (error) {
    console.error('Failed to start On Behalf Bot:', error);
    process.exit(1);
  }
}

/**
 * Start Express server for OAuth authorization flow
 */
function startOAuthServer() {
  const server = express();
  const port = config.server.port;

  // OAuth install page - users visit this to authorize
  server.get('/slack/install', (req, res) => {
    const scopes = 'chat:write,files:write,channels:join';
    const clientId = config.slack.clientId;
    const redirectUri = `${getBaseUrl(req)}/slack/oauth_redirect`;

    const authUrl = `https://slack.com/oauth/v2/authorize?client_id=${clientId}&user_scope=${scopes}&redirect_uri=${encodeURIComponent(redirectUri)}`;

    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Authorize On Behalf Bot</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; background: #f4f4f4; }
            .container { text-align: center; padding: 40px; background: white; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
            h1 { color: #333; margin-bottom: 20px; }
            p { color: #666; margin-bottom: 30px; }
            .btn { display: inline-block; padding: 12px 24px; background: #4A154B; color: white; text-decoration: none; border-radius: 4px; font-weight: bold; }
            .btn:hover { background: #611f69; }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>Authorize On Behalf Bot</h1>
            <p>Click below to allow the bot to post messages on your behalf.</p>
            <a href="${authUrl}" class="btn">Authorize with Slack</a>
          </div>
        </body>
      </html>
    `);
  });

  // OAuth callback - handles the redirect from Slack
  server.get('/slack/oauth_redirect', async (req, res) => {
    const code = req.query.code as string;
    const error = req.query.error as string;

    if (error) {
      res.send(`<html><body><h1>Authorization Failed</h1><p>${error}</p></body></html>`);
      return;
    }

    if (!code) {
      res.send('<html><body><h1>Authorization Failed</h1><p>No code received</p></body></html>');
      return;
    }

    try {
      // Exchange code for token
      const response = await fetch('https://slack.com/api/oauth.v2.access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: config.slack.clientId,
          client_secret: config.slack.clientSecret,
          code: code,
          redirect_uri: `${getBaseUrl(req)}/slack/oauth_redirect`,
        }),
      });

      const data = await response.json() as any;

      if (!data.ok) {
        console.error('OAuth error:', data.error);
        res.send(`<html><body><h1>Authorization Failed</h1><p>${data.error}</p></body></html>`);
        return;
      }

      // Store user token if present
      if (data.authed_user?.access_token) {
        const encryption = getEncryption();
        const { encrypted: accessToken, iv: tokenIv } = encryption.encrypt(data.authed_user.access_token);

        const now = Math.floor(Date.now() / 1000);

        // Store in users table
        usersRepository.upsert({
          slack_user_id: data.authed_user.id,
          slack_team_id: data.team.id,
          display_name: undefined,
          access_token: accessToken,
          token_iv: tokenIv,
          refresh_token: undefined,
          refresh_token_iv: undefined,
          token_expires_at: data.authed_user.expires_in ? now + data.authed_user.expires_in : undefined,
        });

        console.log(`User ${data.authed_user.id} authorized for team ${data.team.id}`);

        res.send(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Authorization Successful</title>
              <style>
                body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; background: #f4f4f4; }
                .container { text-align: center; padding: 40px; background: white; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
                h1 { color: #2eb67d; margin-bottom: 20px; }
                p { color: #666; }
              </style>
            </head>
            <body>
              <div class="container">
                <h1>Authorization Successful!</h1>
                <p>You can now close this window.</p>
                <p>Others can now post messages on your behalf using the On Behalf Bot.</p>
              </div>
            </body>
          </html>
        `);
      } else {
        res.send('<html><body><h1>Authorization Failed</h1><p>No user token received</p></body></html>');
      }
    } catch (err) {
      console.error('OAuth callback error:', err);
      res.send(`<html><body><h1>Authorization Failed</h1><p>Server error</p></body></html>`);
    }
  });

  server.listen(port, () => {
    console.log(`OAuth server running on port ${port}`);
    console.log(`Users can authorize at: http://localhost:${port}/slack/install`);
  });
}

function getBaseUrl(req: express.Request): string {
  // Use configured BASE_URL if set
  if (config.server.baseUrl) {
    return config.server.baseUrl;
  }
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${config.server.port}`;
  return `${protocol}://${host}`;
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
