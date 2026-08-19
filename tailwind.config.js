/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: "#F8FAFC",
          surface: "#FFFFFF",
          subtle: "#F1F5F9",
          elevated: "#FFFFFF",
        },
        accent: {
          work: "#4F46E5",
          study: "#7C3AED",
          daily: "#059669",
        },
        danger: "#DC2626",
        warning: "#D97706",
        text: {
          DEFAULT: "#0F172A",
          secondary: "#475569",
          muted: "#94A3B8",
        },
        border: {
          DEFAULT: "#E2E8F0",
          subtle: "#F1F5F9",
          focus: "#4F46E5",
        },
      },
      fontFamily: {
        display: ["SpaceGrotesk_700Bold", "SpaceGrotesk_600SemiBold", "SpaceGrotesk_500Medium"],
        body: ["Inter_400Regular", "Inter_500Medium", "Inter_600SemiBold"],
        mono: ["JetBrainsMono_400Regular", "JetBrainsMono_500Medium", "JetBrainsMono_700Bold"],
      },
    },
  },
  plugins: [],
};
