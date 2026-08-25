import { Platform } from "react-native";
import { openDatabaseAsync } from "expo-sqlite";
import type { Project, Task } from "../db/schema";

type LegacyTaskRow = {
  id: string;
  title: string;
  notes?: string | null;
  lane?: Task["lane"];
  project_id?: string | null;
  status?: Task["status"];
  priority?: Task["priority"];
  subtasks?: string | null;
  due_at?: string | null;
  remind_at?: string | null;
  recurrence_rule?: string | null;
  github_repo?: string | null;
  created_at?: string;
  updated_at?: string;
  completed_at?: string | null;
};

type LegacyProjectRow = {
  id: string;
  name: string;
  lane: Project["lane"];
  color?: string | null;
  archived?: number | boolean;
};

type LegacyData = { tasks: Task[]; projects: Project[] };

let legacyDataPromise: Promise<LegacyData> | null = null;

function loadLegacyData(): Promise<LegacyData> {
  if (!legacyDataPromise) {
    legacyDataPromise = (async () => {
      // The removed SQLite implementation never supported a reliable web
      // database; native is where an existing focustrack.db can be imported.
      if (Platform.OS === "web") return { tasks: [], projects: [] };

      let database: Awaited<ReturnType<typeof openDatabaseAsync>> | null = null;
      try {
        database = await openDatabaseAsync("focustrack.db");
        const [taskRows, projectRows] = await Promise.all([
          database.getAllAsync<LegacyTaskRow>("SELECT * FROM tasks"),
          database.getAllAsync<LegacyProjectRow>("SELECT * FROM projects"),
        ]);

        return {
          tasks: taskRows.map((task) => ({
            id: task.id,
            title: task.title,
            notes: task.notes ?? null,
            lane: task.lane ?? null,
            projectId: task.project_id ?? null,
            status: task.status ?? "todo",
            priority: task.priority ?? "medium",
            subtasks: task.subtasks ?? "[]",
            dueAt: task.due_at ?? null,
            remindAt: task.remind_at ?? null,
            recurrenceRule: task.recurrence_rule ?? null,
            githubRepo: task.github_repo ?? null,
            createdAt: task.created_at ?? new Date().toISOString(),
            updatedAt: task.updated_at ?? task.created_at ?? new Date().toISOString(),
            completedAt: task.completed_at ?? null,
          })),
          projects: projectRows.map((project) => ({
            id: project.id,
            name: project.name,
            lane: project.lane,
            color: project.color ?? null,
            archived: Boolean(project.archived),
          })),
        };
      } catch {
        // New installs do not have the old tables. There is nothing to import.
        return { tasks: [], projects: [] };
      } finally {
        await database?.closeAsync();
      }
    })();
  }
  return legacyDataPromise;
}

export async function getLegacyTasks(): Promise<Task[]> {
  return (await loadLegacyData()).tasks;
}

export async function getLegacyProjects(): Promise<Project[]> {
  return (await loadLegacyData()).projects;
}
