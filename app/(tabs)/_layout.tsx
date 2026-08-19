import { useEffect } from "react";
import { Tabs } from "expo-router";
import { View, Platform, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../theme/tokens";
import { useIntegrationStore } from "../../store/integrationStore";
import { useUserStore } from "../../store/userStore";

type TabIcon = React.ComponentProps<typeof Ionicons>["name"];

interface TabConfig {
  name: string;
  title: string;
  icon: TabIcon;
  iconFocused: TabIcon;
}

const tabsConfig: TabConfig[] = [
  { name: "today", title: "Today", icon: "today-outline", iconFocused: "today" },
  { name: "inbox", title: "Inbox", icon: "file-tray-outline", iconFocused: "file-tray" },
  { name: "history", title: "History", icon: "calendar-outline", iconFocused: "calendar" },
  { name: "study", title: "Study", icon: "book-outline", iconFocused: "book" },
  { name: "profile", title: "You", icon: "person-outline", iconFocused: "person" },
];

export default function TabLayout() {
  const { avatarUri, loadUserProfile } = useUserStore();

  useEffect(() => {
    useIntegrationStore.getState().startAutoSync();
    loadUserProfile();
  }, [loadUserProfile]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: "#FFFFFF",
          borderTopColor: "#E2E8F0",
          borderTopWidth: 1,
          height: Platform.OS === "ios" ? 88 : 68,
          paddingBottom: Platform.OS === "ios" ? 28 : 10,
          paddingTop: 8,
          elevation: 4,
          shadowColor: "#0F172A",
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
        },
        tabBarActiveTintColor: colors.accent.work,
        tabBarInactiveTintColor: colors.text.muted,
        tabBarLabelStyle: {
          fontFamily: "Inter_600SemiBold",
          fontSize: 11,
          letterSpacing: 0.1,
          marginTop: 2,
        },
      }}
    >
      {tabsConfig.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ focused }) => {
              if (tab.name === "profile" && avatarUri) {
                return (
                  <View className="items-center justify-center">
                    <View
                      className={`h-7 w-7 overflow-hidden rounded-full border-2 ${
                        focused ? "border-indigo-600" : "border-slate-300"
                      }`}
                    >
                      <Image source={{ uri: avatarUri }} className="h-full w-full" />
                    </View>
                  </View>
                );
              }
              return (
                <View className="items-center justify-center">
                  <View
                    className={`h-8 w-12 items-center justify-center rounded-full ${
                      focused ? "bg-indigo-50" : "bg-transparent"
                    }`}
                  >
                    <Ionicons
                      name={focused ? tab.iconFocused : tab.icon}
                      size={20}
                      color={focused ? colors.accent.work : colors.text.muted}
                    />
                  </View>
                </View>
              );
            },
          }}
        />
      ))}
    </Tabs>
  );
}
