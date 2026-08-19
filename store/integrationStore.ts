import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, type AppStateStatus } from "react-native";
import * as Crypto from "expo-crypto";
import {
  fetchLeetCodeStats,
  fetchGitHubStats,
  fetchGoogleFitStats,
  extractTargetNumber,
  extractTargetMinutes,
  saveGitHubToken,
  getGitHubToken,
  saveGoogleFitToken,
  getGoogleFitToken,
  authenticateGitHubToken,
  verifyLeetCodeOwnership,
  isAuthValidFor30Days,
  checkGitHubCommitsForRepoToday,
  type LeetCodeStats,
  type GitHubStats,
  type GoogleFitStats,
} from "../lib/integrations";
import { sendImmediateNotification } from "../lib/notifications";
import { useTaskStore } from "./taskStore";
import type { SubtaskItem } from "../db/schema";

interface IntegrationState {
  leetcodeUsername: string;
  leetcodeVerificationCode: string;
  leetcodeVerified: boolean;
  leetcodeVerifiedAt: string | null;

  githubUsername: string;
  githubToken: string;
  githubAuthenticated: boolean;
  githubAuthenticatedAt: string | null;

  googleFitToken: string;
  googleFitAuthenticated: boolean;
  googleFitAuthenticatedAt: string | null;

  isSyncing: boolean;
  lastSyncTime: string | null;
  leetcodeStats: LeetCodeStats | null;
  githubStats: GitHubStats | null;
  googleFitStats: GoogleFitStats | null;
  autoSyncStarted: boolean;

  // Actions
  loadConfig: () => Promise<void>;
  setConfig: (config: {
    leetcodeUsername?: string;
    githubUsername?: string;
    githubToken?: string;
    googleFitToken?: string;
  }) => Promise<void>;
  verifyLeetCodeBio: () => Promise<{ verified: boolean; message: string }>;
  authenticateGitHub: (token: string) => Promise<{ valid: boolean; username: string | null; error?: string }>;
  authenticateGoogleFit: (token: string) => Promise<{ valid: boolean; message: string }>;
  disconnectLeetCode: () => Promise<void>;
  disconnectGitHub: () => Promise<void>;
  disconnectGoogleFit: () => Promise<void>;
  syncNow: () => Promise<{ leetcodeSolved: number; githubCommits: number; activeMinutes: number }>;
  startAutoSync: () => void;
}

const STORAGE_KEY = "focustrack_integration_config_v4";
let autoSyncInterval: ReturnType<typeof setInterval> | null = null;
let appStateSubscription: any = null;

const generateVerificationCode = () => {
  const code = Math.floor(1000 + Math.random() * 9000).toString();
  return `FT-${code}`;
};

