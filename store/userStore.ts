import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface UserState {
  avatarUri: string | null;
  userName: string;
  userFocus: string;
  isOnboarded: boolean;
  loadUserProfile: () => Promise<void>;
  setAvatarUri: (uri: string | null) => Promise<void>;
  setUserName: (name: string) => Promise<void>;
  setUserFocus: (focus: string) => Promise<void>;
  completeOnboarding: (data: { userName: string; userFocus?: string; avatarUri?: string | null }) => Promise<void>;
}

const STORAGE_KEY = "focustrack_user_profile_v2";

export const useUserStore = create<UserState>((set, get) => ({
  avatarUri: null,
  userName: "",
  userFocus: "Stay Focused & Productive",
  isOnboarded: false,

  loadUserProfile: async () => {
    try {
      const json = await AsyncStorage.getItem(STORAGE_KEY);
      if (json) {
        const parsed = JSON.parse(json);
        set({
          avatarUri: parsed.avatarUri || null,
          userName: parsed.userName || "",
          userFocus: parsed.userFocus || "Stay Focused & Productive",
          isOnboarded: Boolean(parsed.isOnboarded),
        });
      }
    } catch (e) {
      console.warn("Failed to load user profile:", e);
    }
  },

  setAvatarUri: async (uri: string | null) => {
    set({ avatarUri: uri });
    try {
      const current = {
        avatarUri: uri,
        userName: get().userName,
        userFocus: get().userFocus,
        isOnboarded: get().isOnboarded,
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch (e) {
      console.warn("Failed to save avatar URI:", e);
    }
  },

  setUserName: async (name: string) => {
    set({ userName: name });
    try {
      const current = {
        avatarUri: get().avatarUri,
        userName: name,
        userFocus: get().userFocus,
        isOnboarded: get().isOnboarded,
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch (e) {
      console.warn("Failed to save user name:", e);
    }
  },

  setUserFocus: async (focus: string) => {
    set({ userFocus: focus });
    try {
      const current = {
        avatarUri: get().avatarUri,
        userName: get().userName,
        userFocus: focus,
        isOnboarded: get().isOnboarded,
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch (e) {
      console.warn("Failed to save user focus:", e);
    }
  },

  completeOnboarding: async ({ userName, userFocus, avatarUri }) => {
    const finalName = userName.trim() || "Friend";
    const finalFocus = userFocus?.trim() || "Crush daily goals & commitments";
    const finalAvatar = avatarUri || null;

    set({
      userName: finalName,
      userFocus: finalFocus,
      avatarUri: finalAvatar,
      isOnboarded: true,
    });

    try {
      const state = {
        userName: finalName,
        userFocus: finalFocus,
        avatarUri: finalAvatar,
        isOnboarded: true,
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("Failed to save onboarding data:", e);
    }
  },
}));
