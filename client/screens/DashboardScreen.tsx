import React, { useState, useEffect, useCallback } from "react";
import { StyleSheet, View, ScrollView, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";

import { ThemedView } from "@/components/ThemedView";
import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { Spacing, Colors, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { storage, Workout, UserPreferences } from "@/lib/storage";

interface WeekDay {
  day: string;
  hasWorkout: boolean;
  count: number;
}

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme, isDark } = useTheme();
  
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [weekData, setWeekData] = useState<WeekDay[]>([]);

  const loadData = useCallback(async () => {
    const [loadedWorkouts, loadedPrefs] = await Promise.all([
      storage.getWorkouts(),
      storage.getPreferences(),
    ]);
    setWorkouts(loadedWorkouts);
    setPreferences(loadedPrefs);
    calculateWeekData(loadedWorkouts);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const calculateWeekData = (workoutList: Workout[]) => {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const today = new Date();
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - today.getDay());

    const data: WeekDay[] = days.map((day, index) => {
      const date = new Date(weekStart);
      date.setDate(weekStart.getDate() + index);
      const dateStr = date.toISOString().split("T")[0];
      
      const dayWorkouts = workoutList.filter((w) => w.date === dateStr);
      
      return {
        day,
        hasWorkout: dayWorkouts.length > 0,
        count: dayWorkouts.length,
      };
    });

    setWeekData(data);
  };

  const getTodayStats = () => {
    const today = new Date().toISOString().split("T")[0];
    const todayWorkouts = workouts.filter((w) => w.date === today);
    
    let totalExercises = 0;
    let totalSets = 0;
    
    todayWorkouts.forEach((workout) => {
      totalExercises += workout.exercises.length;
      workout.exercises.forEach((ex) => {
        if (ex.sets) totalSets += ex.sets;
      });
    });

    return {
      workouts: todayWorkouts.length,
      exercises: totalExercises,
      sets: totalSets,
    };
  };

  const getRecentWorkouts = () => {
    return workouts.slice(0, 5);
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    if (dateStr === today.toISOString().split("T")[0]) return "Today";
    if (dateStr === yesterday.toISOString().split("T")[0]) return "Yesterday";
    
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const getExerciseIcon = (type: string) => {
    return type === "cardio" ? "activity" : "target";
  };

  const todayStats = getTodayStats();
  const recentWorkouts = getRecentWorkouts();

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + Spacing.xl,
            paddingBottom: tabBarHeight + Spacing["5xl"],
          },
        ]}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.header}>
          <View>
            <ThemedText type="body" style={{ color: theme.textSecondary }}>
              Welcome back,
            </ThemedText>
            <ThemedText type="h1">{preferences?.displayName || "Athlete"}</ThemedText>
          </View>
          <View style={[styles.avatarContainer, { backgroundColor: theme.primary }]}>
            <Feather name="user" size={24} color="#FFFFFF" />
          </View>
        </View>

        <ThemedText type="h3" style={styles.sectionTitle}>
          Today
        </ThemedText>
        
        <View style={styles.statsRow}>
          <Card elevation={1} style={styles.statCard}>
            <Feather name="zap" size={24} color={theme.primary} />
            <ThemedText type="h2" style={styles.statValue}>
              {todayStats.workouts}
            </ThemedText>
            <ThemedText type="caption" style={{ color: theme.textSecondary }}>
              Workouts
            </ThemedText>
          </Card>
          <Card elevation={1} style={styles.statCard}>
            <Feather name="activity" size={24} color={Colors.light.success} />
            <ThemedText type="h2" style={styles.statValue}>
              {todayStats.exercises}
            </ThemedText>
            <ThemedText type="caption" style={{ color: theme.textSecondary }}>
              Exercises
            </ThemedText>
          </Card>
          <Card elevation={1} style={styles.statCard}>
            <Feather name="repeat" size={24} color={Colors.light.danger} />
            <ThemedText type="h2" style={styles.statValue}>
              {todayStats.sets}
            </ThemedText>
            <ThemedText type="caption" style={{ color: theme.textSecondary }}>
              Sets
            </ThemedText>
          </Card>
        </View>

        <ThemedText type="h3" style={styles.sectionTitle}>
          This Week
        </ThemedText>
        
        <Card elevation={1} style={styles.weekCard}>
          <View style={styles.weekRow}>
            {weekData.map((day, index) => (
              <View key={index} style={styles.dayColumn}>
                <View
                  style={[
                    styles.dayBar,
                    {
                      backgroundColor: day.hasWorkout
                        ? theme.primary
                        : theme.backgroundSecondary,
                      height: day.hasWorkout ? 60 + day.count * 20 : 20,
                    },
                  ]}
                />
                <ThemedText
                  type="caption"
                  style={{
                    color: day.hasWorkout ? theme.text : theme.textSecondary,
                    marginTop: Spacing.sm,
                  }}
                >
                  {day.day}
                </ThemedText>
              </View>
            ))}
          </View>
        </Card>

        <ThemedText type="h3" style={styles.sectionTitle}>
          Recent Workouts
        </ThemedText>

        {recentWorkouts.length === 0 ? (
          <Card elevation={1} style={styles.emptyCard}>
            <Feather name="mic" size={48} color={theme.textSecondary} />
            <ThemedText
              type="body"
              style={{ color: theme.textSecondary, textAlign: "center", marginTop: Spacing.lg }}
            >
              No workouts yet. Tap the microphone button to log your first workout!
            </ThemedText>
          </Card>
        ) : (
          recentWorkouts.map((workout) => (
            <Card key={workout.id} elevation={1} style={styles.workoutCard}>
              <View style={styles.workoutHeader}>
                <ThemedText type="h4">{formatDate(workout.date)}</ThemedText>
                <ThemedText type="caption" style={{ color: theme.textSecondary }}>
                  {workout.exercises.length} exercise{workout.exercises.length !== 1 ? "s" : ""}
                </ThemedText>
              </View>
              <View style={styles.exerciseList}>
                {workout.exercises.slice(0, 3).map((exercise, idx) => (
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
                {workout.exercises.length > 3 ? (
                  <ThemedText type="caption" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
                    +{workout.exercises.length - 3} more
                  </ThemedText>
                ) : null}
              </View>
            </Card>
          ))
        )}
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
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing["2xl"],
  },
  avatarContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    marginBottom: Spacing.lg,
    marginTop: Spacing.lg,
  },
  statsRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  statCard: {
    flex: 1,
    alignItems: "center",
    paddingVertical: Spacing.lg,
  },
  statValue: {
    marginTop: Spacing.sm,
  },
  weekCard: {
    paddingVertical: Spacing.lg,
  },
  weekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  dayColumn: {
    alignItems: "center",
    flex: 1,
  },
  dayBar: {
    width: 20,
    borderRadius: 10,
    minHeight: 20,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: Spacing["4xl"],
  },
  workoutCard: {
    marginBottom: Spacing.md,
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
