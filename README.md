# On Behalf Bot

A Slack app that allows authorized users (executive assistants, communications teams) to post messages on behalf of executives and leaders.

## Features

- **Post as User**: Post messages appearing as a specific leader
- **Post as Group**: Post as a named group (e.g., "Board of Directors")
- **Scheduled Posting**: Schedule messages up to 120 days in advance
- **Approval Workflow**: Request approval from leaders before posting
- **Thread Replies**: Reply in threads as leaders
- **File Attachments**: Attach files to messages
- **Admin Dashboard**: Manage rules, view scheduled messages, export logs
- **Full Audit Trail**: Track all activity for compliance

## Setup

### Prerequisites

- Node.js v20 or later
- A Slack workspace where you have admin access

### 1. Create a Slack App

1. Go to [api.slack.com/apps](https://api.slack.com/apps)
2. Click "Create New App"
3. Choose "From a manifest"
4. Select your workspace
5. Copy the contents of `manifest.yaml` and paste it
6. Click "Create"

### 2. Configure the App

After creating the app:

1. Go to **Basic Information** and note down:
   - Signing Secret

2. Go to **OAuth & Permissions**:
   - Install the app to your workspace
   - Note down the **Bot User OAuth Token** (starts with `xoxb-`)

3. Go to **App-Level Tokens**:
   - Click "Generate Token and Scopes"
   - Name it "socket-mode"
   - Add the scope `connections:write`
   - Note down the **App-Level Token** (starts with `xapp-`)

4. Go to **Basic Information** and note down:
   - Client ID
   - Client Secret

### 3. Configure Environment

1. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```

2. Edit `.env` with your values:
   ```bash
   SLACK_BOT_TOKEN=xoxb-your-bot-token
   SLACK_APP_TOKEN=xapp-your-app-token
   SLACK_SIGNING_SECRET=your-signing-secret
   SLACK_CLIENT_ID=your-client-id
   SLACK_CLIENT_SECRET=your-client-secret
   ENCRYPTION_KEY=your-32-char-secret-key-here-change-me!!
   ```

   **Important**: Generate a secure encryption key (at least 32 characters) for storing OAuth tokens.

### 4. Install Dependencies

```bash
npm install
```

### 5. Run the Bot

```bash
npm run dev
```

You should see:
```
Initializing On Behalf Bot...
Encryption service initialized
Database initialized at ./data/obo.db
On Behalf Bot is running!
```

## Usage

### For Users

1. Type `/obo` in any Slack channel to open the composer
2. Or use the message shortcut: click the three dots on any message and select "On Behalf Bot"

### For Admins

1. Open the On Behalf Bot app in Slack (click on the app name in the sidebar)
2. Go to the Home tab to access admin features:
   - **User Rules**: Define who can post as whom
   - **Group Rules**: Create groups and assign posters
   - **Scheduled Messages**: View and manage scheduled posts
   - **Export**: Download activity logs and configuration

### First-Time Setup

1. The first person to install the app becomes an admin
2. Admins must create "User Rules" to allow assistants to post on behalf of leaders
3. Leaders must authorize the app (so their token can be used for posting)

## Commands

- `/obo` - Open the message composer
- `/obo help` - Show help message
- `/obo edit` - Edit an existing OBO post
- `/obo export` - Export your activity log

## Development

```bash
# Run in development mode with hot reload
npm run dev

# Build for production
npm run build

# Run production build
npm start

# Run tests
npm test
```

## Database

The app uses SQLite for data storage. The database file is stored at `./data/obo.db`.

**Tables:**
- `users` - OAuth tokens (encrypted)
- `user_rules` - Who can post as whom
- `groups` - Named groups
- `group_rules` - Who can post as groups
- `administrators` - App admins
- `posts` - All messages
- `approvals` - Approval workflow
- `activity_logs` - Audit trail
- `installations` - Bot installation data

## Security

- All OAuth tokens are encrypted with AES-256-CBC
- Each token uses a unique random IV
- Rate limiting: 10 posts per user per minute
- Full audit trail of all actions

## License

MIT
