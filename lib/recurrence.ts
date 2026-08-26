/**
 * Lightweight recurrence engine for repeating tasks.
 * Supports: daily, weekdays (Mon-Fri), weekly, monthly.
 */

export type RecurrenceRule = "daily" | "weekdays" | "weekly" | "monthly";

/**
 * Calculate the next occurrence date based on a recurrence rule.
 * @param rule - The recurrence rule
 * @param fromDate - The date to calculate from (typically the current due date)
 * @returns The next occurrence date
 */
export function getNextOccurrence(
  rule: RecurrenceRule,
  fromDate: Date = new Date()
): Date {
  const now = new Date();
  // Ensure base date is at least today if fromDate is in the past
  const validFrom = fromDate && !isNaN(fromDate.getTime()) ? fromDate : now;
  const base = validFrom.getTime() < now.getTime() ? now : validFrom;
  const next = new Date(base);

  switch (rule) {
    case "daily":
      next.setDate(next.getDate() + 1);
      break;

    case "weekdays":
      next.setDate(next.getDate() + 1);
      // Skip weekends
      while (next.getDay() === 0 || next.getDay() === 6) {
        next.setDate(next.getDate() + 1);
      }
      break;

    case "weekly":
      next.setDate(next.getDate() + 7);
      break;

    case "monthly":
      next.setMonth(next.getMonth() + 1);
      break;

    default:
      // Unknown rule, advance by 1 day as fallback
      next.setDate(next.getDate() + 1);
  }

  return next;
}

/**
 * Check if a string is a valid recurrence rule.
 */
export function isValidRecurrenceRule(
  rule: string | null | undefined
): rule is RecurrenceRule {
  if (!rule) return false;
  return ["daily", "weekdays", "weekly", "monthly"].includes(rule);
}

/**
 * Get a human-readable label for a recurrence rule.
 */
export function getRecurrenceLabel(rule: RecurrenceRule): string {
  const labels: Record<RecurrenceRule, string> = {
    daily: "Every day",
    weekdays: "Weekdays",
    weekly: "Every week",
    monthly: "Every month",
  };
  return labels[rule];
}
