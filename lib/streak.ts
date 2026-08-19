import { db } from "../db/client";
import { dailyCheckIns, tasks as tasksTable } from "../db/schema";
import { eq } from "drizzle-orm";
import type { Lane } from "../theme/tokens";

/**
 * Helper to get local date string YYYY-MM-DD
 */
function getLocalDateStr(dateInput?: Date | string | null): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Record that a lane was touched today (for completed task activity).
 * Upserts the daily_check_ins row for today.
 */
export async function recordLaneActivity(lane: Lane): Promise<void> {
  const today = getLocalDateStr();

  try {
    const existing = await db
      .select()
      .from(dailyCheckIns)
      .where(eq(dailyCheckIns.date, today));

    if (existing.length > 0) {
      const currentLanes: Lane[] = JSON.parse(existing[0].lanesTouched);
      if (!currentLanes.includes(lane)) {
        currentLanes.push(lane);
        await db
          .update(dailyCheckIns)
          .set({ lanesTouched: JSON.stringify(currentLanes) })
          .where(eq(dailyCheckIns.date, today));
      }
    } else {
      await db.insert(dailyCheckIns).values({
        date: today,
        lanesTouched: JSON.stringify([lane]),
      });
    }
  } catch (e) {
    console.warn("Failed to record lane activity:", e);
  }
}

/**
 * Calculate current streak — strictly consecutive past days with AT LEAST ONE COMPLETED TASK/ACTIVITY.
 * Uncompleted task days break the streak.
 */
export async function getCurrentStreak(): Promise<number> {
  try {
    const allTasks = await db.select().from(tasksTable);
    const allCheckIns = await db.select().from(dailyCheckIns);

    let streak = 0;
    const today = new Date();

    for (let i = 0; i < 365; i++) {
      const checkDate = new Date(today);
      checkDate.setDate(today.getDate() - i);
      const dateStr = getLocalDateStr(checkDate);

      // Tasks completed on dateStr
      const completedOnDate = allTasks.filter((t) => {
        if (t.status !== "done") return false;
        const compDate = t.completedAt || t.updatedAt;
        if (!compDate) return false;
        return getLocalDateStr(compDate) === dateStr;
      });

      // Check-ins recorded on dateStr
      const checkIn = allCheckIns.find((c) => c.date === dateStr);
      const lanes: Lane[] = checkIn ? JSON.parse(checkIn.lanesTouched) : [];

      const hasCompletedActivity = completedOnDate.length > 0 || lanes.length > 0;

      if (hasCompletedActivity) {
        streak++;
      } else {
        // If today (i = 0) has no completed tasks yet, do not break historical streak
        if (i === 0) {
          continue;
        }
        // Past day had no completed tasks -> Break streak
        break;
      }
    }

    return streak;
  } catch (e) {
    console.warn("Failed to calculate streak:", e);
    return 0;
  }
}
