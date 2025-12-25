import React, { useState, useCallback } from "react";
import { StyleSheet, View, ScrollView, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";

import { ThemedView } from "@/components/ThemedView";
import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { Spacing, Colors, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { storage, Workout, Exercise } from "@/lib/storage";

type TimePeriod = "week" | "month" | "year";

interface PersonalRecord {
  exerciseName: string;
  value: number;
  unit: string;
  date: string;
}

export default function StatsScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme, isDark } = useTheme();

  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [timePeriod, setTimePeriod] = useState<TimePeriod>("week");
  const [personalRecords, setPersonalRecords] = useState<PersonalRecord[]>([]);

  const loadData = useCallback(async () => {
    const loaded = await storage.getWorkouts();
    setWorkouts(loaded);
    calculatePRs(loaded);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const calculatePRs = (workoutList: Workout[]) => {
    const prMap: { [key: string]: PersonalRecord } = {};

    workoutList.forEach((workout) => {
      workout.exercises.forEach((exercise) => {
        if (exercise.type === "strength" && exercise.weight) {
          const key = exercise.name.toLowerCase();
          if (!prMap[key] || exercise.weight > prMap[key].value) {
            prMap[key] = {
              exerciseName: exercise.name,
              value: exercise.weight,
              unit: exercise.weightUnit || "lbs",
              date: workout.date,
            };
          }
        }
      });
    });

    setPersonalRecords(Object.values(prMap).slice(0, 5));
  };

  const getFilteredWorkouts = () => {
    const now = new Date();
    let cutoffDate = new Date();

    switch (timePeriod) {
      case "week":
        cutoffDate.setDate(now.getDate() - 7);
        break;
      case "month":
        cutoffDate.setMonth(now.getMonth() - 1);
        break;
      case "year":
        cutoffDate.setFullYear(now.getFullYear() - 1);
        break;
    }

    return workouts.filter((w) => new Date(w.date) >= cutoffDate);
  };

  const calculateStats = () => {
    const filtered = getFilteredWorkouts();
    
    let totalWorkouts = filtered.length;
    let totalExercises = 0;
    let totalWeight = 0;
    let totalDistance = 0;
    let strengthCount = 0;
    let cardioCount = 0;

    filtered.forEach((workout) => {
      totalExercises += workout.exercises.length;
      workout.exercises.forEach((exercise) => {
        if (exercise.type === "strength") {
          strengthCount++;
          if (exercise.weight && exercise.sets && exercise.reps) {
            totalWeight += exercise.weight * exercise.sets * exercise.reps;
          }
        } else {
          cardioCount++;
          if (exercise.distance) {
            totalDistance += exercise.distance;
          }
        }
      });
    });

    return {
      totalWorkouts,
      totalExercises,
      totalWeight: Math.round(totalWeight),
      totalDistance: Math.round(totalDistance * 10) / 10,
      strengthCount,
      cardioCount,
    };
  };

  const getWeeklyData = () => {
    const days = ["S", "M", "T", "W", "T", "F", "S"];
    const today = new Date();
    const data: { day: string; count: number }[] = [];

    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      const dateStr = date.toISOString().split("T")[0];
      
      const count = workouts.filter((w) => w.date === dateStr).length;
      data.push({
        day: days[date.getDay()],
        count,
      });
    }

    return data;
  };

  const stats = calculateStats();
  const weeklyData = getWeeklyData();
  const maxCount = Math.max(...weeklyData.map((d) => d.count), 1);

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
      >
        <ThemedText type="h1" style={styles.title}>
          Stats
        </ThemedText>

        <View style={styles.periodSelector}>
          {(["week", "month", "year"] as TimePeriod[]).map((period) => (
            <Pressable
              key={period}
              onPress={() => setTimePeriod(period)}
              style={[
                styles.periodButton,
                {
                  backgroundColor:
                    timePeriod === period
                      ? theme.primary
                      : theme.backgroundSecondary,
                },
              ]}
            >
              <ThemedText
                type="small"
                style={{
                  color: timePeriod === period ? "#FFFFFF" : theme.text,
                  fontWeight: "600",
                  textTransform: "capitalize",
                }}
              >
                {period}
              </ThemedText>
            </Pressable>
          ))}
        </View>

        <View style={styles.statsGrid}>
          <Card elevation={1} style={styles.bigStatCard}>
            <Feather name="calendar" size={28} color={theme.primary} />
            <ThemedText type="h1" style={styles.bigStatValue}>
              {stats.totalWorkouts}
            </ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              Total Workouts
            </ThemedText>
          </Card>
          <Card elevation={1} style={styles.bigStatCard}>
            <Feather name="activity" size={28} color={Colors.light.success} />
            <ThemedText type="h1" style={styles.bigStatValue}>
              {stats.totalExercises}
            </ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              Total Exercises
            </ThemedText>
          </Card>
        </View>

        <View style={styles.statsGrid}>
          <Card elevation={1} style={styles.smallStatCard}>
            <Feather name="target" size={24} color={Colors.light.danger} />
            <ThemedText type="h3" style={styles.smallStatValue}>
              {stats.totalWeight.toLocaleString()}
            </ThemedText>
            <ThemedText type="caption" style={{ color: theme.textSecondary }}>
              lbs lifted
            </ThemedText>
          </Card>
          <Card elevation={1} style={styles.smallStatCard}>
            <Feather name="map" size={24} color={theme.primary} />
            <ThemedText type="h3" style={styles.smallStatValue}>
              {stats.totalDistance}
            </ThemedText>
            <ThemedText type="caption" style={{ color: theme.textSecondary }}>
              miles
            </ThemedText>
          </Card>
        </View>

        <ThemedText type="h3" style={styles.sectionTitle}>
          Weekly Activity
        </ThemedText>

        <Card elevation={1} style={styles.chartCard}>
          <View style={styles.barChart}>
            {weeklyData.map((day, index) => (
              <View key={index} style={styles.barColumn}>
                <View
                  style={[
                    styles.bar,
                    {
                      backgroundColor:
                        day.count > 0 ? theme.primary : theme.backgroundSecondary,
                      height: day.count > 0 ? (day.count / maxCount) * 80 + 20 : 20,
                    },
                  ]}
                />
                <ThemedText
                  type="caption"
                  style={{
                    color: day.count > 0 ? theme.text : theme.textSecondary,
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
          Personal Records
        </ThemedText>

        {personalRecords.length === 0 ? (
          <Card elevation={1} style={styles.emptyCard}>
            <Feather name="award" size={40} color={theme.textSecondary} />
            <ThemedText
              type="body"
              style={{ color: theme.textSecondary, marginTop: Spacing.md }}
            >
              No personal records yet
            </ThemedText>
          </Card>
        ) : (
          personalRecords.map((pr, index) => (
            <Card key={index} elevation={1} style={styles.prCard}>
              <View style={styles.prRow}>
                <View style={styles.prInfo}>
                  <View
                    style={[
                      styles.prBadge,
                      {
                        backgroundColor:
                          index === 0
                            ? "#FFD700"
                            : index === 1
                            ? "#C0C0C0"
                            : index === 2
                            ? "#CD7F32"
                            : theme.backgroundSecondary,
                      },
                    ]}
                  >
                    <Feather
                      name="award"
                      size={16}
                      color={index < 3 ? "#000000" : theme.textSecondary}
                    />
                  </View>
                  <View>
                    <ThemedText type="h4">{pr.exerciseName}</ThemedText>
                    <ThemedText type="caption" style={{ color: theme.textSecondary }}>
                      {pr.date}
                    </ThemedText>
                  </View>
                </View>
                <ThemedText type="h3" style={{ color: theme.primary }}>
                  {pr.value} {pr.unit}
                </ThemedText>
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
  title: {
    marginBottom: Spacing.lg,
  },
  periodSelector: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing["2xl"],
  },
  periodButton: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.full,
  },
  statsGrid: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  bigStatCard: {
    flex: 1,
    alignItems: "center",
    paddingVertical: Spacing["2xl"],
  },
  bigStatValue: {
    marginTop: Spacing.sm,
  },
  smallStatCard: {
    flex: 1,
    alignItems: "center",
    paddingVertical: Spacing.lg,
  },
  smallStatValue: {
    marginTop: Spacing.xs,
  },
  sectionTitle: {
    marginTop: Spacing.xl,
    marginBottom: Spacing.lg,
  },
  chartCard: {
    paddingVertical: Spacing.lg,
  },
  barChart: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    height: 120,
  },
  barColumn: {
    flex: 1,
    alignItems: "center",
  },
  bar: {
    width: 24,
    borderRadius: 12,
    minHeight: 20,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: Spacing["3xl"],
  },
  prCard: {
    marginBottom: Spacing.md,
  },
  prRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  prInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  prBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
});
