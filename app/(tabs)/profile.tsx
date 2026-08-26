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
import { useProjectStore } from "../../store/projectStore";
import { useIntegrationStore } from "../../store/integrationStore";
import { useUserStore } from "../../store/userStore";
import { getCurrentStreak } from "../../lib/streak";
import { auth, db as firestoreDb } from "../../lib/firebase";
import { collection, getDocs, doc, setDoc } from "firebase/firestore";
import { colors, type Lane } from "../../theme/tokens";
import StreakGrid from "../../components/task/StreakGrid";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import {
  isAuthValidFor30Days,
  fetchNotionTargets,
  extractCleanNotionToken,
  extractCleanNotionTargetId,
  type NotionTargetItem,
} from "../../lib/integrations";
import { sanitizeForCloud } from "../../lib/localData";
import { LeetCodeLogo, GitHubLogo, GoogleFitLogo, NotionLogo } from "../../components/ui/BrandLogos";
import { useRouter } from "expo-router";
import { EmailAuthProvider, linkWithCredential, signOut, onAuthStateChanged, type User } from "firebase/auth";

export default function ProfileScreen() {
  const [currentUser, setCurrentUser] = useState<User | null>(auth.currentUser);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setCurrentUser(u);
    });
    return () => unsubscribe();
  }, []);
  const { tasks } = useTaskStore();
  const { avatarUri, setAvatarUri, userName, setUserName, userFocus, setUserFocus, loadUserProfile } = useUserStore();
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
    notionToken,
    notionTargetId,
    notionAuthenticated,
    notionAuthenticatedAt,
    notionStats,
    setConfig,
    verifyLeetCodeBio,
    authenticateGitHub,
    authenticateGoogleFit,
    authenticateNotion,
    setNotionTargetId,
    disconnectLeetCode,
    disconnectGitHub,
    disconnectGoogleFit,
    disconnectNotion,
    lastSyncTime,
  } = useIntegrationStore();

  const [lcInput, setLcInput] = useState(leetcodeUsername);
  const [ghTokenInput, setGhTokenInput] = useState(githubToken);
  const [notionTokenInput, setNotionTokenInput] = useState(notionToken);
  const [notionTargetInput, setNotionTargetInput] = useState(notionTargetId);
  const [isVerifyingLc, setIsVerifyingLc] = useState(false);
  const [isAuthGh, setIsAuthGh] = useState(false);
  const [isAuthGf, setIsAuthGf] = useState(false);
  const [isAuthNotion, setIsAuthNotion] = useState(false);
  const [notionTargetsList, setNotionTargetsList] = useState<NotionTargetItem[]>([]);
  const [isFetchingTargets, setIsFetchingTargets] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [expandedCard, setExpandedCard] = useState<"leetcode" | "github" | "googlefit" | "notion" | null>(null);

  const [nameInput, setNameInput] = useState(userName);
  const [focusInput, setFocusInput] = useState(userFocus);
  const [isEditingName, setIsEditingName] = useState(false);
  const [isSavingName, setIsSavingName] = useState(false);

  useEffect(() => {
    setNameInput(userName);
    setFocusInput(userFocus);
  }, [userName, userFocus]);

  const handleSaveProfileInfo = async () => {
    if (!nameInput.trim()) {
      setStatusMsg("Please enter a valid display name");
      return;
    }
    setIsSavingName(true);
    setStatusMsg(null);
    try {
      await setUserName(nameInput.trim());
      await setUserFocus(focusInput.trim() || "Stay Focused & Productive");
      setStatusMsg("✅ Profile name updated successfully!");
      setIsEditingName(false);
    } catch (e) {
      console.warn("Failed to save profile name:", e);
      setStatusMsg("Failed to update profile name");
    } finally {
      setIsSavingName(false);
    }
  };

  const router = useRouter();
  const [isLinkingAccount, setIsLinkingAccount] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [linkEmail, setLinkEmail] = useState("");
  const [linkPassword, setLinkPassword] = useState("");
  const [showLinkForm, setShowLinkForm] = useState(false);

  const handleLinkAccount = async () => {
    if (!linkEmail.trim() || !linkPassword.trim()) {
      setStatusMsg("Please enter email and password to link.");
      return;
    }
    
    setIsLinkingAccount(true);
    setStatusMsg(null);
    try {
      const user = auth.currentUser;
      if (user && user.isAnonymous) {
        const credential = EmailAuthProvider.credential(linkEmail.trim(), linkPassword);
        await linkWithCredential(user, credential);
        setStatusMsg("✅ Successfully linked to Email/Password!");
        setShowLinkForm(false);
        // Force re-render to update the UI
        setTotalCompleted(totalCompleted => totalCompleted + 1 - 1);
      }
    } catch (error: any) {
      console.warn("Link Error", error);
      if (error.code === 'auth/email-already-in-use') {
        setStatusMsg("This email is already in use.");
      } else {
        setStatusMsg("Failed to link account.");
      }
    } finally {
      setIsLinkingAccount(false);
    }
  };

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await signOut(auth);
      router.replace("/login");
    } catch (e) {
      console.warn("Sign out failed", e);
      setStatusMsg("Failed to sign out.");
    } finally {
      setIsSigningOut(false);
    }
  };

  const [streakDays, setStreakDays] = useState<{ date: string; lanesTouched: Lane[] }[]>([]);
  const [streak, setStreak] = useState(0);
  const [totalCompleted, setTotalCompleted] = useState(0);
  const [weeklyStudyHours, setWeeklyStudyHours] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const loadProfileStats = useCallback(async () => {
    try {
      await loadUserProfile();
      const user = auth.currentUser;
      if (!user) return;
      
      const doneCount = tasks.filter((t) => t.status === "done").length;
      setTotalCompleted(doneCount);

      const computedStreak = await getCurrentStreak();
      setStreak(computedStreak);

      const checkInsSnapshot = await getDocs(collection(firestoreDb, 'users', user.uid, 'dailyCheckIns'));
      const checkIns = checkInsSnapshot.docs.map(d => d.data() as { date: string, lanesTouched: string });
      checkIns.sort((a, b) => a.date.localeCompare(b.date));
      
      const last14 = checkIns.slice(-14).map((c) => ({
        date: c.date,
        lanesTouched: c.lanesTouched ? JSON.parse(c.lanesTouched) as Lane[] : [],
      }));
      setStreakDays(last14);

      const sessionsSnapshot = await getDocs(collection(firestoreDb, 'users', user.uid, 'studySessions'));
      const sessions = sessionsSnapshot.docs.map(d => d.data() as { startedAt: string, durationMinutes: number });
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

  const handleAuthNotion = async () => {
    const rawTokenInput = notionTokenInput.trim();
    const rawTargetInput = notionTargetInput.trim();

    // Auto-extract clean token (ntn_... or secret_...) and target ID (32 hex characters) if full URL was pasted
    const cleanToken = extractCleanNotionToken(rawTokenInput || rawTargetInput);
    const cleanTarget = extractCleanNotionTargetId(rawTargetInput || rawTokenInput);

    if (!cleanToken) {
      setStatusMsg("Please enter your Notion Integration Token (starts with ntn_ or secret_).");
      return;
    }
    if (!cleanTarget) {
      setStatusMsg("Please enter or select a Notion Database/Page ID.");
      return;
    }

    // Reflect cleaned values in form
    setNotionTokenInput(cleanToken);
    setNotionTargetInput(cleanTarget);

    setIsAuthNotion(true);
    setStatusMsg(null);

    try {
      const res = await authenticateNotion(cleanToken, cleanTarget);
      if (res.valid) {
        await useIntegrationStore.getState().syncNow();
        setStatusMsg(`✅ Connected Notion Workspace (${res.workspaceName || res.botName})!`);
      } else {
        setStatusMsg(res.error || "Failed to authenticate Notion Integration Token.");
      }
    } catch (e: any) {
      setStatusMsg(e.message || "Error connecting to Notion API.");
    } finally {
      setIsAuthNotion(false);
    }
  };

  const handleFetchNotionTargetsList = async () => {
    const tokenToUse = notionTokenInput.trim() || notionToken.trim();
    if (!tokenToUse) {
      setStatusMsg("Please enter a Notion API Token first to search databases.");
      return;
    }

    setIsFetchingTargets(true);
    try {
      const results = await fetchNotionTargets(tokenToUse);
      setNotionTargetsList(results);
      if (results.length === 0) {
        setStatusMsg("No shared databases/pages found. Ensure your Notion integration has access!");
      } else {
        setStatusMsg(`Found ${results.length} accessible Notion database(s)/page(s).`);
      }
    } catch (e) {
      setStatusMsg("Failed to search Notion workspace.");
    } finally {
      setIsFetchingTargets(false);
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
  const notionAuthStatus = isAuthValidFor30Days(notionAuthenticatedAt);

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

        {/* Status Message Alert */}
        {statusMsg && (
          <View className="mt-2 mb-1 flex-row items-center justify-between rounded-xl bg-slate-900 px-4 py-2.5 shadow-sm">
            <Text
              className="text-xs font-semibold text-white flex-1 pr-2"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              {statusMsg}
            </Text>
            <Pressable onPress={() => setStatusMsg(null)}>
              <Ionicons name="close" size={16} color="#94A3B8" />
            </Pressable>
          </View>
        )}

        {/* Edit Name & Profile Info Card */}
        <View className="mt-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-2">
              <Text
                className="text-xs font-semibold uppercase tracking-wider text-slate-400"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Display Name
              </Text>
              <Text
                className="text-lg font-bold text-slate-900"
                style={{ fontFamily: "SpaceGrotesk_700Bold" }}
              >
                {userName || "Friend"}
              </Text>
              <Text
                className="text-xs text-slate-500 font-medium mt-0.5"
                style={{ fontFamily: "Inter_500Medium" }}
              >
                {userFocus || "Stay Focused & Productive"}
              </Text>
            </View>

            <Pressable
              onPress={() => setIsEditingName(!isEditingName)}
              className="flex-row items-center gap-1.5 rounded-xl bg-indigo-50 border border-indigo-200/80 px-3 py-1.5 active:bg-indigo-100"
            >
              <Ionicons name={isEditingName ? "close" : "pencil"} size={14} color="#4F46E5" />
              <Text
                className="text-xs font-bold text-indigo-700"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                {isEditingName ? "Cancel" : "Edit Name"}
              </Text>
            </Pressable>
          </View>

          {isEditingName && (
            <View className="mt-4 border-t border-slate-100 pt-3">
              <Text
                className="mb-1 text-xs font-semibold text-slate-700"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Your Name
              </Text>
              <TextInput
                className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 font-medium"
                style={{ fontFamily: "Inter_500Medium" }}
                placeholder="Enter your name..."
                placeholderTextColor="#94A3B8"
                value={nameInput}
                onChangeText={setNameInput}
              />

              <Text
                className="mb-1 text-xs font-semibold text-slate-700"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Personal Goal / Focus Motto
              </Text>
              <TextInput
                className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 font-medium"
                style={{ fontFamily: "Inter_500Medium" }}
                placeholder="e.g. Crush daily goals & study hard..."
                placeholderTextColor="#94A3B8"
                value={focusInput}
                onChangeText={setFocusInput}
              />

              <Pressable
                onPress={handleSaveProfileInfo}
                disabled={isSavingName || !nameInput.trim()}
                className="flex-row items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 active:bg-indigo-700 shadow-sm"
              >
                {isSavingName ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text
                    className="text-xs font-bold text-white"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Save Profile Name
                  </Text>
                )}
              </Pressable>
            </View>
          )}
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

        {/* Account Management */}
        <View className="mt-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <View className="mb-4">
            <View className="flex-row items-center justify-between">
              <Text
                className="text-sm font-bold text-slate-900"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Cloud Sync Account
              </Text>
              <View className={`rounded-full px-2 py-0.5 border ${currentUser?.isAnonymous ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200'}`}>
                <Text className={`text-[10px] font-bold ${currentUser?.isAnonymous ? 'text-amber-700' : 'text-emerald-700'}`} style={{ fontFamily: "Inter_600SemiBold" }}>
                  {currentUser?.isAnonymous ? "Guest Mode" : "Signed In"}
                </Text>
              </View>
            </View>
            
            {/* Account Details Box */}
            <View className="mt-2.5 rounded-xl border border-slate-200/80 bg-slate-50 p-3">
              <View className="flex-row items-center gap-2 mb-1">
                <Ionicons name={currentUser?.isAnonymous ? "person-outline" : "mail-outline"} size={15} color="#4F46E5" />
                <Text className="text-xs font-bold text-slate-800" style={{ fontFamily: "Inter_600SemiBold" }}>
                  {currentUser?.email || (currentUser?.isAnonymous ? "Guest Account (Local Only)" : "Not Signed In")}
                </Text>
              </View>
              {currentUser?.uid && (
                <Text className="text-[10px] text-slate-400 font-mono mb-2.5" style={{ fontFamily: "JetBrainsMono_400Regular" }}>
                  UID: {currentUser.uid}
                </Text>
              )}
              {currentUser?.uid && (
                <Pressable
                  onPress={async () => {
                    try {
                      setStatusMsg("Uploading tasks to Cloud...");
                      const user = auth.currentUser;
                      if (!user) {
                        setStatusMsg("❌ Error: No authenticated user found.");
                        return;
                      }

                      const tasks = useTaskStore.getState().tasks;
                      let uploadedCount = 0;

                      // Direct test write to check permissions
                      await setDoc(
                        doc(firestoreDb, 'users', user.uid, 'tasks', '_sync_test'),
                        { test: true, updatedAt: new Date().toISOString() },
                        { merge: true }
                      );

                      // Upload all tasks explicitly with sanitizeForCloud
                      for (const t of tasks) {
                        if (t && t.id) {
                          const cleanTask = sanitizeForCloud(t);
                          await setDoc(doc(firestoreDb, 'users', user.uid, 'tasks', t.id), cleanTask, { merge: true });
                          uploadedCount++;
                        }
                      }

                      // Re-hydrate store from Firestore
                      await useTaskStore.getState().hydrate();
                      await useProjectStore.getState().hydrate();

                      setStatusMsg(`✅ Successfully synced ${uploadedCount} tasks to Cloud!`);
                    } catch (err: any) {
                      console.error("Force sync error:", err);
                      setStatusMsg(`❌ Cloud Sync Error: ${err.message || err.code || "Permission Denied"}`);
                    }
                  }}
                  className="flex-row items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 active:bg-indigo-700"
                >
                  <Ionicons name="cloud-upload-outline" size={14} color="#FFF" />
                  <Text className="text-xs font-bold text-white" style={{ fontFamily: "Inter_600SemiBold" }}>
                    Force Sync Data to Cloud Now
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
          
          <View className="gap-3">
            {currentUser?.isAnonymous && !showLinkForm && (
              <Pressable
                onPress={() => setShowLinkForm(true)}
                className="flex-row items-center justify-center gap-2 rounded-xl bg-indigo-50 border border-indigo-200/80 px-4 py-3 active:bg-indigo-100"
              >
                <Ionicons name="mail" size={16} color="#4F46E5" />
                <Text
                  className="text-xs font-bold text-indigo-700"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  Link Email to Save Data Across Devices
                </Text>
              </Pressable>
            )}

            {currentUser?.isAnonymous && showLinkForm && (
              <View className="bg-slate-50 border border-slate-200/80 p-3.5 rounded-xl">
                <Text className="text-xs font-bold text-slate-700 mb-2" style={{ fontFamily: "Inter_600SemiBold" }}>
                  Create an account to save guest data
                </Text>
                <TextInput
                  className="mb-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                  style={{ fontFamily: "Inter_500Medium" }}
                  placeholder="Email"
                  value={linkEmail}
                  onChangeText={setLinkEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
                <TextInput
                  className="mb-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                  style={{ fontFamily: "Inter_500Medium" }}
                  placeholder="Password (min 6 characters)"
                  value={linkPassword}
                  onChangeText={setLinkPassword}
                  secureTextEntry
                />
                <View className="flex-row gap-2">
                  <Pressable
                    onPress={() => setShowLinkForm(false)}
                    className="flex-1 py-2.5 rounded-lg border border-slate-200 items-center justify-center"
                  >
                    <Text className="text-xs font-semibold text-slate-600">Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleLinkAccount}
                    disabled={isLinkingAccount}
                    className="flex-1 py-2.5 rounded-lg bg-indigo-600 items-center justify-center"
                  >
                    {isLinkingAccount ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Text className="text-xs font-semibold text-white">Save Account</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            )}

            <Pressable
              onPress={handleSignOut}
              disabled={isSigningOut}
              className="flex-row items-center justify-center gap-2 rounded-xl bg-red-50 border border-red-200/80 px-4 py-3 active:bg-red-100"
            >
              {isSigningOut ? (
                <ActivityIndicator color="#DC2626" size="small" />
              ) : (
                <>
                  <Ionicons name="log-out-outline" size={16} color="#DC2626" />
                  <Text
                    className="text-xs font-bold text-red-600"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Sign Out & Change Account
                  </Text>
                </>
              )}
            </Pressable>
          </View>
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

          {/* 4. Notion Card (Official Notion SVG Logo) */}
          <View className="mt-3 overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/50">
            <Pressable
              onPress={() => setExpandedCard(expandedCard === "notion" ? null : "notion")}
              className="flex-row items-center justify-between p-3.5"
            >
              <View className="flex-row items-center gap-3 flex-1 pr-2">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200/80 shadow-sm">
                  <NotionLogo size={22} />
                </View>

                <View className="flex-1">
                  <Text
                    className="text-sm font-bold text-slate-900"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Notion Workspace Sync
                  </Text>
                  <Text
                    className="text-[11px] text-slate-500"
                    style={{ fontFamily: "Inter_400Regular" }}
                    numberOfLines={1}
                  >
                    {notionAuthenticated && notionAuthStatus.isValid
                      ? `Auto-checking Notion questions & tasks`
                      : "Connect Notion Database or Page"}
                  </Text>
                </View>
              </View>

              {/* Status Badge & Disconnect */}
              <View className="flex-row items-center gap-2">
                {notionAuthenticated && notionAuthStatus.isValid && (
                  <Pressable
                    onPress={async () => {
                      await disconnectNotion();
                      setNotionTokenInput("");
                      setNotionTargetInput("");
                      setStatusMsg("Disconnected Notion integration.");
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
                    notionAuthenticated && notionAuthStatus.isValid
                      ? "bg-emerald-50 border-emerald-200/80"
                      : "bg-slate-100 border-slate-200"
                  }`}
                >
                  <Text
                    className={`text-[10px] font-bold ${
                      notionAuthenticated && notionAuthStatus.isValid ? "text-emerald-700" : "text-slate-600"
                    }`}
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    {notionAuthenticated && notionAuthStatus.isValid ? "Active" : "Not Connected"}
                  </Text>
                </View>

                <Ionicons
                  name={expandedCard === "notion" ? "chevron-up" : "chevron-down"}
                  size={16}
                  color="#94A3B8"
                />
              </View>
            </Pressable>

            {/* Expandable Form Panel */}
            {expandedCard === "notion" && (
              <View className="border-t border-slate-200/80 bg-white p-3.5">
                {notionAuthenticated && notionAuthStatus.isValid ? (
                  <View className="py-2">
                    <View className="flex-row items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200/80 px-4 py-2.5 mb-3">
                      <Ionicons name="checkmark-circle" size={18} color="#059669" />
                      <View className="flex-1">
                        <Text
                          className="text-xs font-bold text-emerald-800"
                          style={{ fontFamily: "Inter_600SemiBold" }}
                        >
                          Notion Connected · Checklist Auto-Sync Active
                        </Text>
                        <Text className="text-[10px] text-emerald-700 font-mono mt-0.5" style={{ fontFamily: "JetBrainsMono_400Regular" }}>
                          Target ID: {notionTargetId}
                        </Text>
                      </View>
                    </View>

                    <Text className="mb-1 text-[11px] font-semibold text-slate-600" style={{ fontFamily: "Inter_600SemiBold" }}>
                      Target Notion Page/Database ID
                    </Text>
                    <View className="flex-row gap-2 mb-2">
                      <TextInput
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 font-medium"
                        style={{ fontFamily: "Inter_500Medium" }}
                        placeholder="Database or Page ID..."
                        value={notionTargetInput}
                        onChangeText={setNotionTargetInput}
                        autoCapitalize="none"
                      />
                      <Pressable
                        onPress={async () => {
                          await setNotionTargetId(notionTargetInput);
                          setStatusMsg("Updated Notion Target ID!");
                        }}
                        className="rounded-xl bg-slate-900 px-3 py-2 items-center justify-center"
                      >
                        <Text className="text-xs font-bold text-white" style={{ fontFamily: "Inter_600SemiBold" }}>
                          Update
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <>
                    <Text
                      className="mb-1.5 text-[11px] font-semibold text-slate-600"
                      style={{ fontFamily: "Inter_600SemiBold" }}
                    >
                      1. Notion Integration Token (secret_...)
                    </Text>
                    <TextInput
                      className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 font-medium"
                      style={{ fontFamily: "Inter_500Medium" }}
                      placeholder="secret_xxxxxxxxxxxxxxxxxxxxxxxxxx"
                      placeholderTextColor="#94A3B8"
                      value={notionTokenInput}
                      onChangeText={setNotionTokenInput}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                    />

                    <Text
                      className="mb-1.5 text-[11px] font-semibold text-slate-600"
                      style={{ fontFamily: "Inter_600SemiBold" }}
                    >
                      2. Target Notion Database or Page ID
                    </Text>
                    <TextInput
                      className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 font-medium"
                      style={{ fontFamily: "Inter_500Medium" }}
                      placeholder="e.g. 32-character ID from Notion URL"
                      placeholderTextColor="#94A3B8"
                      value={notionTargetInput}
                      onChangeText={setNotionTargetInput}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />

                    <Pressable
                      onPress={handleFetchNotionTargetsList}
                      disabled={isFetchingTargets || (!notionTokenInput.trim() && !notionToken.trim())}
                      className="mb-3 flex-row items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 active:bg-indigo-100"
                    >
                      {isFetchingTargets ? (
                        <ActivityIndicator color="#4F46E5" size="small" />
                      ) : (
                        <>
                          <Ionicons name="search-outline" size={14} color="#4F46E5" />
                          <Text
                            className="text-xs font-bold text-indigo-700"
                            style={{ fontFamily: "Inter_600SemiBold" }}
                          >
                            Search Shared Notion Databases/Pages
                          </Text>
                        </>
                      )}
                    </Pressable>

                    {notionTargetsList.length > 0 && (
                      <View className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 gap-1.5">
                        <Text className="text-[11px] font-bold text-slate-700 mb-1" style={{ fontFamily: "Inter_600SemiBold" }}>
                          Select Target from Workspace:
                        </Text>
                        {notionTargetsList.map((target) => (
                          <Pressable
                            key={target.id}
                            onPress={() => setNotionTargetInput(target.id.replace(/-/g, ""))}
                            className="flex-row items-center justify-between p-2 rounded-lg bg-white border border-slate-200/80 active:bg-indigo-50"
                          >
                            <Text className="text-xs font-semibold text-slate-800 flex-1 pr-2" style={{ fontFamily: "Inter_600SemiBold" }}>
                              {target.title}
                            </Text>
                            <Ionicons name="arrow-forward-circle" size={16} color="#4F46E5" />
                          </Pressable>
                        ))}
                      </View>
                    )}

                    <Pressable
                      onPress={handleAuthNotion}
                      disabled={isAuthNotion || !notionTokenInput.trim() || !notionTargetInput.trim()}
                      className="flex-row items-center justify-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2.5 active:bg-slate-800 shadow-sm"
                    >
                      {isAuthNotion ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text
                          className="text-xs font-bold text-white"
                          style={{ fontFamily: "Inter_600SemiBold" }}
                        >
                          Connect & Activate Notion Sync
                        </Text>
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
            KeepMyTrack v1.0.0 · Local-First Productivity Engine
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
