import { useEffect, useState, useCallback } from "react";
import { View, Text, ScrollView, RefreshControl, Pressable, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTaskStore } from "../../store/taskStore";
import { useProjectStore } from "../../store/projectStore";
import { useIntegrationStore } from "../../store/integrationStore";
import { useUserStore } from "../../store/userStore";
import { auth, db as firestoreDb } from "../../lib/firebase";
import { collection, getDocs } from "firebase/firestore";
import TaskRow from "../../components/task/TaskRow";
import QuickAddSheet from "../../components/task/QuickAddSheet";
import DeleteTaskModal from "../../components/task/DeleteTaskModal";
import { colors, laneLabels, type Lane } from "../../theme/tokens";
import type { Task } from "../../db/schema";
import { getCurrentStreak } from "../../lib/streak";

const isTodayLocal = (dateString?: string | null) => {
  if (!dateString) return false;
  const d = new Date(dateString);
  const now = new Date();
  return (
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear()
  );
};

export default function TodayScreen() {
  const router = useRouter();
  const { userName, userFocus, avatarUri, loadUserProfile } = useUserStore();
  const {
    getOverdueTasks,
    completeTask,
    deleteTask,
    checkOverdueCommitments,
    tasks,
  } = useTaskStore();
  const { leetcodeStats, githubStats, googleFitStats, lastSyncTime, syncNow } = useIntegrationStore();

  const [selectedLaneFilter, setSelectedLaneFilter] = useState<Lane | "all">("all");
  const [quickAddVisible, setQuickAddVisible] = useState(false);

  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);

  const [streakDays, setStreakDays] = useState<
    { date: string; lanesTouched: Lane[] }[]
  >([]);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      await loadUserProfile();
      await checkOverdueCommitments();

      const user = auth.currentUser;
      if (user) {
        const checkInsSnapshot = await getDocs(collection(firestoreDb, 'users', user.uid, 'dailyCheckIns'));
        const checkIns = checkInsSnapshot.docs.map(d => d.data() as { date: string, lanesTouched: string });
        
        // sort by date ascending so slice(-14) gets latest 14 days
        checkIns.sort((a, b) => a.date.localeCompare(b.date));
        
        const last14 = checkIns.slice(-14).map((c) => ({
          date: c.date,
          lanesTouched: c.lanesTouched ? JSON.parse(c.lanesTouched) as Lane[] : [],
        }));
        setStreakDays(last14);
      }

      const streak = await getCurrentStreak();
      setCurrentStreak(streak);
    } catch (e) {
      console.warn("Failed to load Today screen data:", e);
    }
  }, [checkOverdueCommitments, loadUserProfile]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await syncNow();
    await useTaskStore.getState().hydrate();
    await useProjectStore.getState().hydrate();
    await loadData();
    setRefreshing(false);
  }, [loadData, syncNow]);

  const handleComplete = async (taskId: string) => {
    await completeTask(taskId);
    await loadData();
  };

  const handleDelete = (taskId: string) => {
    const target = tasks.find((t) => t.id === taskId);
    if (target) {
      setTaskToDelete(target);
      setDeleteModalVisible(true);
    }
  };

  const handleConfirmDelete = async () => {
    if (taskToDelete) {
      await deleteTask(taskToDelete.id);
      await loadData();
    }
  };

  const handlePress = (task: Task) => {
    router.push(`/task/${task.id}`);
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return { text: "Good Morning", emoji: "☀️" };
    if (hour >= 12 && hour < 17) return { text: "Good Afternoon", emoji: "🌤️" };
    return { text: "Good Evening", emoji: "🌙" };
  };

  // 1. Remaining Active Today Tasks (Strict Local Date Filtering)
  const activeTodayTasks = tasks.filter((t) => {
    if (t.status === "done" || t.status === "failed") return false;

    if (t.dueAt) {
      const due = new Date(t.dueAt);
      const endOfToday = new Date();
      endOfToday.setHours(23, 59, 59, 999);
      if (due > endOfToday) return false;
    }

    if (t.lane === "daily") return true;
    if (isTodayLocal(t.dueAt)) return true;
    if (isTodayLocal(t.createdAt)) return true;
    return false;
  });

  // 2. Filtered Active Tasks
  const filteredActiveTasks =
    selectedLaneFilter === "all"
      ? activeTodayTasks
      : activeTodayTasks.filter((t) => t.lane === selectedLaneFilter);

  // 3. Completed Today Tasks (Strictly Completed TODAY in Local Time)
  const completedTodayTasks = tasks.filter((t) => {
    if (t.status !== "done") return false;
    return isTodayLocal(t.completedAt);
  });

  const filteredCompletedTasks =
    selectedLaneFilter === "all"
      ? completedTodayTasks
      : completedTodayTasks.filter((t) => t.lane === selectedLaneFilter);

  const overdueTasks = getOverdueTasks();
  const missedTasks = tasks.filter(
    (t) => t.status === "failed" && (isTodayLocal(t.updatedAt) || isTodayLocal(t.createdAt))
  );

  // In-scope totals matching active filters
  const currentActiveList = filteredActiveTasks;
  const currentCompletedList = filteredCompletedTasks;

  const totalTasksInScope = currentActiveList.length + currentCompletedList.length;
  const completedCountInScope = currentCompletedList.length;

  const completionPercentage =
    totalTasksInScope > 0
      ? Math.round((completedCountInScope / totalTasksInScope) * 100)
      : 0;

  const now = new Date();
  const formattedDate = now.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  const greeting = getGreeting();

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={["top"]}>
      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent.work}
          />
        }
      >
        {/* Header with Personalized Greeting & User Avatar */}
        <View className="pt-4 pb-2 flex-row items-center justify-between">
          <View className="flex-1 pr-3">
            <Text
              className="text-xs font-semibold uppercase tracking-wider text-slate-400"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              {formattedDate}
            </Text>
            <Text
              className="mt-0.5 text-2xl font-bold text-slate-900"
              style={{ fontFamily: "SpaceGrotesk_700Bold" }}
            >
              {greeting.text}, {userName || "Friend"}! {greeting.emoji}
            </Text>
            <Text
              className="mt-0.5 text-xs text-slate-500 font-medium"
              style={{ fontFamily: "Inter_500Medium" }}
              numberOfLines={1}
            >
              {userFocus || "Ready to crush your commitments today?"}
            </Text>
          </View>

          {/* Real-Time Streak Badge */}
          <View className="flex-row items-center gap-1.5 rounded-full bg-orange-50 px-3.5 py-1.5 border border-orange-200/60 shadow-sm">
            <Ionicons name="flame" size={18} color="#EA580C" />
            <Text
              className="text-xs font-bold text-orange-700"
              style={{ fontFamily: "JetBrainsMono_700Bold" }}
            >
              {currentStreak} Days
            </Text>
          </View>
        </View>

        {/* Hero Focus & Dynamic Completion Gauge Card */}
        <View className="mt-3 rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm">
          <View className="flex-row items-center justify-between">
            <View className="flex-1">
              <Text
                className="text-xs font-semibold uppercase tracking-wider text-indigo-600"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Daily Goal Progress
              </Text>
              <Text
                className="mt-1 text-2xl font-bold text-slate-900"
                style={{ fontFamily: "SpaceGrotesk_700Bold" }}
              >
                {completedCountInScope} of {totalTasksInScope} Done
              </Text>
              <Text
                className="mt-0.5 text-xs text-slate-500 font-medium"
                style={{ fontFamily: "Inter_500Medium" }}
              >
                {totalTasksInScope === 0
                  ? "No commitments scheduled today"
                  : completionPercentage === 100
                  ? "🎉 Amazing! All today's commitments complete!"
                  : `${completionPercentage}% of commitments completed`}
              </Text>
            </View>

            {/* Dynamic Progress Ring Gauge */}
            <View className="h-14 w-14 items-center justify-center rounded-full bg-indigo-50 border border-indigo-200">
              <Text
                className="text-base font-bold text-indigo-600"
                style={{ fontFamily: "JetBrainsMono_700Bold" }}
              >
                {completionPercentage}%
              </Text>
            </View>
          </View>

          {/* Clean Progress Bar */}
          <View className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <View
              className="h-full rounded-full bg-indigo-600"
              style={{ width: `${completionPercentage}%` }}
            />
          </View>
        </View>

        {/* Create Task Action Button Bar (Full-Width Professional Button) */}
        <View className="mt-4">
          <Pressable
            onPress={() => router.push("/task/create")}
            className="flex-row items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3.5 shadow-md shadow-indigo-500/20 active:bg-indigo-700"
          >
            <Ionicons name="add-circle" size={20} color="#FFFFFF" />
            <Text
              className="text-sm font-bold text-white tracking-wide"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              + ADD NEW COMMITMENT
            </Text>
          </Pressable>
        </View>

        {/* Overdue Commitments Alert Section */}
        {overdueTasks.length > 0 && (
          <View className="mt-4 rounded-2xl border border-rose-200 bg-rose-50/80 p-4 shadow-sm">
            <View className="flex-row items-center justify-between mb-2">
              <View className="flex-row items-center gap-2">
                <Ionicons name="alert-circle" size={18} color="#E11D48" />
                <Text
                  className="text-xs font-bold uppercase tracking-wider text-rose-700"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  Overdue Commitments ({overdueTasks.length})
                </Text>
              </View>
            </View>

            <View className="gap-2">
              {overdueTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  onComplete={handleComplete}
                  onDelete={handleDelete}
                  onPress={handlePress}
                />
              ))}
            </View>
          </View>
        )}

        {/* Failed / Missed Commitments Section */}
        {missedTasks.length > 0 && (
          <View className="mt-4 rounded-2xl border border-slate-300 bg-slate-100/90 p-4 shadow-sm">
            <View className="flex-row items-center justify-between mb-2">
              <View className="flex-row items-center gap-2">
                <Ionicons name="close-circle" size={18} color="#64748B" />
                <Text
                  className="text-xs font-bold uppercase tracking-wider text-slate-700"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  Missed / Failed Today ({missedTasks.length})
                </Text>
              </View>
            </View>

            <View className="gap-2">
              {missedTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  onComplete={handleComplete}
                  onDelete={handleDelete}
                  onPress={handlePress}
                />
              ))}
            </View>
          </View>
        )}

        {/* Filter Pills Header */}
        <View className="mt-5 mb-3">
          <Text
            className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400"
            style={{ fontFamily: "Inter_600SemiBold" }}
          >
            Filter Commitments
          </Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2">
            <Pressable
              onPress={() => setSelectedLaneFilter("all")}
              className={`rounded-full px-3.5 py-1.5 border shadow-sm ${
                selectedLaneFilter === "all"
                  ? "bg-slate-900 border-slate-900"
                  : "bg-white border-slate-200"
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  selectedLaneFilter === "all" ? "text-white" : "text-slate-600"
                }`}
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                All ({activeTodayTasks.length})
              </Text>
            </Pressable>

            {(["daily", "study", "work", "fitness"] as Lane[]).map((laneKey) => {
              const isSelected = selectedLaneFilter === laneKey;
              const count = activeTodayTasks.filter((t) => t.lane === laneKey).length;
              return (
                <Pressable
                  key={laneKey}
                  onPress={() => setSelectedLaneFilter(laneKey)}
                  className={`rounded-full px-3.5 py-1.5 border shadow-sm ${
                    isSelected ? "bg-indigo-600 border-indigo-600" : "bg-white border-slate-200"
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      isSelected ? "text-white" : "text-slate-600"
                    }`}
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    {laneLabels[laneKey]} ({count})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Active Today Commitments List */}
        <View className="mt-2">
          <View className="mb-2 flex-row items-center justify-between">
            <Text
              className="text-xs font-bold uppercase tracking-wider text-slate-400"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              Today's Commitments ({currentActiveList.length})
            </Text>
          </View>

          {currentActiveList.length === 0 ? (
            <View className="items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white p-8">
              <Ionicons name="checkmark-circle-outline" size={40} color="#94A3B8" />
              <Text
                className="mt-2 text-sm font-semibold text-slate-700"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                No active commitments
              </Text>
              <Text
                className="mt-1 text-center text-xs text-slate-400 font-medium"
                style={{ fontFamily: "Inter_400Regular" }}
              >
                Tap + ADD NEW COMMITMENT above to schedule a task
              </Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {currentActiveList.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  onComplete={handleComplete}
                  onDelete={handleDelete}
                  onPress={handlePress}
                />
              ))}
            </View>
          )}
        </View>

        {/* Completed Today Section */}
        {currentCompletedList.length > 0 && (
          <View className="mt-6">
            <View className="mb-2 flex-row items-center justify-between">
              <Text
                className="text-xs font-bold uppercase tracking-wider text-slate-400"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Completed Today ({currentCompletedList.length})
              </Text>
            </View>

            <View className="gap-2.5">
              {currentCompletedList.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  onComplete={handleComplete}
                  onDelete={handleDelete}
                  onPress={handlePress}
                />
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Quick Add Sheet Modal */}
      <QuickAddSheet
        visible={quickAddVisible}
        onClose={() => setQuickAddVisible(false)}
      />

      {/* Delete Task Password Confirmation Modal */}
      <DeleteTaskModal
        visible={deleteModalVisible}
        taskTitle={taskToDelete?.title || "Commitment"}
        onClose={() => setDeleteModalVisible(false)}
        onConfirmDelete={handleConfirmDelete}
      />
    </SafeAreaView>
  );
}
