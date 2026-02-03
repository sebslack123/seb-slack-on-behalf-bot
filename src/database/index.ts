/**
 * Database Module
 *
 * Uses sql.js (SQLite compiled to WebAssembly) for persistent data storage.
 * The database is loaded into memory on startup and persisted to disk after each write.
 *
 * Note: sql.js's last_insert_rowid() resets after database export, so INSERT operations
 * capture the ID immediately before calling saveDatabase().
 */
import initSqlJs, { Database as SqlJsDatabase, SqlValue } from 'sql.js';
import path from 'path';
import fs from 'fs';
import { config } from '../config/index.js';

let db: SqlJsDatabase | null = null;
let dbPath: string = '';

export async function initDatabase(): Promise<SqlJsDatabase> {
  if (db) {
    return db;
  }

  // Initialize sql.js
  const SQL = await initSqlJs();

  // Ensure the data directory exists
  dbPath = config.database.path;
  const dbDir = path.dirname(dbPath);

  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  // Load existing database or create new one
  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
    console.log(`Database loaded from ${dbPath}`);
  } else {
    db = new SQL.Database();
    console.log(`New database created at ${dbPath}`);
  }

  // Enable foreign keys
  db.run('PRAGMA foreign_keys = ON');

  // Run migrations
  runMigrations(db);

  // Save the database after migrations
  saveDatabase();

  return db;
}

function runMigrations(database: SqlJsDatabase): void {
  // Check if schema_migrations table exists
  const result = database.exec(`
    SELECT name FROM sqlite_master
    WHERE type='table' AND name='schema_migrations'
  `);

  const tableExists = result.length > 0 && result[0].values.length > 0;

  if (!tableExists) {
    // Run initial migration
    console.log('Running migration 001_initial...');
    runInitialMigration(database);
    console.log('Migration 001_initial complete');
    return;
  }

  // Check current version
  const versionResult = database.exec(`
    SELECT MAX(version) as version FROM schema_migrations
  `);

  const version = versionResult.length > 0 && versionResult[0].values.length > 0
    ? (versionResult[0].values[0][0] as number ?? 0)
    : 0;

  // Run pending migrations
  if (version < 1) {
    console.log('Running migration 001_initial...');
    runInitialMigration(database);
    console.log('Migration 001_initial complete');
  }
}

