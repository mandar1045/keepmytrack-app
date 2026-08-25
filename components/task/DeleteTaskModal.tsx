import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  Pressable,
  ActivityIndicator,
  TouchableWithoutFeedback,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { auth } from "../../lib/firebase";
import { EmailAuthProvider, reauthenticateWithCredential, signInWithEmailAndPassword } from "firebase/auth";

interface DeleteTaskModalProps {
  visible: boolean;
  taskTitle: string;
  onClose: () => void;
  onConfirmDelete: () => Promise<void>;
}

export default function DeleteTaskModal({
  visible,
  taskTitle,
  onClose,
  onConfirmDelete,
}: DeleteTaskModalProps) {
  const [passwordInput, setPasswordInput] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentUser = auth.currentUser;
  const isEmailUser = currentUser && !currentUser.isAnonymous && currentUser.email;

  const handleConfirm = async () => {
    setErrorMsg(null);

    if (isEmailUser) {
      if (!passwordInput.trim()) {
        setErrorMsg("Please enter your account password to confirm deletion.");
        return;
      }

      setIsVerifying(true);
      try {
        const credential = EmailAuthProvider.credential(currentUser.email!, passwordInput.trim());
        await reauthenticateWithCredential(currentUser, credential);
      } catch (e: any) {
        // Fallback check with signInWithEmailAndPassword
        try {
          await signInWithEmailAndPassword(auth, currentUser.email!, passwordInput.trim());
        } catch (authErr) {
          console.warn("Password verification failed:", authErr);
          setErrorMsg("❌ Incorrect password. Task deletion was blocked.");
          setIsVerifying(false);
          return;
        }
      }
      setIsVerifying(false);
    }

    try {
      setIsVerifying(true);
      await onConfirmDelete();
      setPasswordInput("");
      onClose();
    } catch (e) {
      console.warn("Delete error:", e);
      setErrorMsg("Failed to delete task. Please try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleModalClose = () => {
    setPasswordInput("");
    setErrorMsg(null);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleModalClose}
    >
      <TouchableWithoutFeedback onPress={handleModalClose}>
        <View className="flex-1 items-center justify-center bg-slate-900/60 p-4">
          <TouchableWithoutFeedback>
            <View className="w-full max-w-sm overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl">
              {/* Header */}
              <View className="mb-4 flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <View className="h-9 w-9 items-center justify-center rounded-xl bg-rose-50 border border-rose-100">
                    <Ionicons name="trash" size={18} color="#E11D48" />
                  </View>
                  <Text
                    className="text-base font-bold text-slate-900"
                    style={{ fontFamily: "SpaceGrotesk_700Bold" }}
                  >
                    Confirm Deletion
                  </Text>
                </View>

                <Pressable onPress={handleModalClose} className="p-1">
                  <Ionicons name="close" size={20} color="#94A3B8" />
                </Pressable>
              </View>

              {/* Task Title & Security Notice */}
              <Text
                className="text-xs text-slate-500 font-medium mb-3"
                style={{ fontFamily: "Inter_500Medium" }}
              >
                Are you sure you want to permanently delete{" "}
                <Text className="font-bold text-slate-900">"{taskTitle}"</Text>?
              </Text>

              {isEmailUser ? (
                <View className="mb-4">
                  <Text
                    className="mb-1.5 text-xs font-semibold text-slate-700"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Account Password Required
                  </Text>
                  <TextInput
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 font-medium"
                    style={{ fontFamily: "Inter_500Medium" }}
                    placeholder="Enter your account password"
                    placeholderTextColor="#94A3B8"
                    value={passwordInput}
                    onChangeText={setPasswordInput}
                    secureTextEntry
                    autoCapitalize="none"
                  />
                </View>
              ) : (
                <View className="mb-3 rounded-xl bg-amber-50 border border-amber-200/80 p-3">
                  <Text className="text-[11px] text-amber-800 font-medium">
                    ⚠️ This commitment will be permanently deleted from your local storage and cloud database.
                  </Text>
                </View>
              )}

              {/* Error Message */}
              {errorMsg && (
                <Text className="mb-3 text-xs font-bold text-rose-600">
                  {errorMsg}
                </Text>
              )}

              {/* Buttons */}
              <View className="flex-row gap-2">
                <Pressable
                  onPress={handleModalClose}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 items-center justify-center bg-slate-50"
                >
                  <Text
                    className="text-xs font-bold text-slate-700"
                    style={{ fontFamily: "Inter_600SemiBold" }}
                  >
                    Cancel
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleConfirm}
                  disabled={isVerifying}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 items-center justify-center shadow-sm active:bg-rose-700"
                >
                  {isVerifying ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text
                      className="text-xs font-bold text-white"
                      style={{ fontFamily: "Inter_600SemiBold" }}
                    >
                      Delete Task
                    </Text>
                  )}
                </Pressable>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}
