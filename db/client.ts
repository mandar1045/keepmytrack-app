import { drizzle, ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { openDatabaseSync, SQLiteDatabase } from "expo-sqlite";
import { Platform } from "react-native";
import * as schema from "./schema";

let _expoDb: SQLiteDatabase | null = null;
let _db: ExpoSQLiteDatabase<typeof schema> | null = null;

export function getExpoDb(): SQLiteDatabase {
  if (!_expoDb) {
    if (Platform.OS === "web") {
      // expo-sqlite web uses async/openDatabaseSync with web worker or mock
      try {
        _expoDb = openDatabaseSync("focustrack.db");
      } catch (e) {
        console.warn("expo-sqlite web fallback:", e);
        _expoDb = {} as SQLiteDatabase;
      }
    } else {
      _expoDb = openDatabaseSync("focustrack.db");
    }
  }
  return _expoDb;
}

export function getDb(): ExpoSQLiteDatabase<typeof schema> {
  if (!_db) {
    _db = drizzle(getExpoDb(), { schema });
  }
  return _db;
}

// Proxy export for backward compatibility so `db.select()`, `db.insert()`, etc. work as normal
export const db = new Proxy({} as ExpoSQLiteDatabase<typeof schema>, {
  get(_, prop) {
    const instance = getDb();
    const value = (instance as any)[prop];
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export const expoDb = new Proxy({} as SQLiteDatabase, {
  get(_, prop) {
    const instance = getExpoDb();
    const value = (instance as any)[prop];
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
