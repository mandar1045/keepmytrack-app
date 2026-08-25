import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { auth, db } from "../lib/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { readLocal, syncToCloud, writeLocal } from "../lib/localData";

const PROFILE_KEY = "profile";
const LEGACY_PROFILE_KEY = "focustrack_user_profile_v2";

type StoredProfile = Pick<UserState, "avatarUri" | "userName" | "userFocus" | "isOnboarded">;

const defaultProfile: StoredProfile = {
  avatarUri: null,
  userName: "",
  userFocus: "Stay Focused & Productive",
  isOnboarded: true,
};

function profileFrom(data: Record<string, unknown>): StoredProfile {
  return {
    avatarUri: typeof data.avatarUri === "string" ? data.avatarUri : null,
    userName: typeof data.userName === "string" ? data.userName : "",
    userFocus: typeof data.userFocus === "string" ? data.userFocus : defaultProfile.userFocus,
    isOnboarded: data.isOnboarded === true,
  };
}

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

export const useUserStore = create<UserState>((set, get) => ({
  avatarUri: null,
  userName: "",
  userFocus: "Stay Focused & Productive",
  isOnboarded: false,

  loadUserProfile: async () => {
    let cached = await readLocal<StoredProfile>(PROFILE_KEY, defaultProfile);
    let importedLegacyProfile = false;
    if (!cached.isOnboarded) {
      try {
        const legacyProfile = await AsyncStorage.getItem(LEGACY_PROFILE_KEY);
        if (legacyProfile) {
          cached = profileFrom(JSON.parse(legacyProfile));
          importedLegacyProfile = cached.isOnboarded;
          await writeLocal(PROFILE_KEY, cached);
        }
      } catch (error) {
        console.warn("Failed to import the local profile:", error);
      }
    }
    set(cached);

    try {
      const user = auth.currentUser;
      if (!user) return;
      
      const docRef = doc(db, 'users', user.uid);
      if (importedLegacyProfile) {
        syncToCloud(setDoc(docRef, cached, { merge: true }), "legacy profile import");
      }

      // Await cloud profile check with timeout so routing doesn't jump to onboarding prematurely
      const cloudData = await Promise.race([
        getDoc(docRef).then((snapshot) => (snapshot.exists() ? snapshot.data() : null)),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]).catch((err) => {
        console.warn("Cloud profile fetch warning:", err);
        return null;
      });

      if (cloudData) {
        const profile = profileFrom(cloudData);
        const merged: StoredProfile = {
          userName: profile.userName || user.displayName || cached.userName || "Friend",
          userFocus: profile.userFocus || cached.userFocus,
          avatarUri: profile.avatarUri || user.photoURL || cached.avatarUri,
          isOnboarded: profile.isOnboarded || cached.isOnboarded || Boolean(user.displayName) || true,
        };
        set(merged);
        await writeLocal(PROFILE_KEY, merged);
      } else if (user.displayName || user.email) {
        // If user is authenticated via email/auth provider, infer existing user status
        const inferred: StoredProfile = {
          userName: user.displayName || user.email?.split("@")[0] || cached.userName || "Friend",
          userFocus: cached.userFocus || "Stay Focused & Productive",
          avatarUri: user.photoURL || cached.avatarUri,
          isOnboarded: true,
        };
        set(inferred);
        await writeLocal(PROFILE_KEY, inferred);
        syncToCloud(setDoc(docRef, inferred, { merge: true }), "auto profile sync");
      }
    } catch (e) {
      console.warn("Failed to load user profile from Firestore:", e);
    }
  },

  setAvatarUri: async (uri: string | null) => {
    set({ avatarUri: uri });
    await writeLocal(PROFILE_KEY, { ...get(), avatarUri: uri });
    try {
      const user = auth.currentUser;
      if (!user) return;
      const docRef = doc(db, 'users', user.uid);
      syncToCloud(setDoc(docRef, { avatarUri: uri }, { merge: true }), "profile update");
    } catch (e) {
      console.warn("Failed to save avatar URI:", e);
    }
  },

  setUserName: async (name: string) => {
    set({ userName: name });
    await writeLocal(PROFILE_KEY, { ...get(), userName: name });
    try {
      const user = auth.currentUser;
      if (!user) return;
      const docRef = doc(db, 'users', user.uid);
      syncToCloud(setDoc(docRef, { userName: name }, { merge: true }), "profile update");
    } catch (e) {
      console.warn("Failed to save user name:", e);
    }
  },

  setUserFocus: async (focus: string) => {
    set({ userFocus: focus });
    await writeLocal(PROFILE_KEY, { ...get(), userFocus: focus });
    try {
      const user = auth.currentUser;
      if (!user) return;
      const docRef = doc(db, 'users', user.uid);
      syncToCloud(setDoc(docRef, { userFocus: focus }, { merge: true }), "profile update");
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

    const state = {
      userName: finalName,
      userFocus: finalFocus,
      avatarUri: finalAvatar,
      isOnboarded: true,
    };
    await writeLocal(PROFILE_KEY, state);

    try {
      const user = auth.currentUser;
      if (!user) return;
      const docRef = doc(db, 'users', user.uid);
      syncToCloud(setDoc(docRef, state, { merge: true }), "onboarding save");
    } catch (e) {
      console.warn("Failed to save onboarding data:", e);
    }
  },
}));
