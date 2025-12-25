import React, { useState, useEffect } from "react";
import { StyleSheet, View, ScrollView, TextInput, Pressable, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp, NativeStackScreenProps } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

import { ThemedView } from "@/components/ThemedView";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { storage, Workout, Exercise } from "@/lib/storage";
import type { RootStackParamList, ParsedExercise } from "@/navigation/RootStackNavigator";

type Props = NativeStackScreenProps<RootStackParamList, "WorkoutConfirm">;

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

export default function WorkoutConfirmScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<Props["route"]>();
  const { theme, isDark } = useTheme();
  
  const { transcript, parsedWorkout } = route.params;
  
  const [exercises, setExercises] = useState<ParsedExercise[]>(
    parsedWorkout?.exercises || []
  );
  const [notes, setNotes] = useState(parsedWorkout?.notes || "");
  const [isSaving, setIsSaving] = useState(false);

  React.useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={handleSave} disabled={isSaving}>
          <ThemedText
            type="body"
            style={{
              color: isSaving ? theme.textSecondary : theme.primary,
              fontWeight: "600",
            }}
          >
            Save
          </ThemedText>
        </Pressable>
      ),
    });
  }, [navigation, exercises, notes, isSaving]);

  const handleSave = async () => {
    if (exercises.length === 0) {
      Alert.alert("No Exercises", "Please add at least one exercise to save.");
      return;
    }

    try {
      setIsSaving(true);
      
      if (Platform.OS !== "web") {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }

      const workout: Workout = {
        id: generateId(),
        date: new Date().toISOString().split("T")[0],
        exercises: exercises.map((e) => ({
          id: generateId(),
          name: e.name,
          type: e.type,
          sets: e.sets ?? undefined,
          reps: e.reps ?? undefined,
          weight: e.weight ?? undefined,
          weightUnit: e.weightUnit,
          distance: e.distance ?? undefined,
          distanceUnit: e.distanceUnit,
          duration: e.duration ?? undefined,
          durationUnit: e.durationUnit,
        })),
        notes: notes || undefined,
        createdAt: new Date().toISOString(),
      };

      await storage.saveWorkout(workout);
      navigation.popToTop();
    } catch (error) {
      console.error("Error saving workout:", error);
      Alert.alert("Error", "Failed to save workout. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const updateExercise = (index: number, updates: Partial<ParsedExercise>) => {
    setExercises((prev) => {
      const newExercises = [...prev];
      newExercises[index] = { ...newExercises[index], ...updates };
      return newExercises;
    });
  };

  const removeExercise = (index: number) => {
    setExercises((prev) => prev.filter((_, i) => i !== index));
  };

  const addExercise = () => {
    setExercises((prev) => [
      ...prev,
      {
        name: "New Exercise",
        type: "strength",
        sets: 3,
        reps: 10,
        weight: null,
        weightUnit: "lbs",
      },
    ]);
  };

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Spacing.xl,
            paddingBottom: insets.bottom + Spacing["3xl"],
          },
        ]}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
      >
        {transcript ? (
          <View style={[styles.transcriptCard, { backgroundColor: theme.backgroundDefault }]}>
            <View style={styles.transcriptHeader}>
              <Feather name="mic" size={16} color={theme.textSecondary} />
              <ThemedText type="small" style={{ color: theme.textSecondary, marginLeft: Spacing.sm }}>
                Original Transcript
              </ThemedText>
            </View>
            <ThemedText type="body" style={{ marginTop: Spacing.sm }}>
              {transcript}
            </ThemedText>
          </View>
        ) : null}

        <View style={styles.sectionHeader}>
          <ThemedText type="h3">Exercises</ThemedText>
          <Pressable
            onPress={addExercise}
            style={[styles.addButton, { backgroundColor: theme.primary }]}
          >
            <Feather name="plus" size={20} color="#FFFFFF" />
          </Pressable>
        </View>

        {exercises.length === 0 ? (
          <Card elevation={1} style={styles.emptyCard}>
            <Feather name="activity" size={40} color={theme.textSecondary} style={styles.emptyIcon} />
            <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center" }}>
              No exercises detected. Add exercises manually or try recording again.
            </ThemedText>
          </Card>
        ) : (
          exercises.map((exercise, index) => (
            <Card key={index} elevation={1} style={styles.exerciseCard}>
              <View style={styles.exerciseHeader}>
                <TextInput
                  value={exercise.name}
                  onChangeText={(text) => updateExercise(index, { name: text })}
                  style={[styles.exerciseName, { color: theme.text }]}
                  placeholderTextColor={theme.textSecondary}
                  placeholder="Exercise name"
                />
                <Pressable onPress={() => removeExercise(index)} style={styles.removeButton}>
                  <Feather name="trash-2" size={18} color={Colors.light.danger} />
                </Pressable>
              </View>

              <View style={styles.typeToggle}>
                <Pressable
                  onPress={() => updateExercise(index, { type: "strength" })}
                  style={[
                    styles.typeButton,
                    {
                      backgroundColor:
                        exercise.type === "strength" ? theme.primary : theme.backgroundSecondary,
                    },
                  ]}
                >
                  <ThemedText
                    type="small"
                    style={{
                      color: exercise.type === "strength" ? "#FFFFFF" : theme.text,
                      fontWeight: "600",
                    }}
                  >
                    Strength
                  </ThemedText>
                </Pressable>
                <Pressable
                  onPress={() => updateExercise(index, { type: "cardio" })}
                  style={[
                    styles.typeButton,
                    {
                      backgroundColor:
                        exercise.type === "cardio" ? theme.primary : theme.backgroundSecondary,
                    },
                  ]}
                >
                  <ThemedText
                    type="small"
                    style={{
                      color: exercise.type === "cardio" ? "#FFFFFF" : theme.text,
                      fontWeight: "600",
                    }}
                  >
                    Cardio
                  </ThemedText>
                </Pressable>
              </View>

              {exercise.type === "strength" ? (
                <View style={styles.fieldsRow}>
                  <View style={styles.field}>
                    <ThemedText type="caption" style={{ color: theme.textSecondary }}>
                      Sets
                    </ThemedText>
                    <TextInput
                      value={exercise.sets?.toString() || ""}
                      onChangeText={(text) =>
                        updateExercise(index, { sets: parseInt(text) || null })
                      }
                      keyboardType="numeric"
                      style={[styles.input, { backgroundColor: theme.backgroundSecondary, color: theme.text }]}
                      placeholderTextColor={theme.textSecondary}
                    />
                  </View>
                  <View style={styles.field}>
                    <ThemedText type="caption" style={{ color: theme.textSecondary }}>
                      Reps
                    </ThemedText>
                    <TextInput
                      value={exercise.reps?.toString() || ""}
                      onChangeText={(text) =>
                        updateExercise(index, { reps: parseInt(text) || null })
                      }
                      keyboardType="numeric"
                      style={[styles.input, { backgroundColor: theme.backgroundSecondary, color: theme.text }]}
                      placeholderTextColor={theme.textSecondary}
                    />
                  </View>
                  <View style={styles.field}>
                    <ThemedText type="caption" style={{ color: theme.textSecondary }}>
                      Weight ({exercise.weightUnit || "lbs"})
                    </ThemedText>
                    <TextInput
                      value={exercise.weight?.toString() || ""}
                      onChangeText={(text) =>
                        updateExercise(index, { weight: parseFloat(text) || null })
                      }
                      keyboardType="numeric"
                      style={[styles.input, { backgroundColor: theme.backgroundSecondary, color: theme.text }]}
                      placeholderTextColor={theme.textSecondary}
                    />
                  </View>
                </View>
              ) : (
                <View style={styles.fieldsRow}>
                  <View style={styles.field}>
                    <ThemedText type="caption" style={{ color: theme.textSecondary }}>
                      Distance ({exercise.distanceUnit || "mi"})
                    </ThemedText>
                    <TextInput
                      value={exercise.distance?.toString() || ""}
                      onChangeText={(text) =>
                        updateExercise(index, { distance: parseFloat(text) || null })
                      }
                      keyboardType="numeric"
                      style={[styles.input, { backgroundColor: theme.backgroundSecondary, color: theme.text }]}
                      placeholderTextColor={theme.textSecondary}
                    />
                  </View>
                  <View style={styles.field}>
                    <ThemedText type="caption" style={{ color: theme.textSecondary }}>
                      Duration ({exercise.durationUnit || "min"})
                    </ThemedText>
                    <TextInput
                      value={exercise.duration?.toString() || ""}
                      onChangeText={(text) =>
                        updateExercise(index, { duration: parseInt(text) || null })
                      }
                      keyboardType="numeric"
                      style={[styles.input, { backgroundColor: theme.backgroundSecondary, color: theme.text }]}
                      placeholderTextColor={theme.textSecondary}
                    />
                  </View>
                </View>
              )}
            </Card>
          ))
        )}

        <View style={styles.notesSection}>
          <ThemedText type="h3" style={styles.notesLabel}>
            Notes
          </ThemedText>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={3}
            style={[
              styles.notesInput,
              {
                backgroundColor: theme.backgroundDefault,
                color: theme.text,
                borderColor: theme.border,
              },
            ]}
            placeholderTextColor={theme.textSecondary}
            placeholder="Add any additional notes..."
          />
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  transcriptCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing["2xl"],
  },
  transcriptHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: Spacing["3xl"],
  },
  emptyIcon: {
    marginBottom: Spacing.lg,
  },
  exerciseCard: {
    marginBottom: Spacing.md,
  },
  exerciseHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  exerciseName: {
    flex: 1,
    fontSize: 18,
    fontWeight: "600",
  },
  removeButton: {
    padding: Spacing.sm,
  },
  typeToggle: {
    flexDirection: "row",
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  typeButton: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.full,
  },
  fieldsRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  field: {
    flex: 1,
  },
  input: {
    height: 44,
    borderRadius: BorderRadius.xs,
    paddingHorizontal: Spacing.md,
    marginTop: Spacing.xs,
    fontSize: 16,
  },
  notesSection: {
    marginTop: Spacing["2xl"],
  },
  notesLabel: {
    marginBottom: Spacing.md,
  },
  notesInput: {
    minHeight: 100,
    borderRadius: BorderRadius.sm,
    padding: Spacing.md,
    fontSize: 16,
    textAlignVertical: "top",
    borderWidth: 1,
  },
});
