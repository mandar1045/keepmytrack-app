import { useEffect, useState } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import {
  SpaceGrotesk_500Medium,
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
} from "@expo-google-fonts/space-grotesk";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
} from "@expo-google-fonts/jetbrains-mono";
import * as SplashScreen from "expo-splash-screen";

import "../global.css";
import { auth } from "../lib/firebase";
import { onAuthStateChanged, type User } from "firebase/auth";
import { useTaskStore } from "../store/taskStore";
import { useProjectStore } from "../store/projectStore";
import { useUserStore } from "../store/userStore";
import { useIntegrationStore } from "../store/integrationStore";
import { requestNotificationPermissions } from "../lib/notifications";

// Keep splash screen visible while we load resources
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [isHydrated, setIsHydrated] = useState(false);
  const router = useRouter();
  const segments = useSegments();
  const [fontsLoaded, fontError] = useFonts({
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });
  const isOnboarded = useUserStore((s) => s.isOnboarded);

  useEffect(() => {
    let isMounted = true;
    let isResolved = false;
    let unsubscribe: () => void;

    async function prepare() {
      try {
        await new Promise<void>((resolve) => {
          const timeout = setTimeout(() => {
            if (!isResolved) {
              isResolved = true;
              if (isMounted) setUser(auth.currentUser ?? null);
              resolve();
            }
          }, 600);

          unsubscribe = onAuthStateChanged(auth, (u) => {
            if (isMounted) {
              setUser(u);
            }
            if (!isResolved) {
              isResolved = true;
              clearTimeout(timeout);
              resolve();
            }
          });
        });

        if (isMounted) setIsHydrated(true);

        void requestNotificationPermissions().catch((error) =>
          console.warn("Notification permission request failed:", error)
        );
      } catch (e) {
        console.warn("Initialization error:", e);
        if (isMounted) setIsHydrated(true);
      }
    }
    prepare();

    return () => {
      isMounted = false;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  // When user changes after initial hydration (e.g. login/logout), re-hydrate profile
  useEffect(() => {
    if (!isHydrated || user === undefined) return;
    void Promise.all([
      useUserStore.getState().loadUserProfile(),
      useTaskStore.getState().hydrate(),
      useProjectStore.getState().hydrate(),
      useIntegrationStore.getState().loadConfig(),
    ]).catch((err) => console.warn("Re-hydration error:", err));
  }, [user, isHydrated]);

  useEffect(() => {
    if (isHydrated) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isHydrated]);

  useEffect(() => {
    if (user === undefined || !isHydrated) return;
    
    const currentRoute = segments[0] as string | undefined;
    const inAuthRoute = currentRoute === "login";
    const isLandingScreen = !currentRoute || (currentRoute as string) === "index";
    
    if (!user && !inAuthRoute) {
      // Not authenticated → go to login
      router.replace("/login");
    } else if (user && (inAuthRoute || isLandingScreen)) {
      // Authenticated user on login/landing screen → go straight to main workspace tab
      router.replace("/(tabs)/today");
    }
  }, [user, isHydrated, segments]);

  if (!isHydrated) {
    return null;
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "#F8FAFC" },
          animation: "fade",
        }}
      />
    </>
  );
}
