import { create } from "zustand";
import * as Crypto from "expo-crypto";
import { eq } from "drizzle-orm";
import { db } from "../db/client";
import { projects, type Project, type NewProject } from "../db/schema";

interface ProjectState {
  projects: Project[];
  isLoading: boolean;

  hydrate: () => Promise<void>;
  addProject: (name: string, lane: "work" | "study", color?: string) => Promise<Project>;
  updateProject: (id: string, patch: Partial<NewProject>) => Promise<void>;
  archiveProject: (id: string) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;

  getProjectsByLane: (lane: "work" | "study") => Project[];
  getActiveProjects: () => Project[];
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  isLoading: true,

  hydrate: async () => {
    try {
      const allProjects = await db.select().from(projects);
      set({ projects: allProjects, isLoading: false });
    } catch (e) {
      console.error("Failed to hydrate projects:", e);
      set({ isLoading: false });
    }
  },

  addProject: async (name, lane, color) => {
    const newProject: NewProject = {
      id: Crypto.randomUUID(),
      name: name.trim(),
      lane,
      color: color ?? null,
      archived: false,
    };

    await db.insert(projects).values(newProject);

    const project = newProject as Project;
    set((state) => ({ projects: [...state.projects, project] }));
    return project;
  },

  updateProject: async (id, patch) => {
    await db.update(projects).set(patch).where(eq(projects.id, id));
    set((state) => ({
      projects: state.projects.map((p) =>
        p.id === id ? { ...p, ...patch } : p
      ),
    }));
  },

  archiveProject: async (id) => {
    await db
      .update(projects)
      .set({ archived: true })
      .where(eq(projects.id, id));
    set((state) => ({
      projects: state.projects.map((p) =>
        p.id === id ? { ...p, archived: true } : p
      ),
    }));
  },

  deleteProject: async (id) => {
    await db.delete(projects).where(eq(projects.id, id));
    set((state) => ({
      projects: state.projects.filter((p) => p.id !== id),
    }));
  },

  getProjectsByLane: (lane) => {
    return get().projects.filter((p) => !p.archived && p.lane === lane);
  },

  getActiveProjects: () => {
    return get().projects.filter((p) => !p.archived);
  },
}));
