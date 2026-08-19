import { View, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, laneColors, type Lane } from "../../theme/tokens";

interface StreakDay {
  date: string;
  lanesTouched: Lane[];
}

interface StreakGridProps {
  days: StreakDay[];
  currentStreak?: number;
}

export default function StreakGrid({ days, currentStreak = 0 }: StreakGridProps) {
  const gridDays: (StreakDay | null)[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = 13; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    const found = days.find((day) => day.date === dateStr);
    gridDays.push(found ?? null);
  }

  const getSquareColor = (day: StreakDay | null): string => {
    if (!day || day.lanesTouched.length === 0) {
      return "#F1F5F9"; // Slate 100
    }
    if (day.lanesTouched.length === 1) {
      return laneColors[day.lanesTouched[0]];
    }
    return colors.accent.work;
  };

  const isToday = (index: number) => index === 13;

  return (
    <View className="mt-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      {/* Header */}
      <View className="mb-3 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <View className="h-7 w-7 items-center justify-center rounded-lg bg-orange-50">
            <Ionicons name="flame" size={16} color="#EA580C" />
          </View>
          <Text
            className="text-xs font-semibold uppercase tracking-wider text-slate-500"
            style={{ fontFamily: "Inter_600SemiBold" }}
          >
            Focus Streak
          </Text>
        </View>

        <View className="flex-row items-baseline gap-1">
          <Text
            className="text-lg font-bold text-slate-900"
            style={{ fontFamily: "SpaceGrotesk_700Bold" }}
          >
            {currentStreak}
          </Text>
          <Text
            className="text-xs font-medium text-slate-500"
            style={{ fontFamily: "Inter_500Medium" }}
          >
            days
          </Text>
        </View>
      </View>

      {/* Grid Columns (Tiles + Bound Labels) */}
      <View className="flex-row items-center justify-between">
        {gridDays.map((day, index) => {
          const squareColor = getSquareColor(day);
          const d = new Date(today);
          d.setDate(d.getDate() - (13 - index));
          const dayLabel = d.toLocaleDateString("en-US", { weekday: "narrow" });
          const showLabel = index % 2 === 0 || index === 13;

          return (
            <View key={index} className="items-center gap-1.5" style={{ flex: 1 }}>
              {/* Tile */}
              <View
                className="h-4 w-4 rounded-md"
                style={{
                  backgroundColor: squareColor,
                  borderWidth: isToday(index) ? 2 : 0,
                  borderColor: isToday(index) ? colors.accent.work : "transparent",
                }}
              />
              {/* Day Label */}
              <Text
                className="text-center text-[10px] font-semibold"
                style={{
                  fontFamily: "Inter_600SemiBold",
                  color: isToday(index) ? colors.accent.work : showLabel ? "#94A3B8" : "transparent",
                }}
              >
                {dayLabel}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}
