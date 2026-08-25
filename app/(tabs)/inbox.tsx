import { useState, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTaskStore } from "../../store/taskStore";
import { useIntegrationStore } from "../../store/integrationStore";
import TaskRow from "../../components/task/TaskRow";
import DeleteTaskModal from "../../components/task/DeleteTaskModal";
import { colors, laneColors, laneLabels, type Lane } from "../../theme/tokens";
import type { Task } from "../../db/schema";

export default function InboxScreen() {
  const router = useRouter();
  const { getInboxTasks, completeTask, deleteTask, updateTask, tasks } =
    useTaskStore();
  const { leetcodeStats, githubStats, googleFitStats, syncNow } = useIntegrationStore();
  const [refreshing, setRefreshing] = useState(false);

  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);

  const inboxTasks = getInboxTasks();

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await syncNow();
    await useTaskStore.getState().hydrate();
    setRefreshing(false);
  }, [syncNow]);

  const handleComplete = async (id: string) => {
    await completeTask(id);
  };

  const handleDelete = (id: string) => {
    const target = tasks.find((t) => t.id === id);
    if (target) {
      setTaskToDelete(target);
      setDeleteModalVisible(true);
    }
  };

  const handleConfirmDelete = async () => {
    if (taskToDelete) {
      await deleteTask(taskToDelete.id);
    }
  };

  const handlePress = (task: any) => {
    router.push(`/task/${task.id}` as any);
  };

  const handleAssignLane = async (taskId: string, lane: Lane) => {
    await updateTask(taskId, { lane });
  };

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
        {/* Header */}
        <View className="pt-4 pb-2">
          <View className="flex-row items-center justify-between">
            <Text
              className="text-3xl font-bold text-slate-900"
              style={{ fontFamily: "SpaceGrotesk_700Bold" }}
            >
              Inbox
            </Text>

            <View className="flex-row items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1">
              <Text
                className="text-xs font-bold text-indigo-600"
                style={{ fontFamily: "JetBrainsMono_700Bold" }}
              >
                {inboxTasks.length}
              </Text>
              <Text
                className="text-xs font-semibold text-indigo-600"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                {inboxTasks.length === 1 ? "item" : "items"}
              </Text>
            </View>
          </View>
          <Text
            className="mt-1 text-sm text-slate-500"
            style={{ fontFamily: "Inter_400Regular" }}
          >
            Capture anything fast. Assign lanes to triage.
          </Text>
        </View>

        {/* Live Automated Activity Stream Card (LeetCode, GitHub & Google Fit) */}
        {((leetcodeStats && leetcodeStats.recentSubmissionsToday.length > 0) ||
          (githubStats && githubStats.recentCommitsToday.length > 0) ||
          (googleFitStats && googleFitStats.activitiesToday.length > 0)) && (
          <View className="mt-3 mb-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <View className="mb-2.5 flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <View className="h-6 w-6 items-center justify-center rounded-lg bg-emerald-50">
                  <Ionicons name="flash" size={14} color="#059669" />
                </View>
                <Text
                  className="text-xs font-semibold uppercase tracking-wider text-slate-700"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  Auto-Tracked Activities Today
                </Text>
              </View>
            </View>

            <View className="gap-2">
              {googleFitStats?.activitiesToday.map((act, i) => (
                <View key={i} className="flex-row items-center gap-2 rounded-xl bg-slate-50 p-2 border border-slate-100">
                  <View className="h-2 w-2 rounded-full bg-emerald-500" />
                  <Text
                    className="flex-1 text-xs text-slate-800 font-medium"
                    style={{ fontFamily: "Inter_500Medium" }}
                    numberOfLines={1}
                  >
                    Google Fit: {act.durationMinutes} mins {act.activityName} ({act.timeRange})
                  </Text>
                  <Text className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-md">
                    LOGGED
                  </Text>
                </View>
              ))}

              {leetcodeStats?.recentSubmissionsToday.map((sub, i) => (
                <View key={i} className="flex-row items-center gap-2 rounded-xl bg-slate-50 p-2 border border-slate-100">
                  <View className="h-2 w-2 rounded-full bg-amber-500" />
                  <Text
                    className="flex-1 text-xs text-slate-800 font-medium"
                    style={{ fontFamily: "Inter_500Medium" }}
                    numberOfLines={1}
                  >
                    LeetCode: {sub.title}
                  </Text>
                  <Text className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-md">
                    SOLVED
                  </Text>
                </View>
              ))}

              {githubStats?.recentCommitsToday.map((c, i) => (
                <View key={i} className="flex-row items-center gap-2 rounded-xl bg-slate-50 p-2 border border-slate-100">
                  <View className="h-2 w-2 rounded-full bg-indigo-500" />
                  <Text
                    className="flex-1 text-xs text-slate-800 font-medium"
                    style={{ fontFamily: "Inter_500Medium" }}
                    numberOfLines={1}
                  >
                    GitHub ({c.repo}): {c.message}
                  </Text>
                  <Text className="text-[10px] font-bold text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded-md">
                    PUSHED
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Task list */}
        {inboxTasks.length > 0 ? (
          <View className="mt-4">
            {inboxTasks.map((task) => (
              <View key={task.id} className="mb-2">
                <TaskRow
                  task={task}
                  onComplete={handleComplete}
                  onDelete={handleDelete}
                  onPress={handlePress}
                />

                {/* Triage Lane Chips */}
                <View className="mt-1 ml-10 flex-row gap-2">
                  <Text
                    className="self-center text-[11px] font-medium text-slate-400"
                    style={{ fontFamily: "Inter_500Medium" }}
                  >
                    Move to:
                  </Text>
                  {(["work", "study", "daily"] as Lane[]).map((lane) => (
                    <Pressable
                      key={lane}
                      onPress={() => handleAssignLane(task.id, lane)}
                      className="flex-row items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 shadow-sm active:bg-slate-50"
                    >
                      <View
                        className="mr-1.5 h-2 w-2 rounded-full"
                        style={{ backgroundColor: laneColors[lane] }}
                      />
                      <Text
                        className="text-xs font-medium text-slate-700"
                        style={{ fontFamily: "Inter_500Medium" }}
                      >
                        {laneLabels[lane]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </View>
        ) : (
          /* Empty state */
          <View className="mt-8 items-center rounded-3xl border border-slate-200/80 bg-white p-8 shadow-sm">
            <View className="mb-4 h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50">
              <Ionicons name="checkmark-done" size={32} color={colors.accent.daily} />
            </View>
            <Text
              className="text-lg font-bold text-slate-900"
              style={{ fontFamily: "SpaceGrotesk_700Bold" }}
            >
              Inbox zero reached
            </Text>
            <Text
              className="mt-1 text-center text-sm text-slate-500"
              style={{ fontFamily: "Inter_400Regular" }}
            >
              All captured items have been triaged. Great job!
            </Text>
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
