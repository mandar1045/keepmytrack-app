import { create } from "zustand";
import * as Crypto from "expo-crypto";
import { auth, db } from "../lib/firebase";
import { collection, doc, getDocs, setDoc, deleteDoc, onSnapshot, Unsubscribe } from "firebase/firestore";
import type { Task, NewTask, SubtaskItem } from "../db/schema";
import { scheduleReminder, cancelReminder, sendImmediateNotification } from "../lib/notifications";
import { getNextOccurrence, isValidRecurrenceRule } from "../lib/recurrence";
import { recordLaneActivity } from "../lib/streak";
import type { Lane } from "../theme/tokens";
import { readLocal, syncToCloud, writeLocal, sanitizeForCloud } from "../lib/localData";
import { getLegacyTasks } from "../lib/legacyMigration";

const TASKS_KEY = "tasks";
let taskUnsubscribe: Unsubscribe | null = null;

const sortTasks = (tasks: Task[]) =>
  (Array.isArray(tasks) ? tasks : [])
    .filter((t) => t && typeof t === "object" && Boolean(t.id))
    .sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return (isNaN(timeB) ? 0 : timeB) - (isNaN(timeA) ? 0 : timeA);
    });

const mergeTasks = (local: Task[] = [], cloud: Task[] = [], removedIds: Set<string> = new Set()) => {
  const safeLocal = Array.isArray(local)
    ? local.filter((t) => t && Boolean(t.id) && !t.isDeleted && !removedIds.has(t.id))
    : [];
  const safeCloud = Array.isArray(cloud)
    ? cloud.filter((t) => t && Boolean(t.id) && !t.isDeleted && !removedIds.has(t.id))
    : [];

  const tasksMap = new Map<string, Task>();

  safeCloud.forEach((task) => {
    tasksMap.set(task.id, task);
  });

  safeLocal.forEach((task) => {
    if (removedIds.has(task.id)) return;

    if (!tasksMap.has(task.id)) {
      // If cloud has documents, only keep local tasks created offline in the last 60 seconds (un-synced)
      if (safeCloud.length > 0) {
        const createdAtTime = task.createdAt ? new Date(task.createdAt).getTime() : 0;
        const isNewOfflineTask = Date.now() - createdAtTime < 60000;
        if (isNewOfflineTask) {
          tasksMap.set(task.id, task);
        }
      } else {
        // Offline mode with no cloud data: keep local tasks
        tasksMap.set(task.id, task);
      }
    } else {
      const cloudTask = tasksMap.get(task.id)!;
      const cloudTime = cloudTask.updatedAt ? new Date(cloudTask.updatedAt).getTime() : 0;
      const localTime = task.updatedAt ? new Date(task.updatedAt).getTime() : 0;
      if (localTime > cloudTime) {
        tasksMap.set(task.id, task);
      }
    }
  });

  return sortTasks([...tasksMap.values()]);
};

export const deduplicateTasks = (rawTasks: Task[]): { cleanTasks: Task[]; deletedIds: string[] } => {
  const tasks = Array.isArray(rawTasks) ? rawTasks.filter((t) => t && t.id && !t.isDeleted) : [];
  const deletedIds: string[] = [];
  const cleanTasks: Task[] = [];

  const completedGroups = new Map<string, Task[]>();
  const activeRecurringGroups = new Map<string, Task[]>();

  for (const task of tasks) {
    const cleanTitle = (task.title || "").trim().toLowerCase();
    const laneKey = task.lane || "none";

    if (task.status === "done") {
      const compDateStr = (task.completedAt || task.updatedAt || task.createdAt || "").slice(0, 10);
      const groupKey = `${cleanTitle}___${laneKey}___${compDateStr}`;
      if (!completedGroups.has(groupKey)) {
        completedGroups.set(groupKey, []);
      }
      completedGroups.get(groupKey)!.push(task);
    } else if (task.status === "todo" || task.status === "in_progress") {
      if (task.recurrenceRule) {
        const groupKey = `${cleanTitle}___${laneKey}___${task.recurrenceRule}`;
        if (!activeRecurringGroups.has(groupKey)) {
          activeRecurringGroups.set(groupKey, []);
        }
        activeRecurringGroups.get(groupKey)!.push(task);
      } else {
        cleanTasks.push(task);
      }
    } else {
      cleanTasks.push(task);
    }
  }

  // Handle completed groups: if multiple completed on the exact same date with same title & lane
  for (const [_, group] of completedGroups) {
    if (group.length === 1) {
      cleanTasks.push(group[0]);
    } else {
      // Keep the first completed one, discard runaway duplicates
      cleanTasks.push(group[0]);
      for (let i = 1; i < group.length; i++) {
        deletedIds.push(group[i].id);
      }
    }
  }

  // Handle active recurring groups: if multiple active recurring tasks exist with same title & recurrence rule
  for (const [_, group] of activeRecurringGroups) {
    if (group.length === 1) {
      cleanTasks.push(group[0]);
    } else {
      // Sort to keep the one with nearest valid due date / earliest created
      group.sort((a, b) => {
        const dueA = a.dueAt ? new Date(a.dueAt).getTime() : 0;
        const dueB = b.dueAt ? new Date(b.dueAt).getTime() : 0;
        return dueA - dueB;
      });
      cleanTasks.push(group[0]);
      for (let i = 1; i < group.length; i++) {
        deletedIds.push(group[i].id);
      }
    }
  }

  return { cleanTasks: sortTasks(cleanTasks), deletedIds };
};

