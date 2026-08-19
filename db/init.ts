import { db } from "./client";
import { sql } from "drizzle-orm";

/**
 * Initialize the database with all required tables & migrations.
 */
export async function initDatabase() {
  // Tasks table
  await db.run(sql`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      notes TEXT,
      lane TEXT CHECK(lane IN ('work', 'daily', 'study')),
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo', 'in_progress', 'blocked', 'done', 'failed')),
      priority TEXT DEFAULT 'medium' CHECK(priority IN ('high', 'medium', 'low')),
      subtasks TEXT DEFAULT '[]',
      due_at TEXT,
      remind_at TEXT,
      recurrence_rule TEXT,
      github_repo TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      completed_at TEXT
    );
  `);

  // Migration for existing tables: add columns if missing
  try {
    await db.run(sql`ALTER TABLE tasks ADD COLUMN priority TEXT DEFAULT 'medium';`);
  } catch (e) {
    // Column already exists
  }
  try {
    await db.run(sql`ALTER TABLE tasks ADD COLUMN subtasks TEXT DEFAULT '[]';`);
  } catch (e) {
    // Column already exists
  }
  try {
    await db.run(sql`ALTER TABLE tasks ADD COLUMN github_repo TEXT;`);
  } catch (e) {
    // Column already exists
  }

  // Projects table
  await db.run(sql`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      lane TEXT NOT NULL CHECK(lane IN ('work', 'study')),
      color TEXT,
      archived INTEGER NOT NULL DEFAULT 0
    );
  `);

  // Study sessions table
  await db.run(sql`
    CREATE TABLE IF NOT EXISTS study_sessions (
      id TEXT PRIMARY KEY NOT NULL,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      duration_minutes INTEGER NOT NULL DEFAULT 0
    );
  `);

  // Daily check-ins table
  await db.run(sql`
    CREATE TABLE IF NOT EXISTS daily_check_ins (
      date TEXT PRIMARY KEY NOT NULL,
      lanes_touched TEXT NOT NULL DEFAULT '[]'
    );
  `);

  console.log("✅ Database initialized");
}
