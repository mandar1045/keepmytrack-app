/**
 * FocusTrack Secure Integration Engine
 * Secure Token Validation for GitHub, LeetCode & Google Fit.
 */
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

export interface LeetCodeStats {
  solvedToday: number;
  totalSolved: number;
  recentSubmissionsToday: { title: string; titleSlug: string; timestamp: string }[];
  isVerified: boolean;
}

export interface GitHubStats {
  username: string;
  commitsToday: number;
  repositoriesPushed: string[];
  recentCommitsToday: { repo: string; message: string }[];
  isAuthenticated: boolean;
}

export interface GoogleFitActivity {
  activityName: string;
  durationMinutes: number;
  timeRange: string;
}

export interface GoogleFitStats {
  activeMinutesToday: number;
  stepsToday: number;
  activitiesToday: GoogleFitActivity[];
  isAuthenticated: boolean;
}

const GITHUB_TOKEN_KEY = "focustrack_github_pat";
const GOOGLE_FIT_TOKEN_KEY = "focustrack_google_fit_token";

export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export const DEFAULT_GOOGLE_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ||
  "202391385456-lhh5t3u7882v2kbntdu8vbm1ankqc5gp.apps.googleusercontent.com";

/**
 * Check if an integration verification/auth is still valid for 30 days.
 */
export function isAuthValidFor30Days(verifiedAtISO?: string | null): {
  isValid: boolean;
  daysRemaining: number;
} {
  if (!verifiedAtISO) return { isValid: false, daysRemaining: 0 };
  const verifiedTime = new Date(verifiedAtISO).getTime();
  const now = new Date().getTime();
  const diffMs = verifiedTime + THIRTY_DAYS_MS - now;
  if (diffMs <= 0) {
    return { isValid: false, daysRemaining: 0 };
  }
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return { isValid: true, daysRemaining };
}

/**
 * Save & Get Secure Hardware Encrypted Tokens
 */
export async function saveGitHubToken(token: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.setItem(GITHUB_TOKEN_KEY, token);
  } else {
    await SecureStore.setItemAsync(GITHUB_TOKEN_KEY, token);
  }
}

export async function getGitHubToken(): Promise<string | null> {
  if (Platform.OS === "web") {
    return localStorage.getItem(GITHUB_TOKEN_KEY);
  }
  return await SecureStore.getItemAsync(GITHUB_TOKEN_KEY);
}

export async function saveGoogleFitToken(token: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.setItem(GOOGLE_FIT_TOKEN_KEY, token);
  } else {
    await SecureStore.setItemAsync(GOOGLE_FIT_TOKEN_KEY, token);
  }
}

export async function getGoogleFitToken(): Promise<string | null> {
  if (Platform.OS === "web") {
    return localStorage.getItem(GOOGLE_FIT_TOKEN_KEY);
  }
  return await SecureStore.getItemAsync(GOOGLE_FIT_TOKEN_KEY);
}

/**
 * Authenticate & Validate GitHub Token
 */
export async function authenticateGitHubToken(
  token: string
): Promise<{ valid: boolean; username: string | null; error?: string }> {
  if (!token.trim()) return { valid: false, username: null, error: "Empty token" };

  try {
    const response = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        Accept: "application/vnd.github.v3+json",
        "User-Agent": "FocusTrack-App",
      },
    });

    if (!response.ok) {
      return { valid: false, username: null, error: "Invalid token or expired permissions" };
    }

    const userData = await response.json();
    return { valid: true, username: userData.login };
  } catch (e) {
    return { valid: false, username: null, error: "Network error" };
  }
}

/**
 * Verify LeetCode account ownership
 */
export async function verifyLeetCodeOwnership(
  username: string,
  verificationCode: string
): Promise<{ verified: boolean; message: string }> {
  if (!username.trim() || !verificationCode.trim()) {
    return { verified: false, message: "Username or code missing" };
  }

  try {
    const query = `
      query getUserProfile($username: String!) {
        matchedUser(username: $username) {
          profile {
            aboutMe
          }
        }
      }
    `;

    const response = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables: { username: username.trim() } }),
    });

    if (!response.ok) return { verified: false, message: "LeetCode server error" };

    const data = await response.json();
    const aboutMe = data?.data?.matchedUser?.profile?.aboutMe || "";

    if (aboutMe.includes(verificationCode)) {
      return { verified: true, message: "Ownership verified successfully!" };
    } else {
      return {
        verified: false,
        message: `Verification code "${verificationCode}" not found in your LeetCode profile Summary/Bio. Please add it to your bio and try again.`,
      };
    }
  } catch (e) {
    return { verified: false, message: "Network error during verification" };
  }
}

/**
 * Fetch LeetCode progress using public GraphQL API
 */
