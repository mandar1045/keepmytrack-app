import { useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  Animated,
  PanResponder,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { colors, laneColors, laneBgLight, type Lane } from "../../theme/tokens";
import type { Task } from "../../db/schema";
import { useIntegrationStore } from "../../store/integrationStore";
import { useTaskStore } from "../../store/taskStore";

interface TaskRowProps {
  task: Task;
  onComplete: (id: string) => void;
  onDelete?: (id: string) => void;
  onPress?: (task: Task) => void;
  showDueTime?: boolean;
}

export default function TaskRow({
  task,
  onComplete,
  onDelete,
  onPress,
  showDueTime = false,
}: TaskRowProps) {
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const strikeAnim = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const isCompleting = useRef(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const laneColor = task.lane
    ? laneColors[task.lane as Lane]
    : colors.text.muted;
  const laneBg = task.lane ? laneBgLight[task.lane as Lane] : "#F8FAFC";

  const isAutoTracked = (() => {
    if (task.githubRepo) return true;
    const text = `${task.title} ${task.notes || ""}`.toLowerCase();
    return (
      text.includes("leetcode") ||
      text.includes("dsa") ||
      text.includes("github") ||
      text.includes("commit") ||
      text.includes("push code") ||
      text.includes("sprint") ||
      text.includes("google fit")
    );
  })();

  const isOverdue =
    task.dueAt && new Date(task.dueAt) < new Date() && task.status !== "done";

  const formatDueTime = (dueAt: string) => {
    const d = new Date(dueAt);
    const now = new Date();
    const isToday =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();

    if (isToday) {
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }

    const diffDays = Math.ceil(
      (d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays < 0) return `${Math.abs(diffDays)}d overdue`;
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Tomorrow";
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  };

  const handleManualSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const { syncNow } = useIntegrationStore.getState();
      await syncNow();
      const updatedTask = useTaskStore.getState().tasks.find((t) => t.id === task.id);

      if (updatedTask?.status === "done") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert(
          "🎉 Sync Successful!",
          `Activity verified for "${task.title}". Task marked completed!`
        );
      } else {
        const repoName = task.githubRepo || "target repository";
        Alert.alert(
          "🔄 Task Sync Checked",
          `Checked GitHub/LeetCode for "${task.title}".\n\nNo new commits/solves detected today for ${repoName}.\n\nIf you pushed changes, verify the push succeeded on GitHub!`,
          [
            { text: "OK" },
            {
              text: "Force Complete Task",
              style: "destructive",
              onPress: () => onComplete(task.id),
            },
          ]
        );
      }
    } catch (err) {
      Alert.alert("Sync Warning", "Could not check integration activity right now.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleComplete = () => {
    if (isAutoTracked && task.status !== "done") {
      Alert.alert(
        "⚡ Task Sync Options",
        `Select action for "${task.title}":`,
        [
          {
            text: isSyncing ? "Syncing..." : "🔄 Sync Now",
            onPress: handleManualSync,
          },
          {
            text: "✓ Force Complete",
            onPress: () => {
              if (isCompleting.current) return;
              isCompleting.current = true;
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onComplete(task.id);
            },
          },
          { text: "Cancel", style: "cancel" },
        ]
      );
      return;
    }
    if (task.status === "done") return;
    if (isCompleting.current) return;
    isCompleting.current = true;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    Animated.sequence([
      Animated.timing(strikeAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: false,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onComplete(task.id);
    });
  };

  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gs) =>
      Math.abs(gs.dx) > 15 && Math.abs(gs.dy) < 20,
    onPanResponderMove: (_, gs) => {
      translateX.setValue(gs.dx);
    },
    onPanResponderRelease: (_, gs) => {
      if (gs.dx > 80) {
        if (isAutoTracked && task.status !== "done") {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
          handleComplete();
        } else {
          Animated.timing(translateX, {
            toValue: 400,
            duration: 200,
            useNativeDriver: true,
          }).start(() => handleComplete());
        }
      } else if (gs.dx < -80 && onDelete) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        Animated.timing(translateX, {
          toValue: -400,
          duration: 200,
          useNativeDriver: true,
        }).start(() => onDelete(task.id));
      } else {
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      }
    },
  });

  const strikeWidth = strikeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });

  return (
    <View className="relative mb-2 overflow-hidden rounded-2xl">
      {/* Swipe background indicators */}
      <View className="absolute inset-0 flex-row rounded-2xl">
        <View className="flex-1 items-start justify-center bg-emerald-100 pl-5">
          <Ionicons name="checkmark-circle-sharp" size={22} color={colors.accent.daily} />
        </View>
        <View className="flex-1 items-end justify-center bg-red-100 pr-5">
          <Ionicons name="trash-sharp" size={22} color={colors.danger} />
        </View>
      </View>

      <Animated.View
        style={{
          opacity: fadeAnim,
          transform: [{ translateX }],
        }}
        {...panResponder.panHandlers}
      >
        <Pressable
          onPress={() => onPress?.(task)}
          className={`flex-row items-center rounded-2xl border px-4 py-3.5 shadow-sm active:bg-slate-50 ${
            task.status === "failed"
              ? "border-red-200 bg-red-50/40"
              : "border-slate-200/80 bg-white"
          }`}
        >
          {/* Lane color bar indicator */}
          <View
            className="mr-3.5 h-9 w-1 rounded-full"
            style={{
              backgroundColor:
                task.status === "done"
                  ? colors.accent.daily
                  : task.status === "failed"
                  ? colors.danger
                  : laneColor,
            }}
          />

          {/* Checkbox */}
          <Pressable
            onPress={handleComplete}
            className="mr-3.5 h-6 w-6 items-center justify-center rounded-full border"
            style={{
              borderColor:
                task.status === "done"
                  ? colors.accent.daily
                  : task.status === "failed"
                  ? colors.danger
                  : isAutoTracked
                  ? "#F59E0B"
                  : "#CBD5E1",
              backgroundColor:
                task.status === "done"
                  ? colors.accent.daily
                  : task.status === "failed"
                  ? "#FEE2E2"
                  : isAutoTracked
                  ? "#FEF3C7"
                  : "transparent",
            }}
          >
            {task.status === "done" && (
              <Ionicons name="checkmark-sharp" size={14} color="#FFFFFF" />
            )}
            {task.status === "failed" && (
              <Ionicons name="close" size={14} color={colors.danger} />
            )}
            {task.status !== "done" && task.status !== "failed" && isAutoTracked && (
              <Ionicons name="flash-sharp" size={12} color="#D97706" />
            )}
          </Pressable>

          {/* Title & Metadata */}
          <View className="flex-1">
            <View className="relative">
              <Text
                className={`text-[15px] ${
                  task.status === "done"
                    ? "text-slate-600 font-medium"
                    : "text-slate-900 font-medium"
                }`}
                style={{
                  fontFamily: "Inter_500Medium",
                }}
                numberOfLines={1}
              >
                {task.title}
              </Text>
            </View>

            {/* Subtext info */}
            <View className="mt-1 flex-row flex-wrap items-center gap-1.5">
              {/* Completed DONE badge */}
              {task.status === "done" && (
                <View className="rounded-md bg-emerald-50 px-1.5 py-0.5 border border-emerald-200/80">
                  <Text className="text-[10px] font-bold text-emerald-700 uppercase">✓ DONE</Text>
                </View>
              )}

              {/* Missed / Failed badge */}
              {/* Missed / Failed badge */}
              {/* Missed / Failed badge */}
              {task.status === "failed" && (
                <View className="rounded-md bg-red-100 px-1.5 py-0.5 border border-red-200">
                  <Text className="text-[10px] font-bold text-red-700 uppercase">MISSED GOAL</Text>
                </View>
              )}

              {/* Priority badge */}
              {task.priority === "high" && (
                <View className="rounded-md bg-red-50 px-1.5 py-0.5 border border-red-200/60">
                  <Text className="text-[10px] font-bold text-red-600 uppercase">HIGH</Text>
                </View>
              )}

              {/* Due time */}
              {showDueTime && task.dueAt && (
                <View
                  className={`rounded-md px-2 py-0.5 ${
                    isOverdue ? "bg-red-50 border border-red-200/60" : "bg-slate-100"
                  }`}
                >
                  <Text
                    className={`text-xs ${
                      isOverdue ? "font-semibold text-red-600" : "text-slate-500"
                    }`}
                    style={{ fontFamily: "JetBrainsMono_500Medium" }}
                  >
                    {formatDueTime(task.dueAt)}
                  </Text>
                </View>
              )}

              {/* Subtasks progress badge */}
              {(() => {
                try {
                  let items: any[] = [];
                  if (typeof task.subtasks === "string") {
                    items = JSON.parse(task.subtasks);
                  } else if (Array.isArray(task.subtasks)) {
                    items = task.subtasks;
                  }
                  if (!Array.isArray(items) || items.length === 0) return null;
                  const doneCount = items.filter((s) => s?.completed).length;
                  return (
                    <View className="flex-row items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5">
                      <Ionicons name="checkbox-outline" size={12} color="#64748B" />
                      <Text
                        className="text-xs font-medium text-slate-600"
                        style={{ fontFamily: "JetBrainsMono_500Medium" }}
                      >
                        {doneCount}/{items.length}
                      </Text>
                    </View>
                  );
                } catch {
                  return null;
                }
              })()}

              {/* Recurrence rule */}
              {task.recurrenceRule && (
                <View className="flex-row items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5">
                  <Ionicons name="repeat" size={12} color={colors.accent.work} />
                  <Text
                    className="text-xs capitalize text-indigo-600"
                    style={{ fontFamily: "Inter_500Medium" }}
                  >
                    {task.recurrenceRule}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Dedicated Manual Sync Button for Auto-Tracked Pending Tasks */}
          {isAutoTracked && task.status !== "done" && (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                handleManualSync();
              }}
              disabled={isSyncing}
              className="mr-2 flex-row items-center gap-1 rounded-lg bg-amber-500 border border-amber-600 px-2.5 py-1 shadow-sm active:bg-amber-600"
            >
              <Ionicons name="sync" size={12} color="#FFFFFF" />
              <Text
                className="text-[11px] font-bold text-white"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                {isSyncing ? "Syncing..." : "Sync"}
              </Text>
            </Pressable>
          )}

          {/* Chevron / Indicator */}
          <Ionicons name="chevron-forward" size={16} color="#CBD5E1" />
        </Pressable>
      </Animated.View>
    </View>
  );
}
