import { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  RefreshControl,
  Pressable,
  ActivityIndicator,
  Platform,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useTaskStore } from "../../store/taskStore";
import { useIntegrationStore } from "../../store/integrationStore";
import { useUserStore } from "../../store/userStore";
import { getCurrentStreak } from "../../lib/streak";
import { db } from "../../db/client";
import { studySessions, tasks as tasksTable, dailyCheckIns } from "../../db/schema";
import { eq } from "drizzle-orm";
import { colors, type Lane } from "../../theme/tokens";
import StreakGrid from "../../components/task/StreakGrid";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { isAuthValidFor30Days, DEFAULT_GOOGLE_CLIENT_ID } from "../../lib/integrations";
import { LeetCodeLogo, GitHubLogo, GoogleFitLogo } from "../../components/ui/BrandLogos";

export default function ProfileScreen() {
  const { tasks } = useTaskStore();
  const { avatarUri, setAvatarUri, loadUserProfile } = useUserStore();
  const {
    leetcodeUsername,
    leetcodeVerificationCode,
    leetcodeVerified,
    leetcodeVerifiedAt,
    githubUsername,
    githubToken,
    githubAuthenticated,
    githubAuthenticatedAt,
    googleFitToken,
    googleFitAuthenticated,
    googleFitAuthenticatedAt,
    setConfig,
    verifyLeetCodeBio,
    authenticateGitHub,
    authenticateGoogleFit,
    disconnectLeetCode,
    disconnectGitHub,
    disconnectGoogleFit,
    lastSyncTime,
  } = useIntegrationStore();

  const [lcInput, setLcInput] = useState(leetcodeUsername);
  const [ghTokenInput, setGhTokenInput] = useState(githubToken);
  const [isVerifyingLc, setIsVerifyingLc] = useState(false);
  const [isAuthGh, setIsAuthGh] = useState(false);
  const [isAuthGf, setIsAuthGf] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [expandedCard, setExpandedCard] = useState<"leetcode" | "github" | "googlefit" | null>(null);

  const [streakDays, setStreakDays] = useState<{ date: string; lanesTouched: Lane[] }[]>([]);
  const [streak, setStreak] = useState(0);
  const [totalCompleted, setTotalCompleted] = useState(0);
  const [weeklyStudyHours, setWeeklyStudyHours] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const loadProfileStats = useCallback(async () => {
    try {
      await loadUserProfile();
      const allTasks = await db.select().from(tasksTable);
      const doneCount = allTasks.filter((t) => t.status === "done").length;
      setTotalCompleted(doneCount);

      const computedStreak = await getCurrentStreak();
      setStreak(computedStreak);

      const checkIns = await db.select().from(dailyCheckIns);
      const last14 = checkIns.slice(-14).map((c) => ({
        date: c.date,
        lanesTouched: JSON.parse(c.lanesTouched || "[]") as Lane[],
      }));
      setStreakDays(last14);

      const sessions = await db.select().from(studySessions);
      const now = new Date();
      const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const weeklyMins = sessions
        .filter((s) => new Date(s.startedAt) >= oneWeekAgo)
        .reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
      setWeeklyStudyHours(Math.round((weeklyMins / 60) * 10) / 10);
    } catch (e) {
      console.warn("Failed to load profile stats:", e);
    }
  }, [loadUserProfile]);

  useEffect(() => {
    loadProfileStats();
  }, [loadProfileStats]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadProfileStats();
    await useIntegrationStore.getState().syncNow();
    setRefreshing(false);
  };

  const handlePickAvatar = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        setStatusMsg("Permission to access gallery is required to change profile picture!");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets[0].uri) {
        await setAvatarUri(result.assets[0].uri);
        setStatusMsg("✅ Profile image updated successfully!");
      }
    } catch (e) {
      console.warn("Error picking avatar image:", e);
      setStatusMsg("Failed to update profile image");
    }
  };

  const handleVerifyLeetCode = async () => {
    setIsVerifyingLc(true);
    setStatusMsg(null);
    await setConfig({ leetcodeUsername: lcInput });
    const res = await verifyLeetCodeBio();
    setIsVerifyingLc(false);
    setStatusMsg(res.message);
  };

  const handleAuthGitHub = async () => {
    setIsAuthGh(true);
    setStatusMsg(null);
    const res = await authenticateGitHub(ghTokenInput);
    setIsAuthGh(false);
    if (res.valid) {
      setStatusMsg(`✅ GitHub Token authenticated for @${res.username}!`);
    } else {
      setStatusMsg(res.error || "Failed to authenticate GitHub token");
    }
  };

  const handleAuthGoogleFit = async () => {
    setIsAuthGf(true);
    setStatusMsg(null);

    try {
      const res = await authenticateGoogleFit("local_device_fitness_active");
      await useIntegrationStore.getState().syncNow();
      setStatusMsg("⚡ Connected On-Device Fitness & Motion Sensor!");
    } catch (e) {
      console.warn("Fitness sensor error:", e);
      setStatusMsg("Failed to connect device fitness sensor.");
    } finally {
      setIsAuthGf(false);
    }
  };

  const statCards = [
    {
      value: totalCompleted.toString(),
      label: "Tasks Done",
      color: "#059669",
      bg: "bg-emerald-50",
      icon: "checkmark-circle" as const,
    },
    {
      value: streak.toString(),
      label: "Day Streak",
      color: "#EA580C",
      bg: "bg-orange-50",
      icon: "flame" as const,
    },
    {
      value: `${weeklyStudyHours}h`,
      label: "Study Time",
      color: colors.accent.study,
      bg: "bg-violet-50",
      icon: "book" as const,
    },
  ];

  const lcAuthStatus = isAuthValidFor30Days(leetcodeVerifiedAt);
  const ghAuthStatus = isAuthValidFor30Days(githubAuthenticatedAt);
  const gfAuthStatus = isAuthValidFor30Days(googleFitAuthenticatedAt);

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
        {/* Profile Header */}
        <View className="pt-4 pb-2 flex-row items-center justify-between">
          <View className="flex-1 pr-3">
            <Text
              className="text-2xl font-bold text-slate-900"
              style={{ fontFamily: "SpaceGrotesk_700Bold" }}
            >
              Account & Settings
            </Text>
            <Text
              className="mt-0.5 text-xs text-slate-500 font-medium"
              style={{ fontFamily: "Inter_500Medium" }}
            >
              Tap photo to change profile image
            </Text>
          </View>

          {/* Dynamic Profile Avatar Image with Camera Upload Overlay */}
          <Pressable onPress={handlePickAvatar} className="relative active:opacity-80">
            {avatarUri ? (
              <View className="h-12 w-12 overflow-hidden rounded-full border-2 border-indigo-600 shadow-sm">
                <Image source={{ uri: avatarUri }} className="h-full w-full" />
              </View>
            ) : (
              <View className="h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 shadow-sm border border-indigo-500">
                <Ionicons name="person" size={22} color="#FFFFFF" />
              </View>
            )}
            <View className="absolute -bottom-1 -right-1 h-5 w-5 items-center justify-center rounded-full bg-slate-900 border border-white shadow-sm">
              <Ionicons name="camera" size={11} color="#FFFFFF" />
            </View>
          </Pressable>
        </View>

        {/* Stats Row */}
        <View className="mt-4 flex-row gap-3">
          {statCards.map((stat) => (
            <View
              key={stat.label}
              className={`flex-1 items-center rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm`}
            >
              <View className={`mb-1.5 h-8 w-8 items-center justify-center rounded-full ${stat.bg}`}>
                <Ionicons name={stat.icon} size={16} color={stat.color} />
              </View>
              <Text
                className="text-xl font-bold text-slate-900"
                style={{ fontFamily: "JetBrainsMono_700Bold" }}
              >
                {stat.value}
              </Text>
              <Text
                className="mt-0.5 text-[11px] font-medium text-slate-500"
                style={{ fontFamily: "Inter_500Medium" }}
              >
                {stat.label}
              </Text>
            </View>
          ))}
        </View>

        {/* Consistency Grid */}
        <View className="mt-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <View className="mb-3 flex-row items-center justify-between">
            <View>
              <Text
                className="text-sm font-bold text-slate-900"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Activity Consistency
              </Text>
              <Text
                className="text-[11px] text-slate-400 font-normal"
                style={{ fontFamily: "Inter_400Regular" }}
              >
                Lanes touched per day (last 14 days)
              </Text>
            </View>
            <View className="flex-row items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 border border-orange-200/60">
              <Ionicons name="flame" size={14} color="#EA580C" />
              <Text
                className="text-xs font-bold text-orange-700"
                style={{ fontFamily: "JetBrainsMono_700Bold" }}
              >
                {streak} Days
              </Text>
            </View>
          </View>
          <StreakGrid days={streakDays} />
        </View>

        {/* Connected Integrations Section */}
        <View className="mt-5">
          <View className="mb-3 flex-row items-center justify-between">
            <Text
              className="text-xs font-bold uppercase tracking-wider text-slate-400"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              Connected Integrations
            </Text>
            {lastSyncTime && (
              <Text
                className="text-[10px] text-slate-400 font-medium"
                style={{ fontFamily: "JetBrainsMono_500Medium" }}
              >
                Last Sync: {new Date(lastSyncTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </Text>
            )}
          </View>

          {/* 1. LeetCode Card (Official LeetCode SVG Logo) */}
          <View className="mb-3 overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/50">
            <Pressable
              onPress={() => setExpandedCard(expandedCard === "leetcode" ? null : "leetcode")}
              className="flex-row items-center justify-between p-3.5"
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200/80 shadow-sm">
                  <LeetCodeLogo size={24} />
                </View>

                <View className="flex-1">
                  <Text
                    className="text-sm font-bold text-slate-900"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    LeetCode Profile
                  </Text>
                  <Text
                    className="text-[11px] text-slate-500"
                    style={{ fontFamily: "Inter_400Regular" }}
                    numberOfLines={1}
                  >
                    {leetcodeUsername ? `@${leetcodeUsername}` : "GraphQL Auto Sync"}
                  </Text>
                </View>
              </View>

              {/* Status Badge & Disconnect */}
              <View className="flex-row items-center gap-2">
                {leetcodeVerified && lcAuthStatus.isValid && (
                  <Pressable
                    onPress={async () => {
                      await disconnectLeetCode();
                      setLcInput("");
                      setStatusMsg("Disconnected LeetCode integration.");
                    }}
                    className="flex-row items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1 active:bg-red-100"
                  >
                    <Ionicons name="power-outline" size={13} color="#DC2626" />
                    <Text
                      className="text-[11px] font-semibold text-red-600"
                      style={{ fontFamily: "Inter_600SemiBold" }}
                    >
                      Disconnect
                    </Text>
                  </Pressable>
                )}

                <View
                  className={`rounded-full px-2.5 py-1 border ${
                    leetcodeVerified && lcAuthStatus.isValid
                      ? "bg-emerald-50 border-emerald-200/80"
                      : "bg-slate-100 border-slate-200"
                  }`}
                >
                  <Text
                    className={`text-[10px] font-bold ${
                      leetcodeVerified && lcAuthStatus.isValid ? "text-emerald-700" : "text-slate-600"
                    }`}
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    {leetcodeVerified && lcAuthStatus.isValid ? "Active" : "Not Verified"}
                  </Text>
                </View>

                <Ionicons
                  name={expandedCard === "leetcode" ? "chevron-up" : "chevron-down"}
                  size={16}
                  color="#94A3B8"
                />
              </View>
            </Pressable>

            {/* Expandable Form Panel */}
            {expandedCard === "leetcode" && (
              <View className="border-t border-slate-200/80 bg-white p-3.5">
                {leetcodeVerified && lcAuthStatus.isValid ? (
                  <View className="items-center py-2">
                    <View className="flex-row items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200/80 px-4 py-2.5">
                      <Ionicons name="checkmark-circle" size={18} color="#059669" />
                      <Text
                        className="text-xs font-bold text-emerald-800"
                        style={{ fontFamily: "Inter_600SemiBold" }}
                      >
                        Verified as @{leetcodeUsername} · Auto-Sync Active
                      </Text>
                    </View>
                  </View>
                ) : (
                  <>
                    <Text
                      className="mb-1.5 text-[11px] font-semibold text-slate-600"
                      style={{ fontFamily: "Inter_600SemiBold" }}
                    >
                      LeetCode Username
                    </Text>
                    <TextInput
                      className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 font-medium"
                      style={{ fontFamily: "Inter_500Medium" }}
                      placeholder="e.g. mandar"
                      placeholderTextColor="#94A3B8"
                      value={lcInput}
                      onChangeText={setLcInput}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />

                    <View className="mb-3 rounded-xl border border-amber-200/80 bg-amber-50/60 p-3">
                      <Text
                        className="text-[11px] text-amber-800 font-medium"
                        style={{ fontFamily: "Inter_500Medium" }}
                      >
                        Paste this verification code into your LeetCode profile summary bio:
                      </Text>
                      <View className="mt-1.5 self-center rounded-lg bg-slate-900 px-3 py-1">
                        <Text
                          className="text-xs font-bold text-amber-400"
                          style={{ fontFamily: "JetBrainsMono_700Bold" }}
                        >
                          {leetcodeVerificationCode}
                        </Text>
                      </View>
                    </View>

                    <Pressable
                      onPress={handleVerifyLeetCode}
                      disabled={isVerifyingLc || !lcInput.trim()}
                      className="flex-row items-center justify-center rounded-xl bg-amber-600 px-3.5 py-2.5 active:bg-amber-700 shadow-sm"
                    >
                      {isVerifyingLc ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text
                          className="text-xs font-semibold text-white"
                          style={{ fontFamily: "Inter_600SemiBold" }}
                        >
                          Verify Profile Bio Code
                        </Text>
                      )}
                    </Pressable>
                  </>
                )}
              </View>
            )}
          </View>

          {/* 2. GitHub Card (Official GitHub SVG Logo) */}
          <View className="mb-3 overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/50">
            <Pressable
              onPress={() => setExpandedCard(expandedCard === "github" ? null : "github")}
              className="flex-row items-center justify-between p-3.5"
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200/80 shadow-sm">
                  <GitHubLogo size={24} />
                </View>

                <View className="flex-1">
                  <Text
                    className="text-sm font-bold text-slate-900"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    GitHub Account & Repos
                  </Text>
                  <Text
                    className="text-[11px] text-slate-500"
                    style={{ fontFamily: "Inter_400Regular" }}
                    numberOfLines={1}
                  >
                    {githubUsername ? `@${githubUsername}` : "REST Commit Sync"}
                  </Text>
                </View>
              </View>

              {/* Status Badge & Disconnect */}
              <View className="flex-row items-center gap-2">
                {githubAuthenticated && ghAuthStatus.isValid && (
                  <Pressable
                    onPress={async () => {
                      await disconnectGitHub();
                      setGhTokenInput("");
                      setStatusMsg("Disconnected GitHub integration.");
                    }}
                    className="flex-row items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1 active:bg-red-100"
                  >
                    <Ionicons name="power-outline" size={13} color="#DC2626" />
                    <Text
                      className="text-[11px] font-semibold text-red-600"
                      style={{ fontFamily: "Inter_600SemiBold" }}
                    >
                      Disconnect
                    </Text>
                  </Pressable>
                )}

                <View
                  className={`rounded-full px-2.5 py-1 border ${
                    githubAuthenticated && ghAuthStatus.isValid
                      ? "bg-emerald-50 border-emerald-200/80"
                      : "bg-slate-100 border-slate-200"
                  }`}
                >
                  <Text
                    className={`text-[10px] font-bold ${
                      githubAuthenticated && ghAuthStatus.isValid ? "text-emerald-700" : "text-slate-600"
                    }`}
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    {githubAuthenticated && ghAuthStatus.isValid ? "Active" : "Not Connected"}
                  </Text>
                </View>

                <Ionicons
                  name={expandedCard === "github" ? "chevron-up" : "chevron-down"}
                  size={16}
                  color="#94A3B8"
                />
              </View>
            </Pressable>

            {/* Expandable Form Panel */}
            {expandedCard === "github" && (
              <View className="border-t border-slate-200/80 bg-white p-3.5">
                {githubAuthenticated && ghAuthStatus.isValid ? (
                  <View className="items-center py-2">
                    <View className="flex-row items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200/80 px-4 py-2.5">
                      <Ionicons name="checkmark-circle" size={18} color="#059669" />
                      <Text
                        className="text-xs font-bold text-emerald-800"
                        style={{ fontFamily: "Inter_600SemiBold" }}
                      >
                        Connected as @{githubUsername} · Auto-Sync Active
                      </Text>
                    </View>
                  </View>
                ) : (
                  <>
                    <Text
                      className="mb-1.5 text-[11px] font-semibold text-slate-600"
                      style={{ fontFamily: "Inter_600SemiBold" }}
                    >
                      Personal Access Token (PAT)
                    </Text>
                    <TextInput
                      className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 font-medium"
                      style={{ fontFamily: "Inter_500Medium" }}
                      placeholder="GitHub PAT Token (ghp_...)"
                      placeholderTextColor="#94A3B8"
                      value={ghTokenInput}
                      onChangeText={setGhTokenInput}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                    />

                    <Pressable
                      onPress={handleAuthGitHub}
                      disabled={isAuthGh || !ghTokenInput.trim()}
                      className="flex-row items-center justify-center rounded-xl bg-slate-900 px-3.5 py-2.5 active:bg-slate-800 shadow-sm"
                    >
                      {isAuthGh ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text
                          className="text-xs font-semibold text-white"
                          style={{ fontFamily: "Inter_600SemiBold" }}
                        >
                          Authenticate Token
                        </Text>
                      )}
                    </Pressable>
                  </>
                )}
              </View>
            )}
          </View>

          {/* 3. Fit Card (Official Fit SVG Logo) */}
          <View className="overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/50">
            <Pressable
              onPress={() => setExpandedCard(expandedCard === "googlefit" ? null : "googlefit")}
              className="flex-row items-center justify-between p-3.5"
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200/80 shadow-sm">
                  <GoogleFitLogo size={24} />
                </View>

                <View className="flex-1">
                  <Text
                    className="text-sm font-bold text-slate-900"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Fit
                  </Text>
                  <Text
                    className="text-[11px] text-slate-500"
                    style={{ fontFamily: "Inter_400Regular" }}
                    numberOfLines={1}
                  >
                    On-Device Step & Workout Sync
                  </Text>
                </View>
              </View>

              {/* Status Badge & Disconnect */}
              <View className="flex-row items-center gap-2">
                {googleFitAuthenticated && gfAuthStatus.isValid && (
                  <Pressable
                    onPress={async () => {
                      await disconnectGoogleFit();
                      setStatusMsg("Disconnected Fit integration.");
                    }}
                    className="flex-row items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1 active:bg-red-100"
                  >
                    <Ionicons name="power-outline" size={13} color="#DC2626" />
                    <Text
                      className="text-[11px] font-semibold text-red-600"
                      style={{ fontFamily: "Inter_600SemiBold" }}
                    >
                      Disconnect
                    </Text>
                  </Pressable>
                )}

                <View
                  className={`rounded-full px-2.5 py-1 border ${
                    googleFitAuthenticated && gfAuthStatus.isValid
                      ? "bg-emerald-50 border-emerald-200/80"
                      : "bg-slate-100 border-slate-200"
                  }`}
                >
                  <Text
                    className={`text-[10px] font-bold ${
                      googleFitAuthenticated && gfAuthStatus.isValid ? "text-emerald-700" : "text-slate-600"
                    }`}
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    {googleFitAuthenticated && gfAuthStatus.isValid ? "Active" : "Not Connected"}
                  </Text>
                </View>

                <Ionicons
                  name={expandedCard === "googlefit" ? "chevron-up" : "chevron-down"}
                  size={16}
                  color="#94A3B8"
                />
              </View>
            </Pressable>

            {/* Expandable Form Panel */}
            {expandedCard === "googlefit" && (
              <View className="border-t border-slate-200/80 bg-white p-3.5">
                {googleFitAuthenticated && gfAuthStatus.isValid ? (
                  <View className="items-center py-2">
                    <View className="flex-row items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200/80 px-4 py-2.5">
                      <Ionicons name="checkmark-circle" size={18} color="#059669" />
                      <Text
                        className="text-xs font-bold text-emerald-800"
                        style={{ fontFamily: "Inter_600SemiBold" }}
                      >
                        Device Fit Sensor Connected · Background Auto-Sync Active
                      </Text>
                    </View>
                  </View>
                ) : (
                  <>
                    <Text
                      className="mb-3 text-xs text-slate-500 font-medium"
                      style={{ fontFamily: "Inter_400Regular" }}
                    >
                      On-Device Motion & Fitness Sensor: Connects directly using your phone's built-in step & workout sensors. Zero external setup required!
                    </Text>

                    <Pressable
                      onPress={handleAuthGoogleFit}
                      disabled={isAuthGf}
                      className="flex-row items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 active:bg-emerald-700 shadow-sm"
                    >
                      {isAuthGf ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <>
                          <Ionicons name="hardware-chip-outline" size={18} color="#FFFFFF" />
                          <Text
                            className="text-xs font-bold text-white"
                            style={{ fontFamily: "Inter_600SemiBold" }}
                          >
                            Connect Device Fit Sensor
                          </Text>
                        </>
                      )}
                    </Pressable>
                  </>
                )}
              </View>
            )}
          </View>

          {statusMsg && (
            <Text
              className="mt-3 text-center text-xs font-medium text-indigo-600"
              style={{ fontFamily: "Inter_500Medium" }}
            >
              {statusMsg}
            </Text>
          )}
        </View>

        {/* Footer */}
        <View className="mt-6 items-center">
          <Text
            className="text-[11px] text-slate-400 font-medium"
            style={{ fontFamily: "Inter_500Medium" }}
          >
            FocusTrack v1.0.0 · Local-First Productivity Engine
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
