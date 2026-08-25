import AsyncStorage from "@react-native-async-storage/async-storage";
import { auth } from "./firebase";

const PREFIX = "keepmytrack_v1";

function keyFor(name: string) {
  // Keep data separated after a user signs in, while still allowing the app to
  // work before Firebase Auth has restored its session.
  return `${PREFIX}:${auth.currentUser?.uid ?? "device"}:${name}`;
}

export async function readLocal<T>(name: string, fallback: T): Promise<T> {
  try {
    const value = await AsyncStorage.getItem(keyFor(name));
    return value ? (JSON.parse(value) as T) : fallback;
  } catch (error) {
    console.warn(`Failed to read local ${name}:`, error);
    return fallback;
  }
}

export async function writeLocal(name: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(keyFor(name), JSON.stringify(value));
  } catch (error) {
    console.warn(`Failed to save local ${name}:`, error);
  }
}

import { doc, type DocumentReference } from "firebase/firestore";

/**
 * Safely create a Firestore DocumentReference only if all path segments are non-empty strings.
 * Prevents Firebase SDK internal throw: TypeError: Cannot read properties of undefined (reading 'indexOf')
 */
export function safeDoc(dbInstance: any, ...pathSegments: (string | undefined | null)[]): DocumentReference | null {
  if (!dbInstance) return null;
  for (const seg of pathSegments) {
    if (!seg || typeof seg !== "string" || seg.trim() === "") {
      return null;
    }
  }
  return doc(dbInstance, pathSegments[0]!, ...pathSegments.slice(1) as string[]);
}

/**
 * Firestore rejects `undefined` values. Convert any `undefined` properties
 * into `null` to ensure smooth serialization across platforms.
 */
export function sanitizeForCloud<T extends Record<string, any>>(obj: T): Record<string, any> {
  if (!obj || typeof obj !== "object") return obj;
  const sanitized: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) {
      sanitized[key] = null;
    } else if (value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date)) {
      sanitized[key] = sanitizeForCloud(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

/**
 * Cloud sync must never block an interaction. Local storage is the source of
 * truth for the running app; Firebase is a best-effort backup and sync layer.
 */
export function syncToCloud(operation: Promise<unknown>, description: string): void {
  void operation.catch((error) => {
    console.warn(`Firebase ${description} failed; changes remain saved locally:`, error);
  });
}
