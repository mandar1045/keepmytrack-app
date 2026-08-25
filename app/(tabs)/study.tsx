import { useState, useCallback, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Modal,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Crypto from "expo-crypto";
import { useTaskStore } from "../../store/taskStore";
import { useProjectStore } from "../../store/projectStore";
import { auth, db as firestoreDb } from "../../lib/firebase";
import { collection, doc, getDocs, setDoc } from "firebase/firestore";
import PomodoroTimer from "../../components/study/PomodoroTimer";
import WeeklyMinutesChart from "../../components/study/WeeklyMinutesChart";
import TaskRow from "../../components/task/TaskRow";
import { colors } from "../../theme/tokens";
import { useRouter } from "expo-router";

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function StudyScreen() {
  const router = useRouter();
  const { getTasksByLane, completeTask, deleteTask } = useTaskStore();
  const { getProjectsByLane, addProject } = useProjectStore();
  const [timerVisible, setTimerVisible] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [weeklyData, setWeeklyData] = useState(
    DAY_LABELS.map((label) => ({ label, minutes: 0 }))
  );
  const [refreshing, setRefreshing] = useState(false);

  const studyProjects = getProjectsByLane("study");
  const studyTasks = getTasksByLane("study");

  const loadWeeklyData = useCallback(async () => {
    try {
      const user = auth.currentUser;
      if (!user) return;
      const snapshot = await getDocs(collection(firestoreDb, 'users', user.uid, 'studySessions'));
      const sessions = snapshot.docs.map(d => d.data() as { startedAt: string, durationMinutes: number });

      const now = new Date();
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - now.getDay() + 1);
      weekStart.setHours(0, 0, 0, 0);

      const weekData = DAY_LABELS.map((label, index) => {
        const dayDate = new Date(weekStart);
        dayDate.setDate(weekStart.getDate() + index);
        const dayStr = dayDate.toISOString().slice(0, 10);

        const dayMinutes = sessions
          .filter((s) => s.startedAt.slice(0, 10) === dayStr)
          .reduce((sum, s) => sum + s.durationMinutes, 0);

        return { label, minutes: dayMinutes };
      });

      setWeeklyData(weekData);
    } catch (e) {
      console.warn("Failed to load weekly data:", e);
    }
  }, []);

  useEffect(() => {
    loadWeeklyData();
  }, [loadWeeklyData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await useTaskStore.getState().hydrate();
    await loadWeeklyData();
    setRefreshing(false);
  }, [loadWeeklyData]);

  const handleStartSession = (project: { id: string; name: string }) => {
    setSelectedSubject(project);
    setTimerVisible(true);
  };

  const handleSessionComplete = async (durationMinutes: number) => {
    if (!selectedSubject) return;

    const now = new Date().toISOString();
    const user = auth.currentUser;
    if (user) {
      const sessionId = Crypto.randomUUID();
      await setDoc(doc(firestoreDb, 'users', user.uid, 'studySessions', sessionId), {
        id: sessionId,
        projectId: selectedSubject.id,
        startedAt: now,
        endedAt: now,
        durationMinutes,
      });
    }

    setTimerVisible(false);
    setSelectedSubject(null);
    await loadWeeklyData();
  };

  const handlePress = (task: any) => {
    router.push(`/task/${task.id}` as any);
  };

  const getSubjectTaskCount = (projectId: string) =>
    studyTasks.filter((t) => t.projectId === projectId && t.status !== "done")
      .length;

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={["top"]}>
      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent.study}
          />
        }
      >
        {/* Header */}
        <View className="pt-4 pb-2">
          <Text
            className="text-3xl font-bold text-slate-900"
            style={{ fontFamily: "SpaceGrotesk_700Bold" }}
          >
            Study Hub
          </Text>
          <Text
            className="mt-0.5 text-sm text-slate-500"
            style={{ fontFamily: "Inter_400Regular" }}
          >
            Subject focus & weekly study minutes
          </Text>
        </View>

        {/* Weekly Minutes Chart */}
        <View className="mt-3">
          <WeeklyMinutesChart data={weeklyData} />
        </View>

        {/* Subjects Section */}
        <View className="mt-6">
          <View className="mb-3 flex-row items-center justify-between px-1">
            <Text
              className="text-xs font-semibold uppercase tracking-wider text-slate-500"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              Subjects
            </Text>
          </View>

          {studyProjects.length > 0 ? (
            studyProjects.map((project) => {
              const taskCount = getSubjectTaskCount(project.id);

              return (
                <Pressable
                  key={project.id}
                  onPress={() =>
                    handleStartSession({
                      id: project.id,
                      name: project.name,
                    })
                  }
                  className="mb-2.5 flex-row items-center rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm active:bg-slate-50"
                >
                  <View className="mr-3.5 h-10 w-1 rounded-full bg-violet-600" />
                  <View className="flex-1">
                    <Text
                      className="text-base font-semibold text-slate-900"
                      style={{ fontFamily: "Inter_600SemiBold" }}
                    >
                      {project.name}
                    </Text>
                    <Text
                      className="mt-0.5 text-xs text-slate-500"
                      style={{ fontFamily: "JetBrainsMono_500Medium" }}
                    >
                      {taskCount} {taskCount === 1 ? "task" : "tasks"} remaining
                    </Text>
                  </View>

                  <View className="h-10 w-10 items-center justify-center rounded-full bg-violet-50">
                    <Ionicons
                      name="play"
                      size={18}
                      color={colors.accent.study}
                    />
                  </View>
                </Pressable>
              );
            })
          ) : (
            <View className="items-center rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <Text
                className="text-center text-xs font-medium text-slate-500"
                style={{ fontFamily: "Inter_400Regular" }}
              >
                No study subjects configured yet.
              </Text>
            </View>
          )}
        </View>

        {/* Study Tasks */}
        {studyTasks.length > 0 && (
          <View className="mt-6">
            <Text
              className="mb-3 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              Study Tasks
            </Text>
            {studyTasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                onComplete={() => completeTask(task.id)}
                onDelete={() => deleteTask(task.id)}
                onPress={() => handlePress(task)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Pomodoro Timer Modal */}
      <Modal
        visible={timerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTimerVisible(false)}
      >
        <View className="flex-1 justify-center bg-slate-900/50 px-6 backdrop-blur-sm">
          <PomodoroTimer
            subjectName={selectedSubject?.name ?? "Study"}
            onComplete={handleSessionComplete}
            onClose={() => setTimerVisible(false)}
          />
        </View>
      </Modal>
    </SafeAreaView>
  );
}
