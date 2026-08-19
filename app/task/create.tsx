import { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTaskStore } from "../../store/taskStore";
import { useIntegrationStore } from "../../store/integrationStore";
import { fetchGitHubRepositories, type GitHubRepoItem } from "../../lib/integrations";
import { colors, laneColors, laneLabels, type Lane } from "../../theme/tokens";
import { LeetCodeLogo, GitHubLogo, GoogleFitLogo } from "../../components/ui/BrandLogos";

type AppType = "custom" | "github" | "leetcode" | "googlefit";

const recurrenceOptions = [
  { value: null, label: "None" },
  { value: "daily", label: "Daily" },
  { value: "weekdays", label: "Weekdays" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

export default function CreateTaskScreen() {
  const router = useRouter();
  const { addTask } = useTaskStore();
  const {
    githubToken,
    githubAuthenticated,
    leetcodeVerified,
    googleFitAuthenticated,
    syncNow,
  } = useIntegrationStore();

  const [selectedApp, setSelectedApp] = useState<AppType>("custom");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [lane, setLane] = useState<Lane | null>("daily");
  const [priority, setPriority] = useState<"high" | "medium" | "low">("medium");
  const [recurrenceRule, setRecurrenceRule] = useState<string | null>("daily");

  // GitHub Specific State
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const [repos, setRepos] = useState<GitHubRepoItem[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);

  // LeetCode / Google Fit Specific State
  const [targetCount, setTargetCount] = useState(1);
  const [sprintMinutes, setSprintMinutes] = useState(30);

  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (selectedApp === "github" && githubToken) {
      setLoadingRepos(true);
      fetchGitHubRepositories(githubToken).then((list) => {
        setRepos(list);
        setLoadingRepos(false);
        if (list.length > 0 && !selectedRepo) {
          setSelectedRepo(list[0].full_name);
        }
      });
    }
  }, [selectedApp, githubToken]);

  // Set default title based on selected app
  const handleSelectApp = (app: AppType) => {
    setSelectedApp(app);

    if (app === "github") {
      setTitle("Push updates to GitHub repo");
      setLane("work");
    } else if (app === "leetcode") {
      setTitle("1 DSA problem today on LeetCode");
      setLane("study");
      setTargetCount(1);
    } else if (app === "googlefit") {
      setTitle("Morning sprint - 30 minutes");
      setLane("daily");
      setSprintMinutes(30);
    } else {
      setTitle("");
      setLane("daily");
    }
  };

  const handleSave = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    setIsSaving(true);

    let finalTitle = trimmedTitle;
    let finalNotes = notes.trim() || null;
    let githubRepoPayload: string | null = null;

    if (selectedApp === "github") {
      githubRepoPayload = selectedRepo;
      if (selectedRepo) {
        finalTitle = `Push updates to ${selectedRepo.split("/")[1] || selectedRepo}`;
        finalNotes = `Target Repository: ${selectedRepo}`;
      }
    } else if (selectedApp === "leetcode") {
      finalTitle = `${targetCount} DSA problem${targetCount > 1 ? "s" : ""} today on LeetCode`;
      finalNotes = `Auto-tracked via LeetCode GraphQL API`;
    } else if (selectedApp === "googlefit") {
      finalTitle = `Morning sprint - ${sprintMinutes} minutes`;
      finalNotes = `Auto-tracked via Google Fit REST API`;
    }

    await addTask(finalTitle, {
      notes: finalNotes ?? undefined,
      lane,
      priority,
      recurrenceRule: recurrenceRule ?? undefined,
      githubRepo: githubRepoPayload,
    });

    await syncNow();
    setIsSaving(false);
    router.back();
  };

  const lanes: (Lane | null)[] = [null, "work", "study", "daily"];

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={["top"]}>
      {/* Top Header Bar */}
      <View className="flex-row items-center justify-between border-b border-slate-200/80 bg-white px-5 py-3.5">
        <Pressable
          onPress={() => router.back()}
          className="h-9 w-9 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200"
        >
          <Ionicons name="chevron-back" size={20} color="#0F172A" />
        </Pressable>

        <Text
          className="text-base font-bold text-slate-900"
          style={{ fontFamily: "SpaceGrotesk_700Bold" }}
        >
          New Commitment
        </Text>

        <Pressable
          onPress={handleSave}
          disabled={isSaving || !title.trim()}
          className={`h-9 flex-row items-center justify-center rounded-xl px-4 shadow-sm ${
            title.trim() ? "bg-indigo-600 active:bg-indigo-700" : "bg-slate-200"
          }`}
        >
          {isSaving ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text
              className={`text-xs font-semibold ${
                title.trim() ? "text-white" : "text-slate-400"
              }`}
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              Save Task
            </Text>
          )}
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "padding"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 20}
        className="flex-1"
      >
        <ScrollView
          className="flex-1 px-5 pt-4"
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Step 1: Select App or Integration */}
          <Text
            className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500"
            style={{ fontFamily: "Inter_600SemiBold" }}
          >
            1. Select App or Integration
          </Text>

          <View className="mb-5 gap-2.5">
            {/* Custom Task Card */}
            <Pressable
              onPress={() => handleSelectApp("custom")}
              className={`flex-row items-center justify-between rounded-2xl border p-3.5 shadow-sm ${
                selectedApp === "custom"
                  ? "bg-indigo-50/80 border-indigo-600"
                  : "bg-white border-slate-200/80"
              }`}
            >
              <View className="flex-row items-center gap-3">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-slate-100">
                  <Ionicons name="checkmark-circle" size={22} color="#475569" />
                </View>
                <View>
                  <Text
                    className="text-sm font-bold text-slate-900"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Custom Task
                  </Text>
                  <Text
                    className="text-[11px] text-slate-500"
                    style={{ fontFamily: "Inter_400Regular" }}
                  >
                    Standard habit, work item, or reminder
                  </Text>
                </View>
              </View>

              {selectedApp === "custom" && (
                <Ionicons name="checkmark-circle" size={20} color="#4F46E5" />
              )}
            </Pressable>

            {/* GitHub Integration Card */}
            <Pressable
              onPress={() => handleSelectApp("github")}
              className={`flex-row items-center justify-between rounded-2xl border p-3.5 shadow-sm ${
                selectedApp === "github"
                  ? "bg-slate-900 border-slate-900"
                  : "bg-white border-slate-200/80"
              }`}
            >
              <View className="flex-row items-center gap-3">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200/80 shadow-sm">
                  <GitHubLogo size={22} />
                </View>
                <View>
                  <Text
                    className={`text-sm font-bold ${
                      selectedApp === "github" ? "text-white" : "text-slate-900"
                    }`}
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    GitHub Repository
                  </Text>
                  <Text
                    className={`text-[11px] ${
                      selectedApp === "github" ? "text-slate-300" : "text-slate-500"
                    }`}
                    style={{ fontFamily: "Inter_400Regular" }}
                  >
                    Auto-sync commits for a selected repo
                  </Text>
                </View>
              </View>

              {selectedApp === "github" && (
                <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
              )}
            </Pressable>

            {/* LeetCode Integration Card */}
            <Pressable
              onPress={() => handleSelectApp("leetcode")}
              className={`flex-row items-center justify-between rounded-2xl border p-3.5 shadow-sm ${
                selectedApp === "leetcode"
                  ? "bg-amber-500/10 border-amber-500"
                  : "bg-white border-slate-200/80"
              }`}
            >
              <View className="flex-row items-center gap-3">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200/80 shadow-sm">
                  <LeetCodeLogo size={22} />
                </View>
                <View>
                  <Text
                    className="text-sm font-bold text-slate-900"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    LeetCode DSA
                  </Text>
                  <Text
                    className="text-[11px] text-slate-500"
                    style={{ fontFamily: "Inter_400Regular" }}
                  >
                    Auto-sync problem solves via GraphQL API
                  </Text>
                </View>
              </View>

              {selectedApp === "leetcode" && (
                <Ionicons name="checkmark-circle" size={20} color="#D97706" />
              )}
            </Pressable>

            {/* Google Fit Integration Card */}
            <Pressable
              onPress={() => handleSelectApp("googlefit")}
              className={`flex-row items-center justify-between rounded-2xl border p-3.5 shadow-sm ${
                selectedApp === "googlefit"
                  ? "bg-emerald-500/10 border-emerald-500"
                  : "bg-white border-slate-200/80"
              }`}
            >
              <View className="flex-row items-center gap-3">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200/80 shadow-sm">
                  <GoogleFitLogo size={22} />
                </View>
                <View>
                  <Text
                    className="text-sm font-bold text-slate-900"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Fit Sprint / Workout
                  </Text>
                  <Text
                    className="text-[11px] text-slate-500"
                    style={{ fontFamily: "Inter_400Regular" }}
                  >
                    Auto-sync device workout & sprint duration
                  </Text>
                </View>
              </View>

              {selectedApp === "googlefit" && (
                <Ionicons name="checkmark-circle" size={20} color="#059669" />
              )}
            </Pressable>
          </View>

          {/* Step 2: Task Description & Contextual Details */}
          <Text
            className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500"
            style={{ fontFamily: "Inter_600SemiBold" }}
          >
            2. Task Description & Details
          </Text>

          <View className="mb-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <Text
              className="mb-1 text-[11px] font-semibold text-slate-500"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              Task Title
            </Text>
            <TextInput
              className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900"
              style={{ fontFamily: "Inter_600SemiBold" }}
              placeholder="What is your goal for today?"
              placeholderTextColor="#94A3B8"
              value={title}
              onChangeText={setTitle}
            />

            {/* Contextual GitHub Repository Selector */}
            {selectedApp === "github" && (
              <View className="mt-1 mb-3">
                <Text
                  className="mb-1.5 text-[11px] font-semibold text-slate-600"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  Select Target Repository (Public & Private)
                </Text>

                {loadingRepos ? (
                  <View className="py-3 flex-row items-center gap-2">
                    <ActivityIndicator color="#4F46E5" size="small" />
                    <Text className="text-xs text-slate-500 font-medium">
                      Loading your GitHub repositories...
                    </Text>
                  </View>
                ) : repos.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {repos.map((r) => {
                      const isSelected = selectedRepo === r.full_name;

                      return (
                        <Pressable
                          key={r.id}
                          onPress={() => setSelectedRepo(r.full_name)}
                          className="flex-row items-center gap-1.5 rounded-xl px-3.5 py-2 border"
                          style={{
                            backgroundColor: isSelected ? "#0F172A" : "#F8FAFC",
                            borderColor: isSelected ? "#0F172A" : "#CBD5E1",
                          }}
                        >
                          {r.private && (
                            <Ionicons
                              name="lock-closed"
                              size={12}
                              color={isSelected ? "#FFFFFF" : "#64748B"}
                            />
                          )}
                          <Text
                            className="text-xs font-semibold"
                            style={{
                              fontFamily: "Inter_600SemiBold",
                              color: isSelected ? "#FFFFFF" : "#334155",
                            }}
                          >
                            {r.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : (
                  <Text className="text-xs text-amber-600 font-medium">
                    No repositories found. Please verify your GitHub PAT Token on the You page.
                  </Text>
                )}
              </View>
            )}

            {/* Contextual LeetCode Solve Target */}
            {selectedApp === "leetcode" && (
              <View className="mt-1 mb-3">
                <Text
                  className="mb-1.5 text-[11px] font-semibold text-slate-600"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  Daily Problem Target
                </Text>
                <View className="flex-row gap-2">
                  {[1, 2, 3, 5].map((num) => (
                    <Pressable
                      key={num}
                      onPress={() => {
                        setTargetCount(num);
                        setTitle(`${num} DSA problem${num > 1 ? "s" : ""} today on LeetCode`);
                      }}
                      className="rounded-xl px-4 py-2 border"
                      style={{
                        backgroundColor: targetCount === num ? "#D97706" : "#F8FAFC",
                        borderColor: targetCount === num ? "#D97706" : "#E2E8F0",
                      }}
                    >
                      <Text
                        className="text-xs font-bold"
                        style={{
                          fontFamily: "Inter_600SemiBold",
                          color: targetCount === num ? "#FFFFFF" : "#475569",
                        }}
                      >
                        {num} {num === 1 ? "Problem" : "Problems"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {/* Contextual Google Fit Sprint Target */}
            {selectedApp === "googlefit" && (
              <View className="mt-1 mb-3">
                <Text
                  className="mb-1.5 text-[11px] font-semibold text-slate-600"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  Sprint Duration Target
                </Text>
                <View className="flex-row gap-2">
                  {[15, 30, 45, 60].map((mins) => (
                    <Pressable
                      key={mins}
                      onPress={() => {
                        setSprintMinutes(mins);
                        setTitle(`Morning sprint - ${mins} minutes`);
                      }}
                      className="rounded-xl px-4 py-2 border"
                      style={{
                        backgroundColor: sprintMinutes === mins ? "#059669" : "#F8FAFC",
                        borderColor: sprintMinutes === mins ? "#059669" : "#E2E8F0",
                      }}
                    >
                      <Text
                        className="text-xs font-bold"
                        style={{
                          fontFamily: "Inter_600SemiBold",
                          color: sprintMinutes === mins ? "#FFFFFF" : "#475569",
                        }}
                      >
                        {mins} Mins
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {/* Notes / Description */}
            <Text
              className="mb-1 text-[11px] font-semibold text-slate-500"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              Notes & Optional Details
            </Text>
            <TextInput
              className="min-h-[60px] text-xs text-slate-800 font-normal rounded-xl border border-slate-200 bg-slate-50 p-3"
              style={{ fontFamily: "Inter_400Regular" }}
              placeholder="Add optional notes, instructions..."
              placeholderTextColor="#94A3B8"
              value={notes}
              onChangeText={setNotes}
              multiline
              textAlignVertical="top"
            />
          </View>

          {/* Step 3: Lane & Recurrence Options */}
          <Text
            className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500"
            style={{ fontFamily: "Inter_600SemiBold" }}
          >
            3. Category Lane & Recurrence
          </Text>

          <View className="mb-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm gap-3.5">
            {/* Category Lane */}
            <View className="flex-row items-center justify-between">
              <Text
                className="text-xs font-semibold text-slate-600"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Category Lane
              </Text>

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

            {/* Recurrence Rule */}
            <View className="flex-row items-center justify-between border-t border-slate-100 pt-3">
              <Text
                className="text-xs font-semibold text-slate-600"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Recurrence
              </Text>

              <View className="flex-row gap-1.5 flex-wrap justify-end">
                {recurrenceOptions.slice(0, 4).map((opt) => {
                  const isSelected = recurrenceRule === opt.value;

                  return (
                    <Pressable
                      key={opt.value ?? "none"}
                      onPress={() => setRecurrenceRule(opt.value)}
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
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
