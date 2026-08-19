import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

// ─── Tasks ───────────────────────────────────────────────────────────────────

export const tasks = sqliteTable("tasks", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  notes: text("notes"),
  lane: text("lane", { enum: ["work", "daily", "study"] }),
  projectId: text("project_id").references(() => projects.id, {
    onDelete: "set null",
  }),
  status: text("status", {
    enum: ["todo", "in_progress", "blocked", "done", "failed"],
  })
    .notNull()
    .default("todo"),
  priority: text("priority", { enum: ["high", "medium", "low"] }).default("medium"),
  subtasks: text("subtasks").default("[]"), // JSON array string of Subtask items
  dueAt: text("due_at"), // ISO 8601 datetime string
  remindAt: text("remind_at"), // ISO 8601 datetime string
  recurrenceRule: text("recurrence_rule"), // "daily" | "weekdays" | "weekly" | "monthly" | null
  githubRepo: text("github_repo"), // e.g. "Mandarcoder/mytrack"
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  completedAt: text("completed_at"),
});

export interface SubtaskItem {
  id: string;
  title: string;
  completed: boolean;
}

// ─── Projects ────────────────────────────────────────────────────────────────

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  lane: text("lane", { enum: ["work", "study"] }).notNull(),
  color: text("color"), // hex override, nullable
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
});

// ─── Study Sessions ─────────────────────────────────────────────────────────

export const studySessions = sqliteTable("study_sessions", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  startedAt: text("started_at").notNull(),
  endedAt: text("ended_at"),
  durationMinutes: integer("duration_minutes").notNull().default(0),
});

// ─── Daily Check-Ins ─────────────────────────────────────────────────────────

export const dailyCheckIns = sqliteTable("daily_check_ins", {
  date: text("date").primaryKey(), // "YYYY-MM-DD"
  lanesTouched: text("lanes_touched").notNull().default("[]"), // JSON array of lane strings
});

// ─── Type exports ────────────────────────────────────────────────────────────

export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type StudySession = typeof studySessions.$inferSelect;
export type NewStudySession = typeof studySessions.$inferInsert;
export type DailyCheckIn = typeof dailyCheckIns.$inferSelect;
export type NewDailyCheckIn = typeof dailyCheckIns.$inferInsert;
