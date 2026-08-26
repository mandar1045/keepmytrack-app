import { useState, useEffect, useCallback, useMemo, Component, type ReactNode } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTaskStore } from "../../store/taskStore";
import { useIntegrationStore } from "../../store/integrationStore";
import { auth, db as firestoreDb } from "../../lib/firebase";
import { collection, getDocs } from "firebase/firestore";
import TaskRow from "../../components/task/TaskRow";
import DeleteTaskModal from "../../components/task/DeleteTaskModal";
import { colors } from "../../theme/tokens";
import type { Task, StudySession } from "../../db/schema";

interface DayOption {
  dateStr: string; // YYYY-MM-DD
  displayDay: string; // e.g. "20"
  displayWeekday: string; // e.g. "Thu"
  fullFormatted: string; // e.g. "Thursday, Aug 20, 2026"
  isToday: boolean;
}

/**
 * Timezone-safe local date string generator (YYYY-MM-DD)
 */
/**
 * Timezone-safe local date string generator (YYYY-MM-DD)
 */
function getLocalDateStr(dateInput?: Date | string | null): string {
  if (!dateInput) return "";
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return "";
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  } catch {
    return "";
  }
}

function HistoryScreen() {
  const router = useRouter();
  const { tasks = [], completeTask, deleteTask } = useTaskStore();
  const { leetcodeStats, githubStats, googleFitStats, syncNow } = useIntegrationStore();

  const [refreshing, setRefreshing] = useState(false);
  const [sessions, setSessions] = useState<StudySession[]>([]);

  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);

  // Generate 30-day date carousel options (Local Timezone Safe)
  const dayOptions = useMemo<DayOption[]>(() => {
    const list: DayOption[] = [];
    const today = new Date();

    for (let i = 0; i < 30; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);

      const dateStr = getLocalDateStr(d);
      const isToday = i === 0;

      const displayDay = d.getDate().toString();
      const displayWeekday = d.toLocaleDateString("en-US", { weekday: "short" });
      const fullFormatted = d.toLocaleDateString("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
        year: "numeric",
      });

      list.push({
        dateStr,
        displayDay,
        displayWeekday,
        fullFormatted,
        isToday,
      });
    }

    return list;
  }, []);

  const [selectedDateStr, setSelectedDateStr] = useState<string>(
    dayOptions[0]?.dateStr || getLocalDateStr()
  );

  // Keep selectedDateStr in sync if date changes at midnight
  useEffect(() => {
    if (dayOptions.length > 0 && !selectedDateStr) {
      setSelectedDateStr(dayOptions[0].dateStr);
    }
  }, [dayOptions, selectedDateStr]);

  const selectedDayInfo = useMemo(() => {
    return (
      dayOptions.find((d) => d.dateStr === selectedDateStr) ||
      dayOptions[0] || {
        dateStr: getLocalDateStr(),
        displayDay: "1",
        displayWeekday: "Today",
        fullFormatted: "Today",
        isToday: true,
      }
    );
  }, [dayOptions, selectedDateStr]);

  const loadData = useCallback(async () => {
    try {
      const user = auth.currentUser;
      if (user) {
        const snapshot = await getDocs(collection(firestoreDb, 'users', user.uid, 'studySessions'));
        const allSessions = snapshot.docs.map(d => d.data() as StudySession);
        setSessions(allSessions || []);
      }
    } catch (e) {
      console.warn("Failed to load history sessions:", e);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, tasks]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await syncNow();
    await loadData();
    setRefreshing(false);
  }, [loadData, syncNow]);

  // Tasks completed on selected date (Local Timezone Safe)
  const completedOnSelectedDate = useMemo(() => {
    return (tasks || []).filter((t) => {
      if (!t || t.status !== "done" || t.isDeleted) return false;
      const targetDate = t.completedAt || t.updatedAt;
      return targetDate ? getLocalDateStr(targetDate) === selectedDateStr : false;
    });
  }, [tasks, selectedDateStr]);

  // Tasks created or active on selected date (Local Timezone Safe)
  const activeOrFailedOnSelectedDate = useMemo(() => {
    const isToday = selectedDayInfo?.isToday ?? false;
    return (tasks || []).filter((t) => {
      if (!t || t.status === "done" || t.isDeleted) return false;
      const createdDate = t.createdAt ? getLocalDateStr(t.createdAt) : "";
      const dueDate = t.dueAt ? getLocalDateStr(t.dueAt) : "";

      if (isToday) {
        return createdDate === selectedDateStr || dueDate === selectedDateStr || t.lane === "daily";
      }

      // For past dates, include failed tasks or tasks created/due on that date
      return createdDate === selectedDateStr || dueDate === selectedDateStr;
    });
  }, [tasks, selectedDateStr, selectedDayInfo]);

  // Study sessions logged on selected date (Local Timezone Safe)
  const studySessionsOnSelectedDate = useMemo(() => {
    return (sessions || []).filter(
      (s) => s && s.startedAt && getLocalDateStr(s.startedAt) === selectedDateStr
    );
  }, [sessions, selectedDateStr]);

  const totalStudyMinutesOnSelectedDate = useMemo(() => {
    return studySessionsOnSelectedDate.reduce(
      (sum, s) => sum + (Number(s?.durationMinutes) || 0),
      0
    );
  }, [studySessionsOnSelectedDate]);

  // Progress percentage calculation for selected date
  const totalCommitmentsOnSelectedDate =
    completedOnSelectedDate.length + activeOrFailedOnSelectedDate.length;
  const completedCountOnSelectedDate = completedOnSelectedDate.length;

  const completionPercentage =
    totalCommitmentsOnSelectedDate > 0
      ? Math.round((completedCountOnSelectedDate / totalCommitmentsOnSelectedDate) * 100)
      : 0;

  const handlePress = (task: Task) => {
    router.push(`/task/${task.id}`);
  };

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

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={["top"]}>
      <ScrollView
        className="flex-1"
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
        {/* Header */}
        <View className="pt-4 pb-2 px-5 flex-row items-center justify-between">
          <View>
            <Text
              className="text-xs font-semibold uppercase tracking-wider text-slate-400"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              Digital Wellbeing History
            </Text>
            <Text
              className="mt-0.5 text-3xl font-bold text-slate-900"
              style={{ fontFamily: "SpaceGrotesk_700Bold" }}
            >
              Day Progress
            </Text>
          </View>

          <View className="h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 border border-indigo-100">
            <Ionicons name="calendar" size={20} color="#4F46E5" />
          </View>
        </View>

        {/* Digital Wellbeing Scrollable Date Selector */}
        <View className="mt-3 py-2">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
          >
            {dayOptions.map((item) => {
              const isSelected = item.dateStr === selectedDateStr;

              return (
                <Pressable
                  key={item.dateStr}
                  onPress={() => setSelectedDateStr(item.dateStr)}
                  className={`items-center rounded-2xl px-4 py-3 border shadow-sm ${
                    isSelected
                      ? "bg-indigo-600 border-indigo-600"
                      : "bg-white border-slate-200/80"
                  }`}
                  style={{ minWidth: 64 }}
                >
                  <Text
                    className={`text-[11px] font-bold uppercase ${
                      isSelected ? "text-indigo-200" : "text-slate-400"
                    }`}
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    {item.isToday ? "Today" : item.displayWeekday}
                  </Text>
                  <Text
                    className={`mt-1 text-lg font-bold ${
                      isSelected ? "text-white" : "text-slate-900"
                    }`}
                    style={{ fontFamily: "SpaceGrotesk_700Bold" }}
                  >
                    {item.displayDay}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Selected Date Detail Banner */}
        <View className="px-5 mt-3">
          <View className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm">
            <View className="flex-row items-center justify-between">
              <View className="flex-1">
                <Text
                  className="text-xs font-semibold uppercase tracking-wider text-indigo-600"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  {selectedDayInfo.fullFormatted}
                </Text>
                <Text
                  className="mt-1 text-2xl font-bold text-slate-900"
                  style={{ fontFamily: "SpaceGrotesk_700Bold" }}
                >
                  {completionPercentage}% Completed
                </Text>
                <Text
                  className="mt-0.5 text-xs text-slate-500 font-medium"
                  style={{ fontFamily: "Inter_500Medium" }}
                >
                  {completedCountOnSelectedDate} of {totalCommitmentsOnSelectedDate} commitments done
                </Text>
              </View>

              <View className="h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 border border-indigo-100">
                <Text
                  className="text-base font-bold text-indigo-700"
                  style={{ fontFamily: "JetBrainsMono_700Bold" }}
                >
                  {completedCountOnSelectedDate}/{totalCommitmentsOnSelectedDate}
                </Text>
              </View>
            </View>

            {/* Progress Bar */}
            <View className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <View
                className="h-full rounded-full bg-indigo-600"
                style={{ width: `${completionPercentage}%` }}
              />
            </View>
          </View>
        </View>

        {/* Day-Specific Metrics Breakdown */}
        <View className="px-5 mt-4 flex-row gap-3">
          {/* Study Time Metric */}
          <View className="flex-1 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
            <View className="flex-row items-center gap-2 mb-1">
              <Ionicons name="book" size={16} color={colors.accent.study} />
              <Text
                className="text-[11px] font-semibold uppercase text-slate-500"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Focus Time
              </Text>
            </View>
            <Text
              className="text-xl font-bold text-slate-900"
              style={{ fontFamily: "SpaceGrotesk_700Bold" }}
            >
              {Math.floor(totalStudyMinutesOnSelectedDate / 60)}h {totalStudyMinutesOnSelectedDate % 60}m
            </Text>
          </View>

          {/* Solves / Activity Metric */}
          <View className="flex-1 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
            <View className="flex-row items-center gap-2 mb-1">
              <Ionicons name="flash" size={16} color="#059669" />
              <Text
                className="text-[11px] font-semibold uppercase text-slate-500"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Tracked Solves
              </Text>
            </View>
            <Text
              className="text-xl font-bold text-slate-900"
              style={{ fontFamily: "SpaceGrotesk_700Bold" }}
            >
              {completedCountOnSelectedDate} Done
            </Text>
          </View>
        </View>

        {/* Tasks Completed On Selected Date */}
        <View className="px-5 mt-5">
          <View className="mb-2.5 flex-row items-center gap-2 px-1">
            <View className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            <Text
              className="text-xs font-semibold uppercase tracking-wider text-slate-700"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              Completed on {selectedDayInfo.displayWeekday} ({completedOnSelectedDate.length})
            </Text>
          </View>

          {completedOnSelectedDate.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              onComplete={handleComplete}
              onDelete={handleDelete}
              onPress={handlePress}
            />
          ))}

          {completedOnSelectedDate.length === 0 && (
            <View className="items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white p-5">
              <Ionicons name="sparkles-outline" size={26} color="#94A3B8" />
              <Text
                className="mt-1.5 text-xs font-medium text-slate-500"
                style={{ fontFamily: "Inter_500Medium" }}
              >
                No tasks completed on this date
              </Text>
            </View>
          )}
        </View>

        {/* Remaining / Unfulfilled Tasks On Selected Date */}
        {activeOrFailedOnSelectedDate.length > 0 && (
          <View className="px-5 mt-5">
            <View className="mb-2.5 flex-row items-center gap-2 px-1">
              <View className="h-2.5 w-2.5 rounded-full bg-slate-400" />
              <Text
                className="text-xs font-semibold uppercase tracking-wider text-slate-700"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Unfinished / Active ({activeOrFailedOnSelectedDate.length})
              </Text>
            </View>

            {activeOrFailedOnSelectedDate.map((task) => (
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
      </ScrollView>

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

class HistoryErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error("HistoryScreen caught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView className="flex-1 bg-slate-900 justify-center items-center p-6">
          <Ionicons name="warning-outline" size={48} color="#F59E0B" />
          <Text className="mt-4 text-lg font-bold text-white">History Screen</Text>
          <Text className="mt-2 text-xs text-slate-400 text-center">
            {this.state.error?.message || "An error occurred loading History data."}
          </Text>
          <Pressable
            onPress={() => this.setState({ hasError: false, error: null })}
            className="mt-6 rounded-xl bg-indigo-600 px-5 py-3"
          >
            <Text className="text-xs font-bold text-white">Reload History</Text>
          </Pressable>
        </SafeAreaView>
      );
    }

    return this.props.children;
  }
}

export default function HistoryScreenWrapper() {
  return (
    <HistoryErrorBoundary>
      <HistoryScreen />
    </HistoryErrorBoundary>
  );
}