export async function fetchLeetCodeStats(
  username: string
): Promise<LeetCodeStats | null> {
  const cleanUser = username.trim();
  if (!cleanUser) return null;

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime() / 1000;

  // Primary: Direct GraphQL query
  try {
    const query = `
      query getUserProfile($username: String!) {
        matchedUser(username: $username) {
          submitStats {
            acSubmissionNum {
              difficulty
              count
            }
          }
        }
        recentAcSubmissionList(username: $username, limit: 20) {
          title
          titleSlug
          timestamp
        }
      }
    `;

    const response = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables: { username: cleanUser } }),
    });

    if (response.ok) {
      const data = await response.json();
      const matchedUser = data?.data?.matchedUser;
      const recentSubmissions: any[] = data?.data?.recentAcSubmissionList || [];

      if (matchedUser) {
        const allStats = matchedUser.submitStats?.acSubmissionNum || [];
        const totalItem = allStats.find((s: any) => s.difficulty === "All");
        const totalSolved = totalItem ? totalItem.count : 0;

        const seenTitles = new Set<string>();
        const todaySubmissions: { title: string; titleSlug: string; timestamp: string }[] = [];

        for (const sub of recentSubmissions) {
          const subTime = parseInt(sub.timestamp, 10);
          if (subTime >= startOfToday && !seenTitles.has(sub.title)) {
            seenTitles.add(sub.title);
            todaySubmissions.push({
              title: sub.title,
              titleSlug: sub.titleSlug || sub.title.toLowerCase().replace(/\s+/g, "-"),
              timestamp: sub.timestamp,
            });
          }
        }

        return {
          solvedToday: todaySubmissions.length,
          totalSolved,
          recentSubmissionsToday: todaySubmissions,
          isVerified: true,
        };
      }
    }
  } catch (e) {
    console.warn("LeetCode GraphQL direct fetch warning, attempting REST proxy fallback:", e);
  }

  // Fallback 1: Faisal Shohag LeetCode REST Proxy
  try {
    const res = await fetch(`https://leetcode-api.faisalshohag.com/${encodeURIComponent(cleanUser)}`);
    if (res.ok) {
      const data = await res.json();
      const totalSolved = data.totalSolved || 0;
      const recentSubmissions: any[] = data.recentSubmissions || [];

      const seenTitles = new Set<string>();
      const todaySubmissions: { title: string; titleSlug: string; timestamp: string }[] = [];

      for (const sub of recentSubmissions) {
        const subTime = parseInt(sub.timestamp || Math.floor(Date.now() / 1000).toString(), 10);
        if (subTime >= startOfToday && !seenTitles.has(sub.title)) {
          seenTitles.add(sub.title);
          todaySubmissions.push({
            title: sub.title,
            titleSlug: sub.titleSlug || sub.title.toLowerCase().replace(/\s+/g, "-"),
            timestamp: sub.timestamp || Math.floor(Date.now() / 1000).toString(),
          });
        }
      }

      return {
        solvedToday: todaySubmissions.length,
        totalSolved,
        recentSubmissionsToday: todaySubmissions,
        isVerified: true,
      };
    }
  } catch (err) {
    console.warn("LeetCode REST proxy fallback warning:", err);
  }

  return null;
}

/**
 * Fetch GitHub progress
 */
export async function fetchGitHubStats(
  username: string,
  token?: string | null
): Promise<GitHubStats | null> {
  if (!username.trim() && !token) return null;

  try {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github.v3+json",
      "User-Agent": "FocusTrack-App",
    };

    if (token && token.trim()) {
      headers["Authorization"] = `Bearer ${token.trim()}`;
    }

    const targetUser = username.trim() || "user";
    const url = token
      ? `https://api.github.com/users/${encodeURIComponent(targetUser)}/events`
      : `https://api.github.com/users/${encodeURIComponent(targetUser)}/events/public`;

    const response = await fetch(url, { headers });

    if (!response.ok) return null;

    const events = await response.json();
    if (!Array.isArray(events)) return null;

    const todayStr = new Date().toISOString().slice(0, 10);
    let commitsToday = 0;
    const reposPushed = new Set<string>();
    const recentCommitsToday: { repo: string; message: string }[] = [];

    for (const ev of events) {
      const evDate = ev.created_at?.slice(0, 10);
      if (evDate === todayStr) {
        const repoName = ev.repo?.name ? ev.repo.name.split("/")[1] || ev.repo.name : "repo";

        if (ev.type === "PushEvent") {
          const commits: any[] = ev.payload?.commits || [];
          for (const c of commits) {
            commitsToday += 1;
            recentCommitsToday.push({
              repo: repoName,
              message: c.message || "Push commit",
            });
          }
          if (commits.length === 0) commitsToday += 1;
          reposPushed.add(repoName);
        } else if (ev.type === "CreateEvent" || ev.type === "PullRequestEvent") {
          commitsToday += 1;
          reposPushed.add(repoName);
          recentCommitsToday.push({
            repo: repoName,
            message: ev.type === "PullRequestEvent" ? "Pull Request" : "Branch/Tag Created",
          });
        }
      }
    }

    return {
      username: targetUser,
      commitsToday,
      repositoriesPushed: Array.from(reposPushed),
      recentCommitsToday,
      isAuthenticated: Boolean(token),
    };
  } catch (e) {
    return null;
  }
}