function runInitialMigration(database: SqlJsDatabase): void {
  // Users table
  database.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slack_user_id TEXT NOT NULL,
      slack_team_id TEXT NOT NULL,
      display_name TEXT,
      access_token TEXT NOT NULL,
      token_iv TEXT NOT NULL,
      refresh_token TEXT,
      refresh_token_iv TEXT,
      token_expires_at INTEGER,
      authorized_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      UNIQUE(slack_user_id, slack_team_id)
    )
  `);

  // User rules
  database.run(`
    CREATE TABLE IF NOT EXISTS user_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slack_team_id TEXT NOT NULL,
      authorized_user_id TEXT NOT NULL,
      target_user_id TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      UNIQUE(slack_team_id, authorized_user_id, target_user_id)
    )
  `);

  // Groups
  database.run(`
    CREATE TABLE IF NOT EXISTS groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slack_team_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      UNIQUE(slack_team_id, name)
    )
  `);

  // Group rules
  database.run(`
    CREATE TABLE IF NOT EXISTS group_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slack_team_id TEXT NOT NULL,
      group_id INTEGER NOT NULL,
      authorized_user_id TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE,
      UNIQUE(slack_team_id, group_id, authorized_user_id)
    )
  `);

  // Administrators
  database.run(`
    CREATE TABLE IF NOT EXISTS administrators (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slack_user_id TEXT NOT NULL,
      slack_team_id TEXT NOT NULL,
      granted_by TEXT NOT NULL,
      granted_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      UNIQUE(slack_user_id, slack_team_id)
    )
  `);

  // Posts
  database.run(`
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slack_team_id TEXT NOT NULL,
      posted_as_user_id TEXT,
      posted_as_group_id INTEGER,
      posted_by_user_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      thread_ts TEXT,
      message_ts TEXT,
      scheduled_message_id TEXT,
      scheduled_ts INTEGER,
      message_text TEXT NOT NULL,
      overflow_text TEXT,
      attachments TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      approval_id INTEGER,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      posted_at INTEGER,
      FOREIGN KEY (posted_as_group_id) REFERENCES groups(id)
    )
  `);

  // Approvals
  database.run(`
    CREATE TABLE IF NOT EXISTS approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      approver_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      decision_message_ts TEXT,
      approved_at INTEGER,
      rejected_at INTEGER,
      rejection_reason TEXT,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    )
  `);

  // Activity logs
  database.run(`
    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slack_team_id TEXT NOT NULL,
      actor_user_id TEXT NOT NULL,
      action_type TEXT NOT NULL,
      target_type TEXT,
      target_id INTEGER,
      details TEXT,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
    )
  `);

  // Installations
  database.run(`
    CREATE TABLE IF NOT EXISTS installations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slack_team_id TEXT NOT NULL UNIQUE,
      slack_team_name TEXT,
      bot_token TEXT NOT NULL,
      bot_token_iv TEXT NOT NULL,
      bot_user_id TEXT NOT NULL,
      installed_by TEXT NOT NULL,
      installed_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
    )
  `);

  // Rate limits
  database.run(`
    CREATE TABLE IF NOT EXISTS rate_limits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slack_user_id TEXT NOT NULL,
      slack_team_id TEXT NOT NULL,
      window_start INTEGER NOT NULL,
      request_count INTEGER NOT NULL DEFAULT 1,
      UNIQUE(slack_user_id, slack_team_id, window_start)
    )
  `);

  // Indexes
  database.run('CREATE INDEX IF NOT EXISTS idx_users_slack_id ON users(slack_user_id, slack_team_id)');
  database.run('CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status, slack_team_id)');
  database.run('CREATE INDEX IF NOT EXISTS idx_posts_posted_by ON posts(posted_by_user_id, slack_team_id)');
  database.run('CREATE INDEX IF NOT EXISTS idx_posts_posted_as ON posts(posted_as_user_id, slack_team_id)');
  database.run('CREATE INDEX IF NOT EXISTS idx_activity_logs_time ON activity_logs(slack_team_id, created_at)');
  database.run('CREATE INDEX IF NOT EXISTS idx_user_rules_auth ON user_rules(authorized_user_id, slack_team_id)');
  database.run('CREATE INDEX IF NOT EXISTS idx_user_rules_target ON user_rules(target_user_id, slack_team_id)');
  database.run('CREATE INDEX IF NOT EXISTS idx_group_rules_auth ON group_rules(authorized_user_id, slack_team_id)');
  database.run('CREATE INDEX IF NOT EXISTS idx_approvals_status ON approvals(status, approver_id)');
  database.run('CREATE INDEX IF NOT EXISTS idx_rate_limits_lookup ON rate_limits(slack_user_id, slack_team_id, window_start)');

  // Schema version tracking
  database.run(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
    )
  `);

  // Mark migration as applied
  database.run('INSERT OR IGNORE INTO schema_migrations (version) VALUES (1)');
}

export function getDatabase(): SqlJsDatabase {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase first.');
  }
  return db;
}

export function saveDatabase(): void {
  if (db && dbPath) {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
  }
}

export function closeDatabase(): void {
  if (db) {
    saveDatabase();
    db.close();
    db = null;
    console.log('Database connection closed');
  }
}

// Helper function to run a query and get results as objects
export function queryAll<T>(sql: string, params: SqlValue[] = []): T[] {
  const database = getDatabase();
  const stmt = database.prepare(sql);
  if (params.length > 0) {
    stmt.bind(params);
  }

  const results: T[] = [];
  while (stmt.step()) {
    const row = stmt.getAsObject() as T;
    results.push(row);
  }
  stmt.free();
  return results;
}

// Helper function to run a query and get a single result
export function queryOne<T>(sql: string, params: SqlValue[] = []): T | null {
  const results = queryAll<T>(sql, params);
  return results.length > 0 ? results[0] : null;
}

// Helper function to run an insert/update/delete
export function execute(sql: string, params: SqlValue[] = []): number {
  const database = getDatabase();
  try {
    database.run(sql, params);
    // Get last_insert_rowid BEFORE saveDatabase() resets it
    let lastId = 0;
    if (sql.trim().toUpperCase().startsWith('INSERT')) {
      const idResult = database.exec('SELECT last_insert_rowid() as id');
      if (idResult.length > 0 && idResult[0].values.length > 0) {
        lastId = idResult[0].values[0][0] as number;
      }
    }
    saveDatabase();
    return lastId;
  } catch (error) {
    console.error('Database execute error:', error);
    throw error;
  }
}

// Helper function to get the last inserted row ID
export function getLastInsertId(): number {
  const database = getDatabase();
  const result = database.exec('SELECT last_insert_rowid() as id');
  if (result.length > 0 && result[0].values.length > 0) {
    return result[0].values[0][0] as number;
  }
  return 0;
}

// Graceful shutdown
process.on('SIGINT', () => {
  closeDatabase();
  process.exit(0);
});

process.on('SIGTERM', () => {
  closeDatabase();
  process.exit(0);
});
