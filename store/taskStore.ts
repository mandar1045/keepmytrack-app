import { create } from "zustand";
import * as Crypto from "expo-crypto";
import { eq, ne } from "drizzle-orm";
import { db } from "../db/client";
import { tasks, type Task, type NewTask, type SubtaskItem } from "../db/schema";
import { scheduleReminder, cancelReminder, sendImmediateNotification } from "../lib/notifications";
import { getNextOccurrence, isValidRecurrenceRule } from "../lib/recurrence";
import { recordLaneActivity } from "../lib/streak";
import type { Lane } from "../theme/tokens";

interface TaskState {
  tasks: Task[];
  isLoading: boolean;

  // Actions
  hydrate: () => Promise<void>;
  addTask: (
    title: string,
    opts?: {
      lane?: Task["lane"];
      notes?: string;
      projectId?: string;
      priority?: Task["priority"];
      subtasks?: SubtaskItem[];
      dueAt?: string;
      remindAt?: string;
      recurrenceRule?: string;
      githubRepo?: string | null;
    }
  ) => Promise<Task>;
  updateTask: (id: string, patch: Partial<NewTask>) => Promise<void>;
  completeTask: (id: string) => Promise<void>;
  markAsFailed: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  checkOverdueCommitments: () => Promise<void>;

  // Subtask management
  addSubtask: (taskId: string, subtaskTitle: string) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  deleteSubtask: (taskId: string, subtaskId: string) => Promise<void>;

  // Queries
  getTodayTasks: () => Task[];
  getOverdueTasks: () => Task[];
  getInboxTasks: () => Task[];
  getTasksByLane: (lane: NonNullable<Task["lane"]>) => Task[];
  getTasksByStatus: (status: Task["status"]) => Task[];
  getTasksByProject: (projectId: string) => Task[];
}

const todayStart = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

