import { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Keyboard,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTaskStore } from "../../store/taskStore";
import { useIntegrationStore } from "../../store/integrationStore";
import { fetchGitHubRepositories, type GitHubRepoItem } from "../../lib/integrations";
import { colors, laneColors, laneLabels, type Lane } from "../../theme/tokens";
import { GitHubLogo } from "../ui/BrandLogos";

interface QuickAddSheetProps {
  visible: boolean;
  onClose: () => void;
}

export default function QuickAddSheet({ visible, onClose }: QuickAddSheetProps) {
  const [title, setTitle] = useState("");
  const [selectedLane, setSelectedLane] = useState<Lane | null>(null);
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const [repos, setRepos] = useState<GitHubRepoItem[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);

  const inputRef = useRef<TextInput>(null);
  const slideAnim = useRef(new Animated.Value(300)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  const addTask = useTaskStore((s) => s.addTask);
  const { githubToken, githubAuthenticated } = useIntegrationStore();

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          damping: 28,
          stiffness: 350,
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();

      setTimeout(() => inputRef.current?.focus(), 150);

      // Fetch GitHub repositories if token is present
      if (githubToken) {
        setLoadingRepos(true);
        fetchGitHubRepositories(githubToken).then((list) => {
          setRepos(list);
          setLoadingRepos(false);
        });
      }
    }
  }, [visible, githubToken]);

  if (!visible) return null;

  const handleSubmit = async () => {
    const trimmed = title.trim();
    if (!trimmed) return;

    await addTask(trimmed, {
      lane: selectedLane,
      githubRepo: selectedRepo,
    });

    setTitle("");
    setSelectedLane(null);
    setSelectedRepo(null);
    Keyboard.dismiss();
    onClose();
  };

  const handleClose = () => {
    setTitle("");
    setSelectedLane(null);
    setSelectedRepo(null);
    Keyboard.dismiss();
    onClose();
  };

  const lanes: (Lane | null)[] = [null, "work", "study", "daily"];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "padding"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
        className="flex-1 justify-end bg-slate-950/40"
      >
        {/* Backdrop Pressable */}
        <Pressable className="flex-1" onPress={handleClose} />

        {/* Sheet Card */}
        <Animated.View
          style={{ transform: [{ translateY: slideAnim }] }}
          className="rounded-t-3xl border-t border-slate-200 bg-white px-6 pb-8 pt-3 shadow-2xl"
        >
          {/* Handle Bar */}
          <View className="mb-3 items-center">
            <View className="h-1.5 w-10 rounded-full bg-slate-200" />
          </View>

          {/* Header */}
          <Text
            className="mb-3 text-lg font-bold text-slate-900"
            style={{ fontFamily: "SpaceGrotesk_700Bold" }}
          >
            Quick Add Task
          </Text>

          {/* Input Box */}
          <View className="mb-3 flex-row items-center rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 focus:border-indigo-600 focus:bg-white">
            <TextInput
              ref={inputRef}
              className="flex-1 text-base text-slate-900"
              style={{ fontFamily: "Inter_400Regular" }}
              placeholder="What needs doing?"
              placeholderTextColor="#94A3B8"
              value={title}
              onChangeText={setTitle}
              onSubmitEditing={handleSubmit}
              returnKeyType="done"
              blurOnSubmit={false}
            />
            <Pressable
              onPress={handleSubmit}
              className="ml-3 h-10 w-10 items-center justify-center rounded-xl"
              style={{
                backgroundColor:
                  title.trim().length > 0
                    ? selectedLane
                      ? laneColors[selectedLane]
                      : colors.accent.work
                    : "#E2E8F0",
              }}
            >
              <Ionicons
                name="arrow-up"
                size={20}
                color={title.trim().length > 0 ? "#FFFFFF" : "#94A3B8"}
              />
            </Pressable>
          </View>

          {/* Lane Selector Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 8 }}
            className="mb-3"
          >
            {lanes.map((lane) => {
              const isSelected = selectedLane === lane;
              const label = lane ? laneLabels[lane] : "Inbox";
              const chipColor = lane ? laneColors[lane] : "#64748B";

              return (
                <Pressable
                  key={lane ?? "inbox"}
                  onPress={() => setSelectedLane(lane)}
                  className="flex-row items-center rounded-xl px-4 py-2"
                  style={{
                    backgroundColor: isSelected ? `${chipColor}15` : "#F8FAFC",
                    borderWidth: 1,
                    borderColor: isSelected ? chipColor : "#E2E8F0",
                  }}
                >
                  {lane && (
                    <View
                      className="mr-2 h-2 w-2 rounded-full"
                      style={{ backgroundColor: chipColor }}
                    />
                  )}
                  <Text
                    className="text-xs font-semibold"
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
          </ScrollView>

          {/* GitHub Repository Selector (Public & Private Repos) */}
          {(githubAuthenticated || repos.length > 0) && (
            <View className="pt-2 border-t border-slate-100">
              <View className="mb-2 flex-row items-center gap-1.5">
                <GitHubLogo size={14} />
                <Text
                  className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  Target GitHub Repository (Auto-Sync)
                </Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 8 }}
              >
                <Pressable
                  onPress={() => setSelectedRepo(null)}
                  className="rounded-xl px-3 py-1.5 border"
                  style={{
                    backgroundColor: selectedRepo === null ? "#0F172A" : "#F8FAFC",
                    borderColor: selectedRepo === null ? "#0F172A" : "#E2E8F0",
                  }}
                >
                  <Text
                    className="text-xs font-medium"
                    style={{
                      fontFamily: "Inter_500Medium",
                      color: selectedRepo === null ? "#FFFFFF" : "#64748B",
                    }}
                  >
                    No Specific Repo
                  </Text>
                </Pressable>

                {repos.map((repo) => {
                  const isSelected = selectedRepo === repo.full_name;

                  return (
                    <Pressable
                      key={repo.id}
                      onPress={() => setSelectedRepo(isSelected ? null : repo.full_name)}
                      className="flex-row items-center gap-1.5 rounded-xl px-3 py-1.5 border"
                      style={{
                        backgroundColor: isSelected ? "#4F46E5" : "#F8FAFC",
                        borderColor: isSelected ? "#4F46E5" : "#E2E8F0",
                      }}
                    >
                      {repo.private && (
                        <Ionicons
                          name="lock-closed"
                          size={11}
                          color={isSelected ? "#EEF2FF" : "#64748B"}
                        />
                      )}
                      <Text
                        className="text-xs font-semibold"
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
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
