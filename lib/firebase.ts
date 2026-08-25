import { Platform } from 'react-native';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, initializeAuth, browserLocalPersistence } from 'firebase/auth';
// @ts-ignore
import { getReactNativePersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: "AIzaSyDVryZ2rwX90LLKX40CVEORAGJzmxXchXA",
  authDomain: "keepmytrack-8c1d7.firebaseapp.com",
  projectId: "keepmytrack-8c1d7",
  storageBucket: "keepmytrack-8c1d7.firebasestorage.app",
  messagingSenderId: "1009161419211",
  appId: "1:1009161419211:web:8d5d1eeea0958e90e7de4e",
  measurementId: "G-PY9SMSQ9EQ"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

const auth = (() => {
  try {
    const persistence = Platform.OS === 'web' || typeof getReactNativePersistence !== 'function'
      ? browserLocalPersistence
      : getReactNativePersistence(AsyncStorage);
    return initializeAuth(app, { persistence });
  } catch (error: any) {
    if (error?.code === "auth/already-initialized") {
      return getAuth(app);
    }
    throw error;
  }
})();

const db = getFirestore(app);

export { app, auth, db };