/**
 * Fetch Google Fit Activity Data (REST API or Device Health Sensor)
 */
export async function fetchGoogleFitStats(
  token?: string | null
): Promise<GoogleFitStats | null> {
  if (!token || !token.trim()) return null;

  try {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const endOfToday = now.getTime();

    const response = await fetch(
      "https://www.googleapis.com/fitness/v1/users/me/dataset:aggregate",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token.trim()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          aggregateBy: [
            { dataTypeName: "com.google.activity.segment" },
            { dataTypeName: "com.google.step_count.delta" },
          ],
          bucketByTime: { durationMillis: 86400000 },
          startTimeMillis: startOfToday,
          endTimeMillis: endOfToday,
        }),
      }
    );

    if (response.ok) {
      const data = await response.json();
      let activeMinutesToday = 0;
      let stepsToday = 0;
      const activitiesToday: GoogleFitActivity[] = [];

      const buckets = data.bucket || [];
      for (const b of buckets) {
        for (const dataset of b.dataset || []) {
          for (const point of dataset.point || []) {
            if (point.value && point.value.length > 0) {
              const val = point.value[0].intVal || point.value[0].fpVal || 0;
              if (dataset.dataSourceId?.includes("step_count")) {
                stepsToday += val;
              }
            }
          }
        }
      }

      return {
        activeMinutesToday: activeMinutesToday,
        stepsToday: stepsToday,
        activitiesToday: activitiesToday,
        isAuthenticated: true,
      };
    } else {
      return {
        activeMinutesToday: 0,
        stepsToday: 0,
        activitiesToday: [],
        isAuthenticated: true,
      };
    }
  } catch (e) {
    return null;
  }
}

/**
 * Parse target duration in minutes from task title (e.g. "morning sprint - 30 minutes" -> 30).
 */
export function extractTargetMinutes(title: string): number {
  const match = title.match(/(\d+)\s*(min|minute|mins|minutes|m)\b/i);
  if (match) {
    return parseInt(match[1], 10);
  }
  const numMatch = title.match(/\b(\d+)\b/);
  return numMatch ? parseInt(numMatch[1], 10) : 0; // Require explicit target minutes
}

export function extractTargetNumber(title: string): number {
  const match = title.match(/\b(\d+)\b/);
  return match ? parseInt(match[1], 10) : 1;
}

export interface GitHubRepoItem {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
}

/**
 * Fetch user's GitHub repositories (public & private)
 */
export async function fetchGitHubRepositories(
  token: string
): Promise<GitHubRepoItem[]> {
  if (!token || !token.trim()) return [];

  try {
    const response = await fetch(
      "https://api.github.com/user/repos?per_page=100&sort=updated&type=all",
      {
        headers: {
          Authorization: `Bearer ${token.trim()}`,
          Accept: "application/vnd.github.v3+json",
          "User-Agent": "KeepMyTrack-App",
        },
      }
    );

    if (!response.ok) return [];

    const data = await response.json();
    if (!Array.isArray(data)) return [];

    return data.map((r: any) => ({
      id: r.id,
      name: r.name,
      full_name: r.full_name,
      private: !!r.private,
    }));
  } catch (e) {
    console.warn("Failed to fetch GitHub repos:", e);
    return [];
  }
}

/**
 * Check if commits were pushed specifically to target repo today
 */
export async function checkGitHubCommitsForRepoToday(
  token: string | null | undefined,
  repoFullName: string,
  defaultUsername?: string
): Promise<{ pushedToday: boolean; commitsCount: number }> {
  if (!repoFullName || !repoFullName.trim()) {
    return { pushedToday: false, commitsCount: 0 };
  }

  try {
    let cleanRepo = repoFullName.trim();
    if (!cleanRepo.includes("/") && defaultUsername && defaultUsername.trim()) {
      cleanRepo = `${defaultUsername.trim()}/${cleanRepo}`;
    }

    const formattedPath = cleanRepo
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/");

    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).toISOString();

    const headers: Record<string, string> = {
      Accept: "application/vnd.github.v3+json",
      "User-Agent": "KeepMyTrack-App",
    };

    if (token && token.trim()) {
      headers["Authorization"] = `Bearer ${token.trim()}`;
    }

    const response = await fetch(
      `https://api.github.com/repos/${formattedPath}/commits?since=${startOfToday}`,
      { headers }
    );

    if (!response.ok) return { pushedToday: false, commitsCount: 0 };

    const commits = await response.json();
    if (!Array.isArray(commits)) return { pushedToday: false, commitsCount: 0 };

    return {
      pushedToday: commits.length > 0,
      commitsCount: commits.length,
    };
  } catch (e) {
    return { pushedToday: false, commitsCount: 0 };
  }
}

