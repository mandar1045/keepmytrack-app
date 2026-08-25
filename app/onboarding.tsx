import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useUserStore } from "../store/userStore";

export default function OnboardingScreen() {
  const router = useRouter();
  const { completeOnboarding } = useUserStore();

  const [name, setName] = useState("");
  const [focus, setFocus] = useState("");
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handlePickPhoto = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        alert("Permission to access gallery is required!");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets[0].uri) {
        setAvatarUri(result.assets[0].uri);
      }
    } catch (e) {
      console.warn("Photo pick error:", e);
    }
  };

  const handleFinish = async () => {
    if (!name.trim()) return;
    setIsSubmitting(true);
    try {
      await completeOnboarding({
        userName: name,
        userFocus: focus,
        avatarUri: avatarUri,
      });
    } catch (e) {
      console.warn("Onboarding finish error:", e);
    } finally {
      setIsSubmitting(false);
      router.replace("/(tabs)/today");
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "padding"}
        className="flex-1"
      >
        <ScrollView
          className="flex-1 px-6 pt-4"
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header Branding */}
          <View className="items-center pt-6 pb-6">
            <View className="mb-4 h-16 w-16 items-center justify-center rounded-3xl bg-indigo-600 shadow-md shadow-indigo-500/20 border border-indigo-500">
              <Ionicons name="sparkles" size={32} color="#FFFFFF" />
            </View>
            <Text
              className="text-3xl font-bold text-slate-900 text-center"
              style={{ fontFamily: "SpaceGrotesk_700Bold" }}
            >
              Welcome to KeepMyTrack
            </Text>
            <Text
              className="mt-1.5 text-xs text-slate-500 text-center px-4 font-medium"
              style={{ fontFamily: "Inter_500Medium" }}
            >
              Your local-first daily commitment & sprint tracker. Let's personalize your workspace!
            </Text>
          </View>

          {/* Card Form Panel */}
          <View className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm">
            {/* Profile Photo Upload */}
            <View className="mb-6 items-center">
              <Pressable onPress={handlePickPhoto} className="relative active:opacity-80">
                {avatarUri ? (
                  <View className="h-24 w-24 overflow-hidden rounded-full border-4 border-indigo-600 shadow-sm">
                    <Image source={{ uri: avatarUri }} className="h-full w-full" />
                  </View>
                ) : (
                  <View className="h-24 w-24 items-center justify-center rounded-full bg-indigo-50 border-2 border-dashed border-indigo-200">
                    <Ionicons name="person-add" size={32} color="#4F46E5" />
                  </View>
                )}
                <View className="absolute bottom-0 right-0 h-8 w-8 items-center justify-center rounded-full bg-slate-900 border-2 border-white shadow-sm">
                  <Ionicons name="camera" size={14} color="#FFFFFF" />
                </View>
              </Pressable>
              <Text
                className="mt-2.5 text-xs text-slate-500 font-medium"
                style={{ fontFamily: "Inter_500Medium" }}
              >
                Tap to choose profile photo
              </Text>
            </View>

            {/* Form Inputs */}
            <View className="gap-4">
              <View>
                <Text
                  className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  What is your name? *
                </Text>
                <TextInput
                  className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 font-medium"
                  style={{ fontFamily: "Inter_500Medium" }}
                  placeholder="e.g. Mandar"
                  placeholderTextColor="#94A3B8"
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                  autoCorrect={false}
                />
              </View>

              <View>
                <Text
                  className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500"
                  style={{ fontFamily: "Inter_600SemiBold" }}
                >
                  Primary Focus / Goal (Optional)
                </Text>
                <TextInput
                  className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 font-medium"
                  style={{ fontFamily: "Inter_500Medium" }}
                  placeholder="e.g. Full-Stack Dev & Fitness"
                  placeholderTextColor="#94A3B8"
                  value={focus}
                  onChangeText={setFocus}
                  autoCapitalize="sentences"
                />
              </View>
            </View>

            {/* Submit Button */}
            <Pressable
              onPress={handleFinish}
              disabled={!name.trim() || isSubmitting}
              className={`mt-6 h-14 flex-row items-center justify-center rounded-2xl shadow-md ${
                name.trim() ? "bg-indigo-600 active:bg-indigo-700 shadow-indigo-500/20" : "bg-slate-200"
              }`}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <View className="flex-row items-center gap-2">
                  <Text
                    className={`text-sm font-bold ${name.trim() ? "text-white" : "text-slate-400"}`}
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Get Started
                  </Text>
                  <Ionicons
                    name="arrow-forward"
                    size={18}
                    color={name.trim() ? "#FFFFFF" : "#94A3B8"}
                  />
                </View>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
