import { View, Text } from "react-native";
import { colors } from "../../theme/tokens";

interface DayData {
  label: string;
  minutes: number;
}

interface WeeklyMinutesChartProps {
  data: DayData[];
  maxMinutes?: number;
}

const BAR_MAX_HEIGHT = 90;

export default function WeeklyMinutesChart({
  data,
  maxMinutes,
}: WeeklyMinutesChartProps) {
  const max = maxMinutes ?? Math.max(1, ...data.map((d) => d.minutes));
  const totalMinutes = data.reduce((sum, d) => sum + d.minutes, 0);
  const totalHours = (totalMinutes / 60).toFixed(1);

  return (
    <View className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
      {/* Header */}
      <View className="mb-4 flex-row items-baseline justify-between">
        <Text
          className="text-xs font-semibold uppercase tracking-wider text-slate-400"
          style={{ fontFamily: "Inter_600SemiBold" }}
        >
          Study Time This Week
        </Text>
        <View className="flex-row items-baseline gap-1">
          <Text
            className="text-2xl font-bold text-violet-600"
            style={{ fontFamily: "JetBrainsMono_700Bold" }}
          >
            {totalHours}
          </Text>
          <Text
            className="text-xs font-medium text-slate-500"
            style={{ fontFamily: "Inter_500Medium" }}
          >
            hrs
          </Text>
        </View>
      </View>

      {/* Bars */}
      <View className="flex-row items-end justify-between">
        {data.map((day, index) => {
          const height = max > 0 ? (day.minutes / max) * BAR_MAX_HEIGHT : 0;
          const isToday = index === new Date().getDay() - 1;

          return (
            <View key={day.label} className="items-center" style={{ flex: 1 }}>
              {/* Minutes label */}
              {day.minutes > 0 && (
                <Text
                  className="mb-1 text-[9px] font-semibold text-violet-600"
                  style={{ fontFamily: "JetBrainsMono_500Medium" }}
                >
                  {day.minutes}m
                </Text>
              )}

              {/* Bar */}
              <View
                className="w-5 rounded-t-lg"
                style={{
                  height: Math.max(height, 4),
                  backgroundColor:
                    day.minutes > 0 ? colors.accent.study : "#F1F5F9",
                }}
              />

              {/* Day label */}
              <Text
                className={`mt-2 text-[11px] font-medium ${
                  isToday ? "font-semibold text-slate-900" : "text-slate-400"
                }`}
                style={{ fontFamily: "Inter_500Medium" }}
              >
                {day.label}
              </Text>

              {/* Today indicator dot */}
              {isToday && (
                <View className="mt-1 h-1 w-1 rounded-full bg-violet-600" />
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}