function notifyDesktopSticky() {
  if (typeof window !== "undefined" && (window as any).electronDesktop?.broadcastTasksUpdated) {
    (window as any).electronDesktop.broadcastTasksUpdated();
  }
}

interface TaskState {
  tasks: Task[];
  isLoading: boolean;

  hydrate: () => Promise<void>;
  cleanupDuplicateTasks: () => Promise<void>;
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

  addSubtask: (taskId: string, subtaskTitle: string) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  deleteSubtask: (taskId: string, subtaskId: string) => Promise<void>;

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
    let localTasks = await readLocal<Task[]>(TASKS_KEY, []);
    if (localTasks.length === 0) {
      const legacyTasks = await getLegacyTasks();
      if (legacyTasks.length > 0) {
        localTasks = legacyTasks;
        await writeLocal(TASKS_KEY, localTasks);
      }
    }
    set({ tasks: sortTasks(localTasks), isLoading: false });

    try {
      const user = auth.currentUser;
      if (!user) {
        await get().cleanupDuplicateTasks();
        return;
      }
      const tasksRef = collection(db, 'users', user.uid, 'tasks');
      
      // Upload local tasks to Firestore
      localTasks.forEach((task) => {
        if (task && task.id && !task.isDeleted) {
          syncToCloud(setDoc(doc(db, 'users', user.uid, 'tasks', task.id), sanitizeForCloud(task), { merge: true }), "sync task to cloud");
        }
      });

      // Initial cloud fetch & merge
      const cloudSnapshot = await Promise.race([
        getDocs(tasksRef),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
      ]).catch((err) => {
        console.warn("Cloud tasks sync warning:", err);
        return null;
      });

      if (cloudSnapshot && 'docs' in cloudSnapshot) {
        const cloudTasks = cloudSnapshot.docs
          .map((d) => d.data() as Task)
          .filter((t) => t && !t.isDeleted);

        const tasks = mergeTasks(get().tasks, cloudTasks);
        set({ tasks });
        await writeLocal(TASKS_KEY, tasks);
      }

      await get().cleanupDuplicateTasks();

      // Setup real-time cloud listener
      if (taskUnsubscribe) {
        taskUnsubscribe();
        taskUnsubscribe = null;
      }

      taskUnsubscribe = onSnapshot(tasksRef, async (snapshot) => {
        const removedIds = new Set<string>();

        snapshot.docChanges().forEach((change) => {
          if (change.type === "removed") {
            removedIds.add(change.doc.id);
          }
        });

        const cloudTasks = snapshot.docs
          .map((d) => d.data() as Task)
          .filter((t) => t && !t.isDeleted);

        const tasks = mergeTasks(get().tasks, cloudTasks, removedIds);
        const { cleanTasks, deletedIds } = deduplicateTasks(tasks);
        set({ tasks: cleanTasks, isLoading: false });
        await writeLocal(TASKS_KEY, cleanTasks);
        notifyDesktopSticky();

        if (deletedIds.length > 0 && user) {
          deletedIds.forEach((id) => {
            syncToCloud(
              setDoc(doc(db, 'users', user.uid, 'tasks', id), { isDeleted: true, updatedAt: new Date().toISOString() }, { merge: true }),
              "cleanup duplicate task"
            );
            syncToCloud(deleteDoc(doc(db, 'users', user.uid, 'tasks', id)), "delete duplicate task doc");
          });
        }
      }, (err) => {
        console.warn("Real-time task sync warning:", err);
      });
    } catch (e) {
      console.error("Failed to hydrate tasks from Firestore:", e);
      set({ isLoading: false });
    }
  },

  cleanupDuplicateTasks: async () => {
    const { cleanTasks, deletedIds } = deduplicateTasks(get().tasks);
    if (deletedIds.length === 0) return;

    const user = auth.currentUser;
    const now = new Date().toISOString();

    if (user) {
      deletedIds.forEach((id) => {
        syncToCloud(
          setDoc(doc(db, 'users', user.uid, 'tasks', id), { isDeleted: true, updatedAt: now }, { merge: true }),
          "duplicate task soft delete"
        );
        syncToCloud(deleteDoc(doc(db, 'users', user.uid, 'tasks', id)), "duplicate task delete");
      });
    }

    set({ tasks: cleanTasks });
    await writeLocal(TASKS_KEY, cleanTasks);
    notifyDesktopSticky();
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

    const user = auth.currentUser;
    if (user) {
      syncToCloud(setDoc(doc(db, 'users', user.uid, 'tasks', newTask.id as string), sanitizeForCloud(newTask)), "task save");
    }

    const task = newTask as Task;
    const tasks = [task, ...get().tasks];
    set({ tasks });
    await writeLocal(TASKS_KEY, tasks);
    notifyDesktopSticky();

    if (newTask.remindAt) {
      void scheduleReminder(newTask.id!, newTask.title, new Date(newTask.remindAt))
        .catch((error) => console.warn("Failed to schedule reminder:", error));
    }
    return task;
  },

  updateTask: async (id, patch) => {
    const now = new Date().toISOString();
    const fullPatch = { ...patch, updatedAt: now };

    const user = auth.currentUser;
    if (user) {
      syncToCloud(setDoc(doc(db, 'users', user.uid, 'tasks', id), fullPatch, { merge: true }), "task update");
    }

    const tasks = get().tasks.map((t) => t.id === id ? { ...t, ...fullPatch } : t);
    set({ tasks });
    await writeLocal(TASKS_KEY, tasks);
    notifyDesktopSticky();

    if (patch.remindAt !== undefined) {
      if (patch.remindAt) {
        const task = tasks.find((t) => t.id === id);
        void scheduleReminder(id, patch.title ?? task?.title ?? "Task reminder", new Date(patch.remindAt))
          .catch((error) => console.warn("Failed to schedule reminder:", error));
      } else {
        void cancelReminder(id).catch((error) => console.warn("Failed to cancel reminder:", error));
      }
    }
  },

  completeTask: async (id) => {
    const now = new Date().toISOString();
    const task = get().tasks.find((t) => t.id === id);
    const user = auth.currentUser;

    if (user) {
      syncToCloud(setDoc(doc(db, 'users', user.uid, 'tasks', id), {
        status: "done",
        completedAt: now,
        updatedAt: now,
      }, { merge: true }), "task completion");
    }

    let nextReminder: { id: string; title: string; date: Date } | null = null;

    if (task && isValidRecurrenceRule(task.recurrenceRule)) {
      const nextDue = getNextOccurrence(
        task.recurrenceRule,
        task.dueAt ? new Date(task.dueAt) : new Date()
      );

      const subtaskItems: SubtaskItem[] = JSON.parse(task.subtasks ?? "[]");
      const resetSubtasks = subtaskItems.map((s) => ({ ...s, completed: false }));

      const nextTask: NewTask = {
        id: Crypto.randomUUID(),
        title: task.title,
        notes: task.notes,
        lane: task.lane,
        projectId: task.projectId,
        status: "todo" as const,
        priority: task.priority,
        subtasks: JSON.stringify(resetSubtasks),
        dueAt: nextDue.toISOString(),
        remindAt: task.remindAt ? nextDue.toISOString() : null,
        recurrenceRule: task.recurrenceRule,
        githubRepo: task.githubRepo,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      };

      if (user) {
        syncToCloud(setDoc(doc(db, 'users', user.uid, 'tasks', nextTask.id as string), nextTask), "recurring task save");
      }

      if (nextTask.remindAt) {
        nextReminder = { id: nextTask.id!, title: nextTask.title, date: new Date(nextTask.remindAt) };
      }

      const tasks = [
          nextTask as Task,
          ...get().tasks.map((t) =>
            t.id === id ? { ...t, status: "done" as const, completedAt: now, updatedAt: now } : t
          ),
        ];
      set({ tasks });
      await writeLocal(TASKS_KEY, tasks);
    } else {
      const tasks = get().tasks.map((t) =>
          t.id === id ? { ...t, status: "done" as const, completedAt: now, updatedAt: now } : t
        );
      set({ tasks });
      await writeLocal(TASKS_KEY, tasks);
    }

    void cancelReminder(id).catch((error) => console.warn("Failed to cancel reminder:", error));
    notifyDesktopSticky();
    if (nextReminder) {
      void scheduleReminder(nextReminder.id, nextReminder.title, nextReminder.date)
        .catch((error) => console.warn("Failed to schedule reminder:", error));
    }
    if (task) {
      void sendImmediateNotification(
        "🎉 Commitment Completed!",
        `Great job! "${task.title}" was marked complete.`,
        id
      );
    }
    if (task?.lane) {
      void recordLaneActivity(task.lane as Lane);
    }
  },

  markAsFailed: async (id) => {
    const now = new Date().toISOString();
    const user = auth.currentUser;
    
    if (user) {
      syncToCloud(setDoc(doc(db, 'users', user.uid, 'tasks', id), {
        status: "failed",
        updatedAt: now,
      }, { merge: true }), "task failure update");
    }

    const tasks = get().tasks.map((t) =>
        t.id === id ? { ...t, status: "failed" as const, updatedAt: now } : t
      );
    set({ tasks });
    await writeLocal(TASKS_KEY, tasks);
    void cancelReminder(id).catch((error) => console.warn("Failed to cancel reminder:", error));
  },

  checkOverdueCommitments: async () => {
    const start = todayStart();
    const now = new Date().toISOString();
    const user = auth.currentUser;

    const tasksToUpdate = get().tasks.filter((t) => {
      if (t.status === "done" || t.status === "failed") return false;
      const dateToCheck = t.dueAt || t.createdAt;
      if (!dateToCheck) return false;
      return dateToCheck < start;
    });

    if (tasksToUpdate.length === 0) return;

    const overdueTasks = tasksToUpdate.filter((task) => task.lane === "daily" || task.lane === "work");
    const updatedIds = new Set(overdueTasks.map((task) => task.id));
    const rolloverTasks: Task[] = overdueTasks
      .filter((task) => task.lane === "daily")
      .map((task) => ({
        ...task,
        id: Crypto.randomUUID(),
        status: "todo",
        subtasks: JSON.stringify((JSON.parse(task.subtasks ?? "[]") as SubtaskItem[]).map((subtask) => ({ ...subtask, completed: false }))),
        dueAt: null,
        recurrenceRule: task.recurrenceRule || "daily",
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      }));

    if (user) {
      overdueTasks.forEach((task) => {
        syncToCloud(setDoc(doc(db, 'users', user.uid, 'tasks', task.id), {
          status: "failed",
          updatedAt: now,
        }, { merge: true }), "overdue task update");
      });
      rolloverTasks.forEach((task) => {
        syncToCloud(setDoc(doc(db, 'users', user.uid, 'tasks', task.id), task), "daily task rollover");
      });
    }
    const tasks = [
      ...rolloverTasks,
      ...get().tasks.map((task) => updatedIds.has(task.id) && (task.lane === "daily" || task.lane === "work")
        ? { ...task, status: "failed" as const, updatedAt: now }
        : task),
    ];
    set({ tasks });
    await writeLocal(TASKS_KEY, tasks);
    notifyDesktopSticky();
  },

  deleteTask: async (id) => {
    const now = new Date().toISOString();
    const user = auth.currentUser;
    if (user) {
      // 1. Mark isDeleted in Firestore so real-time onSnapshot listeners on all active devices immediately remove it
      syncToCloud(
        setDoc(doc(db, 'users', user.uid, 'tasks', id), { isDeleted: true, updatedAt: now }, { merge: true }),
        "task soft delete"
      );
      // 2. Remove document from Firestore
      syncToCloud(deleteDoc(doc(db, 'users', user.uid, 'tasks', id)), "task delete");
    }
    
    const tasks = get().tasks.filter((t) => t.id !== id);
    set({ tasks });
    await writeLocal(TASKS_KEY, tasks);
    notifyDesktopSticky();
    void cancelReminder(id).catch((error) => console.warn("Failed to cancel reminder:", error));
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
