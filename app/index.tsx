import { View, ActivityIndicator } from "react-native";

/**
 * Landing screen — just a loading indicator.
 * All routing decisions (login → onboarding → tabs) are handled
 * centrally in _layout.tsx AFTER Firebase auth and store hydration
 * complete. This avoids the race condition where reading local data
 * before auth resolves uses the wrong storage key ("device" vs uid).
 */
export default function Index() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F8FAFC" }}>
      <ActivityIndicator color="#6366F1" size="large" />
    </View>
  );
}
