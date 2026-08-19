import { useEffect, useState } from "react";
import { Redirect } from "expo-router";
import { View, ActivityIndicator } from "react-native";
import { useUserStore } from "../store/userStore";

export default function Index() {
  const { isOnboarded, userName, loadUserProfile } = useUserStore();
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadUserProfile().finally(() => {
      setIsLoading(false);
    });
  }, [loadUserProfile]);

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-900">
        <ActivityIndicator color="#6366F1" size="large" />
      </View>
    );
  }

  if (!isOnboarded && !userName) {
    return <Redirect href="/onboarding" />;
  }

  return <Redirect href="/(tabs)/today" />;
}
