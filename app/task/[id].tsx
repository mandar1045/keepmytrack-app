import { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTaskStore } from "../../store/taskStore";
import { useProjectStore } from "../../store/projectStore";
import { useIntegrationStore } from "../../store/integrationStore";
import { fetchGitHubRepositories, type GitHubRepoItem } from "../../lib/integrations";
import { GitHubLogo } from "../../components/ui/BrandLogos";
import SubtaskChecklist from "../../components/task/SubtaskChecklist";
import DeleteTaskModal from "../../components/task/DeleteTaskModal";
import {
  colors,
  laneColors,
  laneLabels,
  statusLabels,
  type Lane,
  type TaskStatus,
} from "../../theme/tokens";

const lanes: (Lane | null)[] = [null, "work", "study", "daily"];
const statuses: TaskStatus[] = ["todo", "in_progress", "blocked", "done"];
const recurrenceOptions = [
  { value: null, label: "None" },
  { value: "daily", label: "Daily" },
  { value: "weekdays", label: "Weekdays" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { tasks, updateTask, deleteTask, completeTask } = useTaskStore();
  const { getActiveProjects } = useProjectStore();

  const [deleteModalVisible, setDeleteModalVisible] = useState(false);

  const task = tasks.find((t) => t.id === id);
  const allProjects = getActiveProjects();

  const [title, setTitle] = useState(task?.title ?? "");
  const [notes, setNotes] = useState(task?.notes ?? "");
  const [lane, setLane] = useState<Lane | null>((task?.lane as Lane) ?? null);
  const [status, setStatus] = useState<TaskStatus>(
    (task?.status as TaskStatus) ?? "todo"
  );
  const [priority, setPriority] = useState<"high" | "medium" | "low">(
    (task?.priority as "high" | "medium" | "low") ?? "medium"
  );
  const [projectId, setProjectId] = useState<string | null>(
    task?.projectId ?? null
  );
  const [recurrence, setRecurrence] = useState<string | null>(
    task?.recurrenceRule ?? null
  );
  const [githubRepo, setGithubRepo] = useState<string | null>(
    task?.githubRepo ?? null
  );
  const [userRepos, setUserRepos] = useState<GitHubRepoItem[]>([]);
  const { githubToken } = useIntegrationStore();
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    if (githubToken) {
      fetchGitHubRepositories(githubToken).then(setUserRepos);
    }
  }, [githubToken]);

  useEffect(() => {
    if (!task || !id) return;

    const timeout = setTimeout(() => {
      updateTask(id, {
        title: title.trim() || task.title,
        notes: notes || null,
        lane,
        status,
        priority,
        projectId,
        recurrenceRule: recurrence,
        githubRepo,
      });
    }, 500);

    return () => clearTimeout(timeout);
  }, [title, notes, lane, status, priority, projectId, recurrence, githubRepo]);

  const handleManualSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);

    try {
      const { syncNow } = useIntegrationStore.getState();
      await syncNow();
      const updatedTask = useTaskStore.getState().tasks.find((t) => t.id === id);

      if (updatedTask?.status === "done") {
        setStatus("done");
        Alert.alert(
          "🎉 Sync Successful!",
          `Activity detected for "${updatedTask.title}". Task marked completed!`,
          [{ text: "Great!", onPress: () => router.back() }]
        );
      } else {
        const repoName = githubRepo || task?.githubRepo || "target repository";
        Alert.alert(
          "🔄 Task Sync Checked",
          `Checked integration activity for "${task?.title}".\n\nNo new commits/solves detected today for ${repoName}.\n\nIf you pushed changes, verify the push succeeded on GitHub!`,
          [
            { text: "OK" },
            {
              text: "Force Complete Task",
              style: "destructive",
              onPress: async () => {
                await completeTask(id!);
                router.back();
              },
            },
          ]
        );
      }
    } catch (e) {
      Alert.alert("Sync Warning", "Could not check integration activity right now.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDelete = () => {
    setDeleteModalVisible(true);
  };

  const handleConfirmDelete = async () => {
    if (id) {
      await deleteTask(id);
      router.back();
    }
  };

  const handleToggleComplete = async () => {
    if (status === "done") {
      setStatus("todo");
      await updateTask(id!, { status: "todo", completedAt: null });
    } else {
      await completeTask(id!);
      router.back();
    }
  };

  if (!task) {
    return (
      <SafeAreaView className="flex-1 bg-slate-50 items-center justify-center">
        <Text
          className="text-base text-slate-500"
          style={{ fontFamily: "Inter_400Regular" }}
        >
          Task not found
        </Text>
        <Pressable onPress={() => router.back()} className="mt-4">
          <Text
            className="text-sm font-semibold text-indigo-600"
            style={{ fontFamily: "Inter_600SemiBold" }}
          >
            Go back
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const relevantProjects = lane
    ? allProjects.filter(
        (p) => p.lane === lane || p.lane === "work" || p.lane === "study"
      )
    : allProjects;

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={["top"]}>
      {/* Top Action Bar */}
      <View className="flex-row items-center justify-between border-b border-slate-200/80 bg-white px-4 py-3">
        <Pressable
          onPress={() => router.back()}
          className="h-9 w-9 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200"
        >
          <Ionicons name="chevron-back" size={20} color="#0F172A" />
        </Pressable>

        <View className="flex-row items-center gap-2">
          {Boolean(
            githubRepo ||
            task?.githubRepo ||
            (task?.notes || "").toLowerCase().includes("auto-tracked") ||
            (task?.notes || "").toLowerCase().includes("github") ||
            (task?.title || "").toLowerCase().includes("github") ||
            (task?.title || "").toLowerCase().includes("leetcode") ||
            (task?.title || "").toLowerCase().includes("google fit")
          ) && status !== "done" ? (
            <View className="flex-row items-center gap-1.5">
              <Pressable
                onPress={handleManualSync}
                disabled={isSyncing}
                className="h-9 flex-row items-center gap-1.5 rounded-full px-3.5 bg-amber-500 border border-amber-600 shadow-sm active:bg-amber-600"
              >
                <Ionicons name="sync" size={14} color="#FFFFFF" />
                <Text
                  className="text-xs font-bold text-white"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  {isSyncing ? "Syncing..." : "Sync Task Now"}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleToggleComplete}
                className="h-9 flex-row items-center gap-1 rounded-full px-3 bg-slate-100 border border-slate-200 shadow-sm active:bg-slate-200"
              >
                <Ionicons name="checkmark-sharp" size={14} color="#475569" />
                <Text
                  className="text-xs font-semibold text-slate-700"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  Force Complete
                </Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={handleToggleComplete}
              className={`h-9 flex-row items-center gap-1.5 rounded-full px-4 border shadow-sm active:opacity-80 ${
                status === "done"
                  ? "bg-slate-100 border-slate-200"
                  : "bg-emerald-600 border-emerald-600"
              }`}
            >
              <Ionicons
                name={status === "done" ? "arrow-undo-outline" : "checkmark-sharp"}
                size={15}
                color={status === "done" ? "#475569" : "#FFFFFF"}
              />
              <Text
                className={`text-xs font-semibold ${
                  status === "done" ? "text-slate-700" : "text-white"
                }`}
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                {status === "done" ? "Mark Incomplete" : "Complete Task"}
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={handleDelete}
            className="h-9 w-9 items-center justify-center rounded-full bg-red-50 border border-red-200/80 active:bg-red-100"
          >
            <Ionicons name="trash-outline" size={17} color="#DC2626" />
          </Pressable>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "padding"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 20}
        className="flex-1"
      >
        <ScrollView
          className="flex-1 px-5 pt-5"
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Main Title Input (Linear / Notion Seamless Canvas) */}
          <View className="mb-4">
            <TextInput
              className="text-2xl font-bold text-slate-900"
              style={{ fontFamily: "SpaceGrotesk_700Bold" }}
              value={title}
              onChangeText={setTitle}
              placeholder="Task title..."
              placeholderTextColor="#94A3B8"
              multiline
            />
          </View>

          {/* Properties & Attributes Grid (Linear Style) */}
          <View className="mb-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <Text
              className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              Task Attributes
            </Text>

            <View className="gap-3.5">
              {/* Status Row */}
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <Ionicons name="ellipse-outline" size={16} color="#64748B" />
                  <Text
                    className="text-xs font-semibold text-slate-600"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Status
                  </Text>
                </View>

                <View className="flex-row gap-1.5 flex-wrap justify-end">
                  {statuses.map((s) => {
                    const isAutoTrackedTask = Boolean(
                      githubRepo ||
                      task?.githubRepo ||
                      (task?.notes || "").toLowerCase().includes("auto-tracked") ||
                      (task?.notes || "").toLowerCase().includes("github") ||
                      (task?.title || "").toLowerCase().includes("github") ||
                      (task?.title || "").toLowerCase().includes("leetcode") ||
                      (task?.title || "").toLowerCase().includes("google fit")
                    );

                    // Disable manual completion for pending auto-tracked tasks
                    if (isAutoTrackedTask && s === "done" && status !== "done") {
                      return null;
                    }

                    const isSelected = status === s;
                    const statusColorsMap: Record<TaskStatus, string> = {
                      todo: "#64748B",
                      in_progress: colors.accent.work,
                      blocked: "#D97706",
                      done: colors.accent.daily,
                      failed: "#DC2626",
                    };
                    const chipColor = statusColorsMap[s];

                    return (
                      <Pressable
                        key={s}
                        onPress={() => setStatus(s)}
                        className="rounded-lg px-2.5 py-1"
                        style={{
                          backgroundColor: isSelected ? `${chipColor}15` : "#F8FAFC",
                          borderWidth: 1,
                          borderColor: isSelected ? chipColor : "#E2E8F0",
                        }}
                      >
                        <Text
                          className="text-[11px] font-semibold"
                          style={{
                            fontFamily: "Inter_600SemiBold",
                            color: isSelected ? chipColor : "#64748B",
                          }}
                        >
                          {statusLabels[s]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Auto-Sync Banner for pending auto-tracked tasks */}
              {Boolean(
                githubRepo ||
                task?.githubRepo ||
                (task?.notes || "").toLowerCase().includes("auto-tracked") ||
                (task?.notes || "").toLowerCase().includes("github") ||
                (task?.title || "").toLowerCase().includes("github") ||
                (task?.title || "").toLowerCase().includes("leetcode")
              ) && status !== "done" && (
                <View className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex-col gap-2">
                  <View className="flex-row items-center gap-2">
                    <Ionicons name="sync" size={16} color="#D97706" />
                    <Text
                      className="flex-1 text-[11px] font-medium text-amber-800"
                      style={{ fontFamily: "Inter_500Medium" }}
                    >
                      ⚡ Integrated Task: Auto-sync checks GitHub/LeetCode, or trigger manual sync below.
                    </Text>
                  </View>
                  <View className="flex-row gap-2 justify-end pt-1">
                    <Pressable
                      onPress={handleManualSync}
                      disabled={isSyncing}
                      className="rounded-lg bg-amber-500 px-3 py-1.5 flex-row items-center gap-1 active:bg-amber-600 shadow-sm"
                    >
                      <Ionicons name="sync" size={12} color="#FFFFFF" />
                      <Text className="text-[11px] font-bold text-white" style={{ fontFamily: "Inter_600SemiBold" }}>
                        {isSyncing ? "Syncing..." : "Sync Task Now"}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={handleToggleComplete}
                      className="rounded-lg bg-slate-200 px-3 py-1.5 flex-row items-center gap-1 active:bg-slate-300"
                    >
                      <Ionicons name="checkmark-sharp" size={12} color="#334155" />
                      <Text className="text-[11px] font-semibold text-slate-700" style={{ fontFamily: "Inter_600SemiBold" }}>
                        Force Complete
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {/* Priority Row */}
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <Ionicons name="flag-outline" size={16} color="#64748B" />
                  <Text
                    className="text-xs font-semibold text-slate-600"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Priority
                  </Text>
                </View>

                <View className="flex-row gap-1.5">
                  {(["low", "medium", "high"] as const).map((p) => {
                    const isSelected = priority === p;
                    const priorityColors = {
                      low: "#3B82F6",
                      medium: "#D97706",
                      high: "#DC2626",
                    };
                    const color = priorityColors[p];

                    return (
                      <Pressable
                        key={p}
                        onPress={() => setPriority(p)}
                        className="rounded-lg px-2.5 py-1 capitalize"
                        style={{
                          backgroundColor: isSelected ? `${color}15` : "#F8FAFC",
                          borderWidth: 1,
                          borderColor: isSelected ? color : "#E2E8F0",
                        }}
                      >
                        <Text
                          className="text-[11px] font-semibold capitalize"
                          style={{
                            fontFamily: "Inter_600SemiBold",
                            color: isSelected ? color : "#64748B",
                          }}
                        >
                          {p}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Category Lane Row */}
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <Ionicons name="layers-outline" size={16} color="#64748B" />
                  <Text
                    className="text-xs font-semibold text-slate-600"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Category
                  </Text>
                </View>

                <View className="flex-row gap-1.5 flex-wrap justify-end">
                  {lanes.map((l) => {
                    const isSelected = lane === l;
                    const label = l ? laneLabels[l] : "Inbox";
                    const chipColor = l ? laneColors[l] : "#64748B";

                    return (
                      <Pressable
                        key={l ?? "inbox"}
                        onPress={() => setLane(l)}
                        className="flex-row items-center rounded-lg px-2.5 py-1"
                        style={{
                          backgroundColor: isSelected ? `${chipColor}15` : "#F8FAFC",
                          borderWidth: 1,
                          borderColor: isSelected ? chipColor : "#E2E8F0",
                        }}
                      >
                        {l && (
                          <View
                            className="mr-1.5 h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: chipColor }}
                          />
                        )}
                        <Text
                          className="text-[11px] font-semibold"
                          style={{
                            fontFamily: "Inter_600SemiBold",
                            color: isSelected ? chipColor : "#64748B",
                          }}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Recurrence Row */}
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <Ionicons name="repeat-outline" size={16} color="#64748B" />
                  <Text
                    className="text-xs font-semibold text-slate-600"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Recurrence
                  </Text>
                </View>

                <View className="flex-row gap-1.5 flex-wrap justify-end">
                  {recurrenceOptions.slice(0, 4).map((opt) => {
                    const isSelected = recurrence === opt.value;

                    return (
                      <Pressable
                        key={opt.value ?? "none"}
                        onPress={() => setRecurrence(opt.value)}
                        className="rounded-lg px-2.5 py-1"
                        style={{
                          backgroundColor: isSelected ? "#EEF2FF" : "#F8FAFC",
                          borderWidth: 1,
                          borderColor: isSelected ? "#4F46E5" : "#E2E8F0",
                        }}
                      >
                        <Text
                          className="text-[11px] font-semibold"
                          style={{
                            fontFamily: "Inter_600SemiBold",
                            color: isSelected ? "#4F46E5" : "#64748B",
                          }}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Target GitHub Repository Row */}
              {(githubToken || userRepos.length > 0) && (
                <View className="flex-row items-center justify-between border-t border-slate-100 pt-3">
                  <View className="flex-row items-center gap-2">
                    <GitHubLogo size={15} />
                    <Text
                      className="text-xs font-semibold text-slate-600"
                      style={{ fontFamily: "Inter_600SemiBold" }}
                    >
                      Target Repo
                    </Text>
                  </View>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6 }}
                    className="max-w-[60%]"
                  >
                    <Pressable
                      onPress={() => setGithubRepo(null)}
                      className="rounded-lg px-2.5 py-1"
                      style={{
                        backgroundColor: githubRepo === null ? "#0F172A" : "#F8FAFC",
                        borderWidth: 1,
                        borderColor: githubRepo === null ? "#0F172A" : "#E2E8F0",
                      }}
                    >
                      <Text
                        className="text-[11px] font-semibold"
                        style={{
                          fontFamily: "Inter_600SemiBold",
                          color: githubRepo === null ? "#FFFFFF" : "#64748B",
                        }}
                      >
                        None
                      </Text>
                    </Pressable>

                    {userRepos.map((repo) => {
                      const isSelected = githubRepo === repo.full_name;

                      return (
                        <Pressable
                          key={repo.id}
                          onPress={() => setGithubRepo(isSelected ? null : repo.full_name)}
                          className="flex-row items-center gap-1 rounded-lg px-2.5 py-1"
                          style={{
                            backgroundColor: isSelected ? "#4F46E5" : "#F8FAFC",
                            borderWidth: 1,
                            borderColor: isSelected ? "#4F46E5" : "#E2E8F0",
                          }}
                        >
                          {repo.private && (
                            <Ionicons
                              name="lock-closed"
                              size={10}
                              color={isSelected ? "#EEF2FF" : "#64748B"}
                            />
                          )}
                          <Text
                            className="text-[11px] font-semibold"
                            style={{
                              fontFamily: "Inter_600SemiBold",
                              color: isSelected ? "#FFFFFF" : "#334155",
                            }}
                          >
                            {repo.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
            </View>
          </View>

          {/* Notes & Details Section */}
          <View className="mb-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <Text
              className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              Notes & Description
            </Text>
            <TextInput
              className="min-h-[70px] text-sm text-slate-800 font-normal"
              style={{ fontFamily: "Inter_400Regular" }}
              value={notes}
              onChangeText={setNotes}
              placeholder="Add notes, links, or verification logs..."
              placeholderTextColor="#94A3B8"
              multiline
              textAlignVertical="top"
            />

            {/* Subtasks Checklist */}
            <SubtaskChecklist
              taskId={task.id}
              subtasks={(() => {
                try {
                  return typeof task.subtasks === "string"
                    ? JSON.parse(task.subtasks)
                    : Array.isArray(task.subtasks)
                    ? task.subtasks
                    : [];
                } catch {
                  return [];
                }
              })()}
            />
          </View>

          {/* Footer Metadata */}
          <View className="mt-2 items-center">
            <Text
              className="text-[11px] font-medium text-slate-400"
              style={{ fontFamily: "JetBrainsMono_500Medium" }}
            >
              Created {new Date(task.createdAt).toLocaleDateString()}
              {task.completedAt &&
                ` · Completed ${new Date(task.completedAt).toLocaleDateString()}`}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Delete Task Password Confirmation Modal */}
      <DeleteTaskModal
        visible={deleteModalVisible}
        taskTitle={task?.title || "Commitment"}
        onClose={() => setDeleteModalVisible(false)}
        onConfirmDelete={handleConfirmDelete}
      />
    </SafeAreaView>
  );
}
