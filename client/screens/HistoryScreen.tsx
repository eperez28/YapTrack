import React, { useState, useCallback } from "react";
import { StyleSheet, View, FlatList, Pressable, Alert, TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  runOnJS,
} from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

import { ThemedView } from "@/components/ThemedView";
import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { Spacing, Colors, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { storage, Workout } from "@/lib/storage";

interface GroupedWorkouts {
  title: string;
  data: Workout[];
}

function WorkoutCard({
  workout,
  onDelete,
  theme,
}: {
  workout: Workout;
  onDelete: (id: string) => void;
  theme: any;
}) {
  const translateX = useSharedValue(0);
  const deleteWidth = 80;

  const triggerDelete = () => {
    Alert.alert(
      "Delete Workout",
      "Are you sure you want to delete this workout?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => onDelete(workout.id),
        },
      ]
    );
  };

  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      if (event.translationX < 0) {
        translateX.value = Math.max(event.translationX, -deleteWidth);
      }
    })
    .onEnd((event) => {
      if (event.translationX < -deleteWidth / 2) {
        translateX.value = withTiming(-deleteWidth);
      } else {
        translateX.value = withTiming(0);
      }
    });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const getExerciseIcon = (type: string) => {
    return type === "cardio" ? "activity" : "target";
  };

  return (
    <View style={styles.swipeContainer}>
      <Pressable
        style={[styles.deleteButton, { backgroundColor: Colors.light.danger }]}
        onPress={triggerDelete}
      >
        <Feather name="trash-2" size={24} color="#FFFFFF" />
      </Pressable>
      <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.cardWrapper, cardStyle]}>
          <Card elevation={1} style={styles.workoutCard}>
            <View style={styles.workoutHeader}>
              <ThemedText type="h4">{workout.date}</ThemedText>
              <ThemedText type="caption" style={{ color: theme.textSecondary }}>
                {workout.exercises.length} exercise
                {workout.exercises.length !== 1 ? "s" : ""}
              </ThemedText>
            </View>
            <View style={styles.exerciseList}>
              {workout.exercises.map((exercise, idx) => (
                <View key={idx} style={styles.exerciseRow}>
                  <Feather
                    name={getExerciseIcon(exercise.type) as any}
                    size={16}
                    color={theme.textSecondary}
                  />
                  <ThemedText type="body" style={styles.exerciseName}>
                    {exercise.name}
                  </ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>
                    {exercise.type === "strength"
                      ? `${exercise.sets || 0}x${exercise.reps || 0}${exercise.weight ? ` @ ${exercise.weight}${exercise.weightUnit || "lbs"}` : ""}`
                      : `${exercise.distance || 0}${exercise.distanceUnit || "mi"}${exercise.duration ? ` in ${exercise.duration}${exercise.durationUnit || "min"}` : ""}`}
                  </ThemedText>
                </View>
              ))}
            </View>
            {workout.notes ? (
              <ThemedText
                type="small"
                style={{ color: theme.textSecondary, marginTop: Spacing.sm }}
              >
                {workout.notes}
              </ThemedText>
            ) : null}
          </Card>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();

  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [filteredWorkouts, setFilteredWorkouts] = useState<Workout[]>([]);

  const loadWorkouts = useCallback(async () => {
    const loaded = await storage.getWorkouts();
    setWorkouts(loaded);
    setFilteredWorkouts(loaded);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadWorkouts();
    }, [loadWorkouts])
  );

  const handleSearch = (query: string) => {
    setSearchQuery(query);
    if (!query.trim()) {
      setFilteredWorkouts(workouts);
      return;
    }

    const lowerQuery = query.toLowerCase();
    const filtered = workouts.filter((workout) => {
      const exerciseMatch = workout.exercises.some((ex) =>
        ex.name.toLowerCase().includes(lowerQuery)
      );
      const dateMatch = workout.date.includes(query);
      const notesMatch = workout.notes?.toLowerCase().includes(lowerQuery);
      return exerciseMatch || dateMatch || notesMatch;
    });

    setFilteredWorkouts(filtered);
  };

  const handleDelete = async (id: string) => {
    if (Platform.OS !== "web") {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    await storage.deleteWorkout(id);
    await loadWorkouts();
  };

  const groupWorkouts = (): GroupedWorkouts[] => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const weekAgo = new Date(today);
    weekAgo.setDate(today.getDate() - 7);

    const todayStr = today.toISOString().split("T")[0];
    const yesterdayStr = yesterday.toISOString().split("T")[0];

    const groups: { [key: string]: Workout[] } = {
      Today: [],
      Yesterday: [],
      "This Week": [],
      Earlier: [],
    };

    filteredWorkouts.forEach((workout) => {
      const workoutDate = new Date(workout.date);
      if (workout.date === todayStr) {
        groups["Today"].push(workout);
      } else if (workout.date === yesterdayStr) {
        groups["Yesterday"].push(workout);
      } else if (workoutDate >= weekAgo) {
        groups["This Week"].push(workout);
      } else {
        groups["Earlier"].push(workout);
      }
    });

    return Object.entries(groups)
      .filter(([_, data]) => data.length > 0)
      .map(([title, data]) => ({ title, data }));
  };

  const groupedData = groupWorkouts();

  return (
    <ThemedView style={styles.container}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + Spacing.xl,
            backgroundColor: theme.backgroundRoot,
          },
        ]}
      >
        <ThemedText type="h1">History</ThemedText>
        <View
          style={[
            styles.searchContainer,
            { backgroundColor: theme.backgroundDefault },
          ]}
        >
          <Feather name="search" size={20} color={theme.textSecondary} />
          <TextInput
            value={searchQuery}
            onChangeText={handleSearch}
            placeholder="Search workouts..."
            placeholderTextColor={theme.textSecondary}
            style={[styles.searchInput, { color: theme.text }]}
          />
          {searchQuery ? (
            <Pressable onPress={() => handleSearch("")}>
              <Feather name="x" size={20} color={theme.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {groupedData.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Feather name="calendar" size={64} color={theme.textSecondary} />
          <ThemedText
            type="h3"
            style={{ color: theme.textSecondary, marginTop: Spacing.lg }}
          >
            No workouts found
          </ThemedText>
          <ThemedText
            type="body"
            style={{
              color: theme.textSecondary,
              textAlign: "center",
              marginTop: Spacing.sm,
            }}
          >
            {searchQuery
              ? "Try a different search term"
              : "Start logging workouts to see them here"}
          </ThemedText>
        </View>
      ) : (
        <FlatList
          data={groupedData}
          keyExtractor={(item) => item.title}
          contentContainerStyle={{
            paddingHorizontal: Spacing.lg,
            paddingBottom: tabBarHeight + Spacing["5xl"],
          }}
          renderItem={({ item: group }) => (
            <View style={styles.group}>
              <ThemedText type="h3" style={styles.groupTitle}>
                {group.title}
              </ThemedText>
              {group.data.map((workout) => (
                <WorkoutCard
                  key={workout.id}
                  workout={workout}
                  onDelete={handleDelete}
                  theme={theme}
                />
              ))}
            </View>
          )}
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    height: 44,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.lg,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing["3xl"],
  },
  group: {
    marginBottom: Spacing.xl,
  },
  groupTitle: {
    marginBottom: Spacing.md,
  },
  swipeContainer: {
    marginBottom: Spacing.md,
    position: "relative",
  },
  deleteButton: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: 80,
    borderRadius: BorderRadius["2xl"],
    alignItems: "center",
    justifyContent: "center",
  },
  cardWrapper: {
    backgroundColor: "transparent",
  },
  workoutCard: {
    marginBottom: 0,
  },
  workoutHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  exerciseList: {
    gap: Spacing.sm,
  },
  exerciseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  exerciseName: {
    flex: 1,
  },
});
