import { useState } from "react";
import { View, Text, Pressable, ActivityIndicator, TextInput, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { auth } from "../lib/firebase";
import { signInAnonymously, signInWithEmailAndPassword, createUserWithEmailAndPassword } from "firebase/auth";

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  
  const [isGuestLoading, setIsGuestLoading] = useState(false);
  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSignIn = async () => {
    if (!email.trim() || !password.trim()) {
      setErrorMsg("Please enter email and password.");
      return;
    }
    setIsEmailLoading(true);
    setErrorMsg(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (e: any) {
      console.warn("Sign in error:", e);
      if (e.code === 'auth/invalid-credential' || e.code === 'auth/wrong-password' || e.code === 'auth/user-not-found') {
        setErrorMsg("Invalid email or password.");
      } else {
        setErrorMsg(e.message || "Failed to sign in.");
      }
    } finally {
      setIsEmailLoading(false);
    }
  };

  const handleCreateAccount = async () => {
    if (!email.trim() || !password.trim()) {
      setErrorMsg("Please enter email and password.");
      return;
    }
    if (password.length < 6) {
      setErrorMsg("Password must be at least 6 characters.");
      return;
    }
    setIsCreatingAccount(true);
    setErrorMsg(null);
    try {
      await createUserWithEmailAndPassword(auth, email.trim(), password);
    } catch (e: any) {
      console.warn("Create account error:", e);
      if (e.code === 'auth/email-already-in-use') {
        setErrorMsg("Email is already in use.");
      } else if (e.code === 'auth/invalid-email') {
        setErrorMsg("Invalid email address.");
      } else {
        setErrorMsg(e.message || "Failed to create account.");
      }
    } finally {
      setIsCreatingAccount(false);
    }
  };

  const handleGuestLogin = async () => {
    setIsGuestLoading(true);
    setErrorMsg(null);
    try {
      await signInAnonymously(auth);
    } catch (e) {
      console.warn("Anonymous sign in failed:", e);
      setErrorMsg("Failed to sign in as guest.");
    } finally {
      setIsGuestLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-900" edges={["top", "bottom"]}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"} 
        className="flex-1"
      >
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }} keyboardShouldPersistTaps="handled">
          <View className="items-center px-6 py-8 w-full">
            {/* App Logo / Icon */}
            <View className="h-24 w-24 bg-indigo-600 rounded-3xl items-center justify-center shadow-lg border border-indigo-500 mb-6">
              <Ionicons name="flash" size={48} color="#FFFFFF" />
            </View>

            <Text className="text-3xl font-bold text-white mb-2" style={{ fontFamily: "SpaceGrotesk_700Bold" }}>
              KeepMyTrack
            </Text>
            <Text className="text-center text-slate-400 mb-8" style={{ fontFamily: "Inter_400Regular" }}>
              Your personal local-first work, study, and fitness tracker.
            </Text>

            <View className="w-full max-w-sm mb-6">
              <View className="mb-4">
                <Text className="text-slate-400 text-xs font-semibold mb-1.5 ml-1" style={{ fontFamily: "Inter_600SemiBold" }}>
                  EMAIL ADDRESS
                </Text>
                <TextInput
                  className="bg-slate-800 border border-slate-700 text-white px-4 py-3.5 rounded-xl font-medium"
                  style={{ fontFamily: "Inter_500Medium" }}
                  placeholder="you@example.com"
                  placeholderTextColor="#64748B"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoCorrect={false}
                />
              </View>

              <View className="mb-6">
                <Text className="text-slate-400 text-xs font-semibold mb-1.5 ml-1" style={{ fontFamily: "Inter_600SemiBold" }}>
                  PASSWORD
                </Text>
                <TextInput
                  className="bg-slate-800 border border-slate-700 text-white px-4 py-3.5 rounded-xl font-medium"
                  style={{ fontFamily: "Inter_500Medium" }}
                  placeholder="••••••••"
                  placeholderTextColor="#64748B"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
              </View>

              <Pressable
                onPress={handleSignIn}
                disabled={isEmailLoading || isCreatingAccount || isGuestLoading}
                className="w-full flex-row items-center justify-center bg-indigo-600 py-3.5 px-4 rounded-xl mb-3 active:bg-indigo-700"
              >
                {isEmailLoading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text className="text-white font-bold" style={{ fontFamily: "Inter_600SemiBold" }}>
                    Sign In
                  </Text>
                )}
              </Pressable>

              <Pressable
                onPress={handleCreateAccount}
                disabled={isEmailLoading || isCreatingAccount || isGuestLoading}
                className="w-full flex-row items-center justify-center bg-transparent border border-indigo-500 py-3.5 px-4 rounded-xl active:bg-slate-800"
              >
                {isCreatingAccount ? (
                  <ActivityIndicator color="#818CF8" />
                ) : (
                  <Text className="text-indigo-400 font-bold" style={{ fontFamily: "Inter_600SemiBold" }}>
                    Create Account
                  </Text>
                )}
              </Pressable>
            </View>

            <View className="flex-row items-center w-full max-w-sm mb-6">
              <View className="flex-1 h-px bg-slate-800" />
              <Text className="text-slate-500 text-xs font-semibold mx-4" style={{ fontFamily: "Inter_600SemiBold" }}>
                OR
              </Text>
              <View className="flex-1 h-px bg-slate-800" />
            </View>

            {/* Guest Button */}
            <Pressable
              onPress={handleGuestLogin}
              disabled={isEmailLoading || isCreatingAccount || isGuestLoading}
              className="w-full max-w-sm flex-row items-center justify-center gap-3 bg-slate-800 border border-slate-700 py-3.5 px-4 rounded-xl active:bg-slate-700"
            >
              {isGuestLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="person-outline" size={20} color="#94A3B8" />
                  <Text className="text-white font-bold" style={{ fontFamily: "Inter_600SemiBold" }}>
                    Continue as Guest
                  </Text>
                </>
              )}
            </Pressable>

            {errorMsg && (
              <View className="mt-6 bg-red-900/30 border border-red-500/50 p-3 rounded-lg w-full max-w-sm items-center">
                <Text className="text-red-400 text-sm text-center font-medium" style={{ fontFamily: "Inter_500Medium" }}>
                  {errorMsg}
                </Text>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