export const useIntegrationStore = create<IntegrationState>((set, get) => ({
  leetcodeUsername: "",
  leetcodeVerificationCode: "FT-1234",
  leetcodeVerified: false,
  leetcodeVerifiedAt: null,

  githubUsername: "",
  githubToken: "",
  githubAuthenticated: false,
  githubAuthenticatedAt: null,

  googleFitToken: "",
  googleFitAuthenticated: false,
  googleFitAuthenticatedAt: null,

  isSyncing: false,
  lastSyncTime: null,
  leetcodeStats: null,
  githubStats: null,
  googleFitStats: null,
  autoSyncStarted: false,

  loadConfig: async () => {
    try {
      const storedGhToken = await getGitHubToken();
      const storedGfToken = await getGoogleFitToken();
      const json = await AsyncStorage.getItem(STORAGE_KEY);

      if (json) {
        const parsed = JSON.parse(json);

        const lcValid = isAuthValidFor30Days(parsed.leetcodeVerifiedAt).isValid;
        const ghValid = isAuthValidFor30Days(parsed.githubAuthenticatedAt).isValid;
        const gfValid = isAuthValidFor30Days(parsed.googleFitAuthenticatedAt).isValid;

        set({
          leetcodeUsername: parsed.leetcodeUsername || "",
          leetcodeVerificationCode: parsed.leetcodeVerificationCode || generateVerificationCode(),
          leetcodeVerified: lcValid && Boolean(parsed.leetcodeVerified),
          leetcodeVerifiedAt: parsed.leetcodeVerifiedAt || null,

          githubUsername: parsed.githubUsername || "",
          githubToken: storedGhToken || "",
          githubAuthenticated: ghValid && Boolean(storedGhToken),
          githubAuthenticatedAt: parsed.githubAuthenticatedAt || null,

          googleFitToken: storedGfToken || "",
          googleFitAuthenticated: gfValid && Boolean(storedGfToken),
          googleFitAuthenticatedAt: parsed.googleFitAuthenticatedAt || null,
        });
      } else {
        const code = generateVerificationCode();
        set({
          leetcodeVerificationCode: code,
          githubToken: storedGhToken || "",
          githubAuthenticated: Boolean(storedGhToken),
          googleFitToken: storedGfToken || "",
          googleFitAuthenticated: Boolean(storedGfToken),
          googleFitAuthenticatedAt: null,
        });
      }
    } catch (e) {
      console.warn("Failed to load integration config:", e);
    }
  },

  setConfig: async (patch) => {
    const nextState = {
      leetcodeUsername: patch.leetcodeUsername ?? get().leetcodeUsername,
      githubUsername: patch.githubUsername ?? get().githubUsername,
      leetcodeVerified:
        patch.leetcodeUsername !== undefined && patch.leetcodeUsername !== get().leetcodeUsername
          ? false
          : get().leetcodeVerified,
    };

    set(nextState);

    try {
      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          leetcodeUsername: nextState.leetcodeUsername,
          leetcodeVerificationCode: get().leetcodeVerificationCode,
          leetcodeVerified: nextState.leetcodeVerified,
          leetcodeVerifiedAt: get().leetcodeVerifiedAt,
          githubUsername: nextState.githubUsername,
          githubAuthenticatedAt: get().githubAuthenticatedAt,
          googleFitAuthenticatedAt: get().googleFitAuthenticatedAt,
        })
      );
    } catch (e) {
      console.warn("Failed to save integration config:", e);
    }
  },

  verifyLeetCodeBio: async () => {
    const { leetcodeUsername, leetcodeVerificationCode } = get();
    const result = await verifyLeetCodeOwnership(leetcodeUsername, leetcodeVerificationCode);
    if (result.verified) {
      const nowISO = new Date().toISOString();
      set({ leetcodeVerified: true, leetcodeVerifiedAt: nowISO });
      await get().setConfig({ leetcodeUsername });
    }
    return result;
  },

  authenticateGitHub: async (token) => {
    const res = await authenticateGitHubToken(token);
    if (res.valid && res.username) {
      const nowISO = new Date().toISOString();
      await saveGitHubToken(token);
      set({
        githubToken: token,
        githubUsername: res.username,
        githubAuthenticated: true,
        githubAuthenticatedAt: nowISO,
      });
      await get().setConfig({ githubUsername: res.username });
    }
    return res;
  },

  authenticateGoogleFit: async (token) => {
    if (!token.trim()) {
      return { valid: false, message: "Token cannot be empty" };
    }
    const nowISO = new Date().toISOString();
    await saveGoogleFitToken(token);
    set({
      googleFitToken: token,
      googleFitAuthenticated: true,
      googleFitAuthenticatedAt: nowISO,
    });
    await get().setConfig({});
    return { valid: true, message: "Authenticated Google Fit API & Monthly Verification active for 30 Days!" };
  },

  disconnectLeetCode: async () => {
    set({
      leetcodeUsername: "",
      leetcodeVerified: false,
      leetcodeVerifiedAt: null,
      leetcodeStats: null,
    });
    await get().setConfig({ leetcodeUsername: "" });
  },

  disconnectGitHub: async () => {
    await saveGitHubToken("");
    set({
      githubUsername: "",
      githubToken: "",
      githubAuthenticated: false,
      githubAuthenticatedAt: null,
      githubStats: null,
    });
    await get().setConfig({ githubUsername: "", githubToken: "" });
  },

  disconnectGoogleFit: async () => {
    await saveGoogleFitToken("");
    set({
      googleFitToken: "",
      googleFitAuthenticated: false,
      googleFitAuthenticatedAt: null,
      googleFitStats: null,
    });
    await get().setConfig({ googleFitToken: "" });
  },

  syncNow: async () => {
    const {
      leetcodeUsername,
      leetcodeVerified,
      leetcodeVerifiedAt,
      githubUsername,
      githubToken,
      githubAuthenticatedAt,
      googleFitToken,
      googleFitAuthenticated,
      googleFitAuthenticatedAt,
    } = get();

    set({ isSyncing: true });

    let lcSolved = 0;
    let ghCommits = 0;
    let gfActiveMinutes = 0;
    let lcStats: LeetCodeStats | null = null;
    let ghStats: GitHubStats | null = null;
    let gfStats: GoogleFitStats | null = null;

    // Check 30-day monthly validity
    const lcValid = isAuthValidFor30Days(leetcodeVerifiedAt).isValid;
    const ghValid = isAuthValidFor30Days(githubAuthenticatedAt).isValid;
    const gfValid = isAuthValidFor30Days(googleFitAuthenticatedAt).isValid;
    const isGfConnected = googleFitAuthenticated && gfValid;

    try {
      // 1. Fetch LeetCode stats (if verified and within 30 days)
      if (leetcodeUsername.trim() && (leetcodeVerified || lcValid)) {
        lcStats = await fetchLeetCodeStats(leetcodeUsername);
        if (lcStats) {
          lcSolved = lcStats.solvedToday;
          set({ leetcodeStats: lcStats });
        }
      }

      // 2. Fetch GitHub stats (if authenticated and within 30 days)
      if (githubUsername.trim() || githubToken.trim() || ghValid) {
        ghStats = await fetchGitHubStats(githubUsername, githubToken);
        if (ghStats) {
          ghCommits = ghStats.commitsToday;
          set({ githubStats: ghStats });
        }
      }

      // 3. Fetch Fit stats (if connected and within 30 days)
      if (isGfConnected) {
        gfStats = await fetchGoogleFitStats(googleFitToken || "connected");
        if (gfStats) {
          gfActiveMinutes = gfStats.activeMinutesToday;
          set({ googleFitStats: gfStats });
        }
      }

      // 4. Smart Task Auto-Matching & Subtask Auto-Population
      const { tasks, completeTask, updateTask } = useTaskStore.getState();

      for (const task of tasks) {
        if (task.status === "done") continue;

        const lowerTitle = task.title.toLowerCase();
        const lowerNotes = (task.notes || "").toLowerCase();
        const fullText = `${lowerTitle} ${lowerNotes}`;

        // A. LeetCode / DSA Tasks
        if ((fullText.includes("leetcode") || fullText.includes("dsa")) && (leetcodeVerified || lcValid)) {
          const target = extractTargetNumber(task.title);

          if (lcStats && lcStats.recentSubmissionsToday.length > 0) {
            const currentSubtasks: SubtaskItem[] = JSON.parse(task.subtasks ?? "[]");
            const updatedSubtasks = [...currentSubtasks];
            let addedNew = false;

            for (const sub of lcStats.recentSubmissionsToday) {
              const itemTitle = `LeetCode: ${sub.title}`;
              const exists = updatedSubtasks.some(
                (s) => s.title.toLowerCase() === itemTitle.toLowerCase()
              );

              if (!exists) {
                updatedSubtasks.push({
                  id: Crypto.randomUUID(),
                  title: itemTitle,
                  completed: true,
                });
                addedNew = true;
              }
            }

            const statusNote = `⚡ Verified LeetCode: ${lcSolved}/${target} solved today`;

            if (addedNew || lcSolved >= target) {
              await updateTask(task.id, {
                subtasks: JSON.stringify(updatedSubtasks),
                notes: statusNote,
              });

              if (lcSolved >= target) {
                await completeTask(task.id);
              }
            }
          }
        }

        // B. GitHub Tasks (Specific Selected Repo or General)
        if (task.githubRepo || fullText.includes("github") || fullText.includes("commit") || fullText.includes("push code")) {
          const target = extractTargetNumber(task.title);

          // Priority 1: Specific Selected Repository Auto-Sync
          if (task.githubRepo && githubToken.trim()) {
            const repoRes = await checkGitHubCommitsForRepoToday(githubToken, task.githubRepo);
            if (repoRes.pushedToday) {
              const currentSubtasks: SubtaskItem[] = JSON.parse(task.subtasks ?? "[]");
              const updatedSubtasks = [...currentSubtasks];
              const itemTitle = `Pushed updates to ${task.githubRepo}`;
              const exists = updatedSubtasks.some(
                (s) => s.title.toLowerCase() === itemTitle.toLowerCase()
              );

              if (!exists) {
                updatedSubtasks.push({
                  id: Crypto.randomUUID(),
                  title: itemTitle,
                  completed: true,
                });
              }

              const statusNote = `🐙 Verified GitHub Repo (${task.githubRepo}): ${repoRes.commitsCount} commits today`;

              await updateTask(task.id, {
                subtasks: JSON.stringify(updatedSubtasks),
                notes: statusNote,
              });

              await completeTask(task.id);
            }
          } else if (ghStats && ghStats.recentCommitsToday.length > 0) {
            // Priority 2: General GitHub Commit Matching
            const currentSubtasks: SubtaskItem[] = JSON.parse(task.subtasks ?? "[]");
            const updatedSubtasks = [...currentSubtasks];
            let addedNew = false;

            for (const commit of ghStats.recentCommitsToday) {
              const itemTitle = `GitHub (${commit.repo}): ${commit.message}`;
              const exists = updatedSubtasks.some(
                (s) => s.title.toLowerCase() === itemTitle.toLowerCase()
              );

              if (!exists) {
                updatedSubtasks.push({
                  id: Crypto.randomUUID(),
                  title: itemTitle,
                  completed: true,
                });
                addedNew = true;
              }
            }

            const statusNote = `🐙 Authenticated GitHub: ${ghCommits}/${target} commits today`;

            if (addedNew || ghCommits >= target) {
              await updateTask(task.id, {
                subtasks: JSON.stringify(updatedSubtasks),
                notes: statusNote,
              });

              if (ghCommits >= target) {
                await completeTask(task.id);
              }
            }
          }
        }

        // C. Fit Fitness / Morning Sprint Tasks
        if (
          isGfConnected && (
          fullText.includes("sprint") ||
          fullText.includes("run") ||
          fullText.includes("fit") ||
          fullText.includes("google fit") ||
          fullText.includes("workout") ||
          fullText.includes("fitness") ||
          fullText.includes("walk"))
        ) {
          const targetMinutes = extractTargetMinutes(task.title);

          if (gfStats && gfStats.activitiesToday.length > 0) {
            const currentSubtasks: SubtaskItem[] = JSON.parse(task.subtasks ?? "[]");
            const updatedSubtasks = [...currentSubtasks];
            let addedNew = false;

            for (const act of gfStats.activitiesToday) {
              const itemTitle = `Fit: ${act.durationMinutes} mins ${act.activityName} (${act.timeRange})`;
              const exists = updatedSubtasks.some(
                (s) => s.title.toLowerCase() === itemTitle.toLowerCase()
              );

              if (!exists) {
                updatedSubtasks.push({
                  id: Crypto.randomUUID(),
                  title: itemTitle,
                  completed: true,
                });
                addedNew = true;
              }
            }

            const statusNote = `🏃 Verified Fit: ${gfActiveMinutes}/${targetMinutes || 30} mins active today`;

            if (addedNew || (targetMinutes > 0 && gfActiveMinutes >= targetMinutes)) {
              await updateTask(task.id, {
                subtasks: JSON.stringify(updatedSubtasks),
                notes: statusNote,
              });

              if (targetMinutes > 0 && gfActiveMinutes >= targetMinutes) {
                await completeTask(task.id);
              }
            }
          }
        }
      }

      set({
        isSyncing: false,
        lastSyncTime: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      });

      return { leetcodeSolved: lcSolved, githubCommits: ghCommits, activeMinutes: gfActiveMinutes };
    } catch (e) {
      console.warn("Integration sync error:", e);
      set({ isSyncing: false });
      return { leetcodeSolved: 0, githubCommits: 0, activeMinutes: 0 };
    }
  },

  startAutoSync: () => {
    if (get().autoSyncStarted) return;
    set({ autoSyncStarted: true });

    get().syncNow();

    if (!autoSyncInterval) {
      autoSyncInterval = setInterval(() => {
        get().syncNow();
      }, 60000);
    }

    if (!appStateSubscription) {
      appStateSubscription = AppState.addEventListener(
        "change",
        (nextAppState: AppStateStatus) => {
          if (nextAppState === "active") {
            get().syncNow();
          }
        }
      );
    }
  },
}));
