/**
 * KeepMyTrack Design Tokens — Modern Light Theme First (Linear / Things 3 aesthetic)
 */

export const colors = {
  bg: {
    DEFAULT: "#F8FAFC", // Slate 50
    surface: "#FFFFFF", // Pure white card
    subtle: "#F1F5F9",  // Slate 100
    elevated: "#FFFFFF",
  },
  accent: {
    work: "#4F46E5",  // Indigo 600
    study: "#7C3AED", // Violet 600
    daily: "#059669", // Emerald 600
  },
  danger: "#DC2626",   // Red 600
  warning: "#D97706",  // Amber 600
  text: {
    DEFAULT: "#0F172A", // Slate 900
    secondary: "#475569", // Slate 600
    muted: "#94A3B8",   // Slate 400
  },
  border: {
    DEFAULT: "#E2E8F0", // Slate 200
    subtle: "#F1F5F9",
    focus: "#4F46E5",
  },
} as const;

export const laneColors = {
  work: colors.accent.work,
  study: colors.accent.study,
  daily: colors.accent.daily,
} as const;

export const laneBgLight = {
  work: "#EEF2FF",  // Indigo 50
  study: "#F5F3FF", // Violet 50
  daily: "#ECFDF5", // Emerald 50
} as const;

export const laneLabels = {
  work: "Work",
  study: "Study",
  daily: "Daily",
} as const;

export const statusLabels = {
  todo: "To Do",
  in_progress: "In Progress",
  blocked: "Blocked",
  done: "Done",
  failed: "Missed",
} as const;

export type Lane = keyof typeof laneColors;
export type TaskStatus = keyof typeof statusLabels;
