import { create } from "zustand";
import * as Crypto from "expo-crypto";
import { auth, db as firestoreDb } from "../lib/firebase";
import { collection, doc, getDocs, setDoc, deleteDoc, onSnapshot } from "firebase/firestore";
import type { Project, NewProject } from "../db/schema";
import { readLocal, syncToCloud, writeLocal } from "../lib/localData";
import { getLegacyProjects } from "../lib/legacyMigration";

const PROJECTS_KEY = "projects";
let projectUnsubscribe: (() => void) | null = null;

const mergeProjects = (local: Project[], cloud: Project[]) => {
  const projects = new Map(local.map((project) => [project.id, project]));
  cloud.forEach((project) => projects.set(project.id, project));
  return [...projects.values()];
};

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
    let localProjects = await readLocal<Project[]>(PROJECTS_KEY, []);
    let importedLegacyProjects = false;
    if (localProjects.length === 0) {
      const legacyProjects = await getLegacyProjects();
      if (legacyProjects.length > 0) {
        localProjects = legacyProjects;
        importedLegacyProjects = true;
        await writeLocal(PROJECTS_KEY, localProjects);
      }
    }
    set({ projects: localProjects, isLoading: false });

    try {
      const user = auth.currentUser;
      if (!user) return;
      const projectsRef = collection(firestoreDb, 'users', user.uid, 'projects');
      
      // Upload all local projects to Firestore so any projects created offline or before sign-in sync to cloud
      localProjects.forEach((project) => {
        syncToCloud(setDoc(doc(firestoreDb, 'users', user.uid, 'projects', project.id), project, { merge: true }), "sync project to cloud");
      });
      // Initial cloud fetch & merge
      const cloudSnapshot = await Promise.race([
        getDocs(projectsRef),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
      ]).catch((err) => {
        console.warn("Cloud projects sync warning:", err);
        return null;
      });

      if (cloudSnapshot && 'docs' in cloudSnapshot) {
        const cloudProjects = cloudSnapshot.docs.map((d) => d.data() as Project);
        set({ projects: cloudProjects });
        await writeLocal(PROJECTS_KEY, cloudProjects);
      }

      // Real-time listener for projects: Firestore is single source of truth
      if (projectUnsubscribe) {
        projectUnsubscribe();
        projectUnsubscribe = null;
      }

      projectUnsubscribe = onSnapshot(projectsRef, async (snapshot) => {
        const cloudProjects = snapshot.docs.map((d) => d.data() as Project);
        set({ projects: cloudProjects, isLoading: false });
        await writeLocal(PROJECTS_KEY, cloudProjects);
      }, (err) => {
        console.warn("Real-time project sync warning:", err);
      });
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

    const user = auth.currentUser;
    if (user) {
      syncToCloud(setDoc(doc(firestoreDb, 'users', user.uid, 'projects', newProject.id as string), newProject), "project save");
    }

    const project = newProject as Project;
    const projects = [...get().projects, project];
    set({ projects });
    await writeLocal(PROJECTS_KEY, projects);
    return project;
  },

  updateProject: async (id, patch) => {
    const user = auth.currentUser;
    if (user) {
      syncToCloud(setDoc(doc(firestoreDb, 'users', user.uid, 'projects', id), patch, { merge: true }), "project update");
    }
    
    const projects = get().projects.map((p) => p.id === id ? { ...p, ...patch } : p);
    set({ projects });
    await writeLocal(PROJECTS_KEY, projects);
  },

  archiveProject: async (id) => {
    const user = auth.currentUser;
    if (user) {
      syncToCloud(setDoc(doc(firestoreDb, 'users', user.uid, 'projects', id), { archived: true }, { merge: true }), "project archive");
    }
    
    const projects = get().projects.map((p) => p.id === id ? { ...p, archived: true } : p);
    set({ projects });
    await writeLocal(PROJECTS_KEY, projects);
  },

  deleteProject: async (id) => {
    const user = auth.currentUser;
    if (user) {
      syncToCloud(deleteDoc(doc(firestoreDb, 'users', user.uid, 'projects', id)), "project delete");
    }
    
    const projects = get().projects.filter((p) => p.id !== id);
    set({ projects });
    await writeLocal(PROJECTS_KEY, projects);
  },

  getProjectsByLane: (lane) => {
    return get().projects.filter((p) => !p.archived && p.lane === lane);
  },

  getActiveProjects: () => {
    return get().projects.filter((p) => !p.archived);
  },
}));
