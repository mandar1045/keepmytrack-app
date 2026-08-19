import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

// Configure local notification behavior so alerts, sounds, and badges show up on screen
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Request notification permissions from the user.
 */
export async function requestNotificationPermissions(): Promise<boolean> {
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") {
      console.warn("Notification permissions not granted");
      return false;
    }

    if (Platform.OS === "android") {
      try {
        await Notifications.setNotificationChannelAsync("task_updates", {
          name: "Task Updates & Reminders",
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          sound: "default",
          enableVibrate: true,
          showBadge: true,
        });
      } catch (e) {
        console.warn("Error setting Android notification channel:", e);
      }
    }

    return true;
  } catch (e) {
    console.warn("Notification permission request error:", e);
    return false;
  }
}

/**
 * Send an immediate local notification (e.g. for auto-sync task completion, overdue alert, task creation)
 */
export async function sendImmediateNotification(
  title: string,
  body: string,
  taskId?: string
): Promise<string | null> {
  try {
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: taskId ? { taskId } : {},
        sound: "default",
        ...(Platform.OS === "android" && { channelId: "task_updates" }),
      },
      trigger: null, // Send immediately
    });
    return notificationId;
  } catch (e) {
    console.warn("Failed to send immediate notification:", e);
    return null;
  }
}

/**
 * Schedule a local notification for a task reminder at a specific Date & Time
 */
export async function scheduleReminder(
  taskId: string,
  title: string,
  remindAt: Date
): Promise<string | null> {
  const now = new Date();
  const secondsUntil = Math.max(
    1,
    Math.floor((remindAt.getTime() - now.getTime()) / 1000)
  );

  if (secondsUntil <= 0) return null;

  try {
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: "⏰ Task Reminder",
        body: title,
        data: { taskId },
        sound: "default",
        ...(Platform.OS === "android" && { channelId: "task_updates" }),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: secondsUntil,
      },
      identifier: `task-${taskId}`,
    });

    return notificationId;
  } catch (e) {
    console.warn("Failed to schedule task reminder:", e);
    return null;
  }
}

/**
 * Cancel a previously scheduled reminder for a task.
 */
export async function cancelReminder(taskId: string): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(`task-${taskId}`);
  } catch (e) {
    // Handle silently
  }
}

/**
 * Reschedule a reminder.
 */
export async function rescheduleReminder(
  taskId: string,
  title: string,
  newRemindAt: Date
): Promise<string | null> {
  await cancelReminder(taskId);
  return scheduleReminder(taskId, title, newRemindAt);
}
