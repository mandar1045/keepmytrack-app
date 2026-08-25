import { useState } from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTaskStore } from "../../store/taskStore";
import type { SubtaskItem } from "../../db/schema";
import { colors } from "../../theme/tokens";

interface SubtaskChecklistProps {
  taskId: string;
  subtasks: SubtaskItem[];
}

export default function SubtaskChecklist({
  taskId,
  subtasks,
}: SubtaskChecklistProps) {
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const { addSubtask, toggleSubtask, deleteSubtask } = useTaskStore();

  const handleAdd = async () => {
    if (!newSubtaskTitle.trim()) return;
    await addSubtask(taskId, newSubtaskTitle);
    setNewSubtaskTitle("");
  };

  const safeSubtasks = Array.isArray(subtasks) ? subtasks : [];
  const completedCount = safeSubtasks.filter((s) => s?.completed).length;

  return (
    <View className="mt-3">
      {/* Header */}
      <View className="mb-2 flex-row items-center justify-between">
        <Text
          className="text-xs font-semibold uppercase tracking-wider text-slate-500"
          style={{ fontFamily: "Inter_600SemiBold" }}
        >
          Checklist / Subtasks ({completedCount}/{safeSubtasks.length})
        </Text>
      </View>

      {/* Checklist items */}
      {safeSubtasks.map((item) => (
        <View
          key={item.id}
          className="mb-1.5 flex-row items-center justify-between rounded-xl border border-slate-200/60 bg-slate-50 px-3 py-2"
        >
          <Pressable
            onPress={() => toggleSubtask(taskId, item.id)}
            className="flex-1 flex-row items-center gap-2.5"
          >
            <View
              className="h-5 w-5 items-center justify-center rounded-md border"
              style={{
                borderColor: item.completed ? colors.accent.work : "#CBD5E1",
                backgroundColor: item.completed ? colors.accent.work : "#FFFFFF",
              }}
            >
              {item.completed && (
                <Ionicons name="checkmark" size={12} color="#FFFFFF" />
              )}
            </View>
            <Text
              className={`text-sm ${
                item.completed
                  ? "line-through text-slate-400 font-normal"
                  : "text-slate-800 font-medium"
              }`}
              style={{ fontFamily: "Inter_400Regular" }}
            >
              {item.title}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => deleteSubtask(taskId, item.id)}
            className="h-6 w-6 items-center justify-center rounded-full active:bg-slate-200"
          >
            <Ionicons name="close" size={14} color="#94A3B8" />
          </Pressable>
        </View>
      ))}

      {/* Add new subtask input */}
      <View className="mt-2 flex-row items-center rounded-xl border border-slate-200 bg-white px-3 py-2">
        <Ionicons name="add" size={16} color="#94A3B8" />
        <TextInput
          className="ml-2 flex-1 text-xs text-slate-900"
          style={{ fontFamily: "Inter_400Regular" }}
          placeholder="Add sub-item..."
          placeholderTextColor="#94A3B8"
          value={newSubtaskTitle}
          onChangeText={setNewSubtaskTitle}
          onSubmitEditing={handleAdd}
          returnKeyType="done"
        />
        {newSubtaskTitle.trim().length > 0 && (
          <Pressable
            onPress={handleAdd}
            className="rounded-lg bg-indigo-50 px-2.5 py-1"
          >
            <Text
              className="text-xs font-semibold text-indigo-600"
              style={{ fontFamily: "Inter_600SemiBold" }}
            >
              Add
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
