// ─── Subtask Item ────────────────────────────────────────────────────────────

export interface SubtaskItem {
  id: string;
  title: string;
  completed: boolean;
}

// ─── Tasks ───────────────────────────────────────────────────────────────────

export interface Task {
  id: string;
  title: string;
  notes: string | null;
  lane: "work" | "daily" | "study" | null;
  projectId: string | null;
  status: "todo" | "in_progress" | "blocked" | "done" | "failed";
  priority: "high" | "medium" | "low";
  subtasks: string; // JSON array string of Subtask items
  dueAt: string | null; // ISO 8601 datetime string
  remindAt: string | null; // ISO 8601 datetime string
  recurrenceRule: string | null; // "daily" | "weekdays" | "weekly" | "monthly" | null
  githubRepo: string | null; // e.g. "Mandarcoder/mytrack"
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  isDeleted?: boolean;
}

export type NewTask = Omit<Task, "">; // for simplicity, NewTask can be same as Task but maybe with optional properties. Since we pass full objects to Firestore, let's keep it same.

// ─── Projects ────────────────────────────────────────────────────────────────

export interface Project {
  id: string;
  name: string;
  lane: "work" | "study";
  color: string | null;
  archived: boolean;
}

export type NewProject = Omit<Project, "">;

// ─── Study Sessions ─────────────────────────────────────────────────────────

export interface StudySession {
  id: string;
  projectId: string;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number;
}

export type NewStudySession = Omit<StudySession, "">;

// ─── Daily Check-Ins ─────────────────────────────────────────────────────────

export interface DailyCheckIn {
  date: string;
  lanesTouched: string;
}

export type NewDailyCheckIn = Omit<DailyCheckIn, "">;
