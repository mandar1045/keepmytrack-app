import { useState, useRef, useEffect } from "react";
import { View, Text, Pressable, Vibration } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../theme/tokens";
import Svg, { Circle } from "react-native-svg";

interface PomodoroTimerProps {
  subjectName: string;
  onComplete: (durationMinutes: number) => void;
  onClose: () => void;
}

const DEFAULT_MINUTES = 25;
const RADIUS = 90;
const STROKE_WIDTH = 7;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function PomodoroTimer({
  subjectName,
  onComplete,
  onClose,
}: PomodoroTimerProps) {
  const [totalSeconds, setTotalSeconds] = useState(DEFAULT_MINUTES * 60);
  const [remainingSeconds, setRemainingSeconds] = useState(DEFAULT_MINUTES * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<Date | null>(null);

  useEffect(() => {
    if (isRunning && remainingSeconds > 0) {
      intervalRef.current = setInterval(() => {
        setRemainingSeconds((prev) => {
          if (prev <= 1) {
            clearInterval(intervalRef.current!);
            setIsRunning(false);
            setIsComplete(true);
            Vibration.vibrate([0, 500, 200, 500]);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isRunning]);

  const progress = 1 - remainingSeconds / totalSeconds;
  const strokeDashoffset = CIRCUMFERENCE * (1 - progress);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const handlePlayPause = () => {
    if (!isRunning && !startTimeRef.current) {
      startTimeRef.current = new Date();
    }
    setIsRunning(!isRunning);
  };

  const handleStop = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setIsRunning(false);

    const elapsed = totalSeconds - remainingSeconds;
    const minutes = Math.max(1, Math.round(elapsed / 60));
    onComplete(minutes);
  };

  const handleFinish = () => {
    onComplete(DEFAULT_MINUTES);
  };

  const handleReset = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setIsRunning(false);
    setIsComplete(false);
    setRemainingSeconds(DEFAULT_MINUTES * 60);
    startTimeRef.current = null;
  };

  return (
    <View className="items-center rounded-3xl border border-slate-200/90 bg-white p-8 shadow-xl">
      {/* Subject Name */}
      <View className="mb-6 rounded-full border border-violet-100 bg-violet-50 px-4 py-1">
        <Text
          className="text-xs font-semibold uppercase tracking-wider text-violet-700"
          style={{ fontFamily: "Inter_600SemiBold" }}
        >
          {subjectName}
        </Text>
      </View>

      {/* Circular Timer */}
      <View className="relative mb-6 items-center justify-center">
        <Svg
          width={RADIUS * 2 + STROKE_WIDTH * 2}
          height={RADIUS * 2 + STROKE_WIDTH * 2}
        >
          {/* Background circle */}
          <Circle
            cx={RADIUS + STROKE_WIDTH}
            cy={RADIUS + STROKE_WIDTH}
            r={RADIUS}
            stroke="#F1F5F9"
            strokeWidth={STROKE_WIDTH}
            fill="transparent"
          />
          {/* Progress circle */}
          <Circle
            cx={RADIUS + STROKE_WIDTH}
            cy={RADIUS + STROKE_WIDTH}
            r={RADIUS}
            stroke={colors.accent.study}
            strokeWidth={STROKE_WIDTH}
            fill="transparent"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            transform={`rotate(-90, ${RADIUS + STROKE_WIDTH}, ${RADIUS + STROKE_WIDTH})`}
          />
        </Svg>

        {/* Time display */}
        <View className="absolute items-center">
          <Text
            className="text-4xl font-bold text-slate-900"
            style={{ fontFamily: "JetBrainsMono_700Bold" }}
          >
            {formatTime(remainingSeconds)}
          </Text>
          {isRunning && (
            <Text
              className="mt-1 text-xs font-medium text-violet-600"
              style={{ fontFamily: "Inter_500Medium" }}
            >
              deep focus in progress...
            </Text>
          )}
        </View>
      </View>

      {/* Controls */}
      {isComplete ? (
        <View className="items-center">
          <Text
            className="mb-4 text-lg font-bold text-emerald-600"
            style={{ fontFamily: "SpaceGrotesk_700Bold" }}
          >
            Session complete! 🎉
          </Text>
          <View className="flex-row gap-3">
            <Pressable
              onPress={handleFinish}
              className="rounded-xl bg-violet-600 px-6 py-3 shadow-sm active:bg-violet-700"
            >
              <Text
                className="text-sm font-semibold text-white"
                style={{ fontFamily: "Inter_600SemiBold" }}
              >
                Log & Close
              </Text>
            </Pressable>
            <Pressable
              onPress={handleReset}
              className="rounded-xl border border-slate-200 bg-slate-100 px-6 py-3 active:bg-slate-200"
            >
              <Text
                className="text-sm font-medium text-slate-700"
                style={{ fontFamily: "Inter_500Medium" }}
              >
                Again
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View className="flex-row items-center gap-4">
          {(isRunning || remainingSeconds < totalSeconds) && (
            <Pressable
              onPress={handleStop}
              className="h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-slate-100 active:bg-slate-200"
            >
              <Ionicons name="stop" size={20} color={colors.danger} />
            </Pressable>
          )}

          <Pressable
            onPress={handlePlayPause}
            className="h-16 w-16 items-center justify-center rounded-full bg-violet-600 shadow-md active:bg-violet-700"
          >
            <Ionicons
              name={isRunning ? "pause" : "play"}
              size={28}
              color="#FFFFFF"
            />
          </Pressable>

          <Pressable
            onPress={onClose}
            className="h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-slate-100 active:bg-slate-200"
          >
            <Ionicons name="close" size={20} color="#64748B" />
          </Pressable>
        </View>
      )}
    </View>
  );
}