const todayEnd = () => {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d.toISOString();
};

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  isLoading: true,

  hydrate: async () => {
    try {
      const allTasks = await db.select().from(tasks);
      set({ tasks: allTasks, isLoading: false });
    } catch (e) {
      console.error("Failed to hydrate tasks:", e);
      set({ isLoading: false });
    }
  },

  addTask: async (title, opts = {}) => {
    const now = new Date().toISOString();
    const newTask: NewTask = {
      id: Crypto.randomUUID(),
      title: title.trim(),
      notes: opts.notes ?? null,
      lane: opts.lane ?? null,
      projectId: opts.projectId ?? null,
      status: "todo",
      priority: opts.priority ?? "medium",
      subtasks: JSON.stringify(opts.subtasks ?? []),
      dueAt: opts.dueAt ?? null,
      remindAt: opts.remindAt ?? null,
      recurrenceRule: opts.recurrenceRule ?? null,
      githubRepo: opts.githubRepo ?? null,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };

    await db.insert(tasks).values(newTask);

    if (newTask.remindAt) {
      await scheduleReminder(
        newTask.id!,
        newTask.title,
        new Date(newTask.remindAt)
      );
    }

    const task = newTask as Task;
    set((state) => ({ tasks: [task, ...state.tasks] }));
    return task;
  },

  updateTask: async (id, patch) => {
    const now = new Date().toISOString();
    await db
      .update(tasks)
      .set({ ...patch, updatedAt: now })
      .where(eq(tasks.id, id));

    if (patch.remindAt !== undefined) {
      if (patch.remindAt) {
        const task = get().tasks.find((t) => t.id === id);
        await scheduleReminder(
          id,
          patch.title ?? task?.title ?? "Task reminder",
          new Date(patch.remindAt)
        );
      } else {
        await cancelReminder(id);
      }
    }

    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === id ? { ...t, ...patch, updatedAt: now } : t
      ),
    }));
  },

  completeTask: async (id) => {
    const now = new Date().toISOString();
    const task = get().tasks.find((t) => t.id === id);

    await db
      .update(tasks)
      .set({ status: "done", completedAt: now, updatedAt: now })
      .where(eq(tasks.id, id));

    await cancelReminder(id);

    if (task) {
      sendImmediateNotification(
        "🎉 Commitment Completed!",
        `Great job! "${task.title}" was marked complete.`,
        id
      );
    }

    if (task?.lane) {
      await recordLaneActivity(task.lane as Lane);
    }

    if (task && isValidRecurrenceRule(task.recurrenceRule)) {
      const nextDue = getNextOccurrence(
        task.recurrenceRule,
        task.dueAt ? new Date(task.dueAt) : new Date()
      );

      // Reset subtask completed state for recurring task
      const subtaskItems: SubtaskItem[] = JSON.parse(task.subtasks ?? "[]");
      const resetSubtasks = subtaskItems.map((s) => ({ ...s, completed: false }));

      const nextTask: NewTask = {
        id: Crypto.randomUUID(),
        title: task.title,
        notes: task.notes,
        lane: task.lane,
        projectId: task.projectId,
        status: "todo",
        priority: task.priority,
        subtasks: JSON.stringify(resetSubtasks),
        dueAt: nextDue.toISOString(),
        remindAt: task.remindAt ? nextDue.toISOString() : null,
        recurrenceRule: task.recurrenceRule,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      };

      await db.insert(tasks).values(nextTask);

      if (nextTask.remindAt) {
        await scheduleReminder(
          nextTask.id!,
          nextTask.title,
          new Date(nextTask.remindAt)
        );
      }

      set((state) => ({
        tasks: [
          nextTask as Task,
          ...state.tasks.map((t) =>
            t.id === id ? { ...t, status: "done" as const, completedAt: now, updatedAt: now } : t
          ),
        ],
      }));
    } else {
      set((state) => ({
        tasks: state.tasks.map((t) =>
          t.id === id ? { ...t, status: "done" as const, completedAt: now, updatedAt: now } : t
        ),
      }));
    }
  },

  markAsFailed: async (id) => {
    const now = new Date().toISOString();
    await db
      .update(tasks)
      .set({ status: "failed", updatedAt: now })
      .where(eq(tasks.id, id));

    await cancelReminder(id);

    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === id ? { ...t, status: "failed", updatedAt: now } : t
      ),
    }));
  },

  checkOverdueCommitments: async () => {
    const start = todayStart();
    const now = new Date().toISOString();

    const tasksToUpdate = get().tasks.filter((t) => {
      if (t.status === "done" || t.status === "failed") return false;
      const dateToCheck = t.dueAt || t.createdAt;
      if (!dateToCheck) return false;
      return dateToCheck < start;
    });

    if (tasksToUpdate.length === 0) return;

    for (const task of tasksToUpdate) {
      if (task.lane === "daily" || task.lane === "work") {
        await db
          .update(tasks)
          .set({ status: "failed", updatedAt: now })
          .where(eq(tasks.id, task.id));

        // If it's a daily habit, spawn today's fresh active instance!
        if (task.lane === "daily") {
          const subtaskItems: SubtaskItem[] = JSON.parse(task.subtasks ?? "[]");
          const resetSubtasks = subtaskItems.map((s) => ({ ...s, completed: false }));

          const newTodayTask: NewTask = {
            id: Crypto.randomUUID(),
            title: task.title,
            notes: task.notes,
            lane: task.lane,
            projectId: task.projectId,
            status: "todo",
            priority: task.priority,
            subtasks: JSON.stringify(resetSubtasks),
            dueAt: null,
            remindAt: task.remindAt,
            recurrenceRule: task.recurrenceRule || "daily",
            createdAt: now,
            updatedAt: now,
            completedAt: null,
          };

          await db.insert(tasks).values(newTodayTask);
        }
      }
    }

    // Refresh state after midnight updates
    const allTasks = await db.select().from(tasks);
    set({ tasks: allTasks });
  },

  deleteTask: async (id) => {
    await db.delete(tasks).where(eq(tasks.id, id));
    await cancelReminder(id);
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== id),
    }));
  },

  addSubtask: async (taskId, subtaskTitle) => {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return;

    const currentSubtasks: SubtaskItem[] = JSON.parse(task.subtasks ?? "[]");
    const newSubtask: SubtaskItem = {
      id: Crypto.randomUUID(),
      title: subtaskTitle.trim(),
      completed: false,
    };

    const updatedSubtasks = [...currentSubtasks, newSubtask];
    await get().updateTask(taskId, {
      subtasks: JSON.stringify(updatedSubtasks),
    });
  },

  toggleSubtask: async (taskId, subtaskId) => {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return;

    const currentSubtasks: SubtaskItem[] = JSON.parse(task.subtasks ?? "[]");
    const updatedSubtasks = currentSubtasks.map((s) =>
      s.id === subtaskId ? { ...s, completed: !s.completed } : s
    );

    await get().updateTask(taskId, {
      subtasks: JSON.stringify(updatedSubtasks),
    });
  },

  deleteSubtask: async (taskId, subtaskId) => {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return;

    const currentSubtasks: SubtaskItem[] = JSON.parse(task.subtasks ?? "[]");
    const updatedSubtasks = currentSubtasks.filter((s) => s.id !== subtaskId);

    await get().updateTask(taskId, {
      subtasks: JSON.stringify(updatedSubtasks),
    });
  },

  getTodayTasks: () => {
    const start = todayStart();
    const end = todayEnd();
    return get().tasks.filter(
      (t) =>
        t.status !== "done" &&
        t.dueAt != null &&
        t.dueAt >= start &&
        t.dueAt <= end
    );
  },

  getOverdueTasks: () => {
    const start = todayStart();
    return get().tasks.filter(
      (t) =>
        t.status !== "done" &&
        t.dueAt != null &&
        t.dueAt < start
    );
  },

  getInboxTasks: () => {
    return get().tasks.filter(
      (t) => t.status !== "done" && t.lane == null
    );
  },

  getTasksByLane: (lane) => {
    return get().tasks.filter(
      (t) => t.status !== "done" && t.lane === lane
    );
  },

  getTasksByStatus: (status) => {
    return get().tasks.filter((t) => t.status === status);
  },

  getTasksByProject: (projectId) => {
    return get().tasks.filter(
      (t) => t.status !== "done" && t.projectId === projectId
    );
  },
}));
