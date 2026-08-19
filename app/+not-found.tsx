import { Link, Stack } from "expo-router";
import { View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/tokens";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Oops!" }} />
      <SafeAreaView className="flex-1 bg-bg items-center justify-center px-6">
        <Text
          className="text-text text-2xl font-bold"
          style={{ fontFamily: "SpaceGrotesk_700Bold" }}
        >
          Screen doesn't exist.
        </Text>
        <Link href="/(tabs)/today" className="mt-4 py-2">
          <Text
            className="text-accent-work text-base"
            style={{ fontFamily: "Inter_500Medium" }}
          >
            Go to Today screen
          </Text>
        </Link>
      </SafeAreaView>
    </>
  );
}
