const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// Allow importing .sql files for Drizzle migrations and .wasm for expo-sqlite
config.resolver.sourceExts.push("sql");
config.resolver.assetExts.push("wasm");

module.exports = withNativeWind(config, { input: "./global.css" });
