import 'dotenv/config';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optionalEnv(name: string, defaultValue: string): string {
  return process.env[name] || defaultValue;
}

export const config = {
  slack: {
    botToken: requireEnv('SLACK_BOT_TOKEN'),
    appToken: requireEnv('SLACK_APP_TOKEN'),
    signingSecret: requireEnv('SLACK_SIGNING_SECRET'),
    clientId: requireEnv('SLACK_CLIENT_ID'),
    clientSecret: requireEnv('SLACK_CLIENT_SECRET'),
  },
  encryption: {
    key: requireEnv('ENCRYPTION_KEY'),
  },
  server: {
    port: parseInt(optionalEnv('PORT', '3000'), 10),
    baseUrl: optionalEnv('BASE_URL', ''), // Set this to your public URL (e.g., https://your-domain.com)
  },
  database: {
    path: optionalEnv('DATABASE_PATH', './data/obo.db'),
  },
} as const;

export type Config = typeof config;
