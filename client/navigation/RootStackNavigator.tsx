import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import MainTabNavigator from "@/navigation/MainTabNavigator";
import VoiceInputScreen from "@/screens/VoiceInputScreen";
import WorkoutConfirmScreen from "@/screens/WorkoutConfirmScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type RootStackParamList = {
  Main: undefined;
  VoiceInput: undefined;
  WorkoutConfirm: {
    transcript: string;
    parsedWorkout: ParsedWorkout | null;
  };
};

export interface ParsedWorkout {
  exercises: ParsedExercise[];
  notes?: string;
}

export interface ParsedExercise {
  name: string;
  type: "strength" | "cardio";
  sets?: number;
  reps?: number;
  weight?: number;
  weightUnit?: "lbs" | "kg";
  distance?: number;
  distanceUnit?: "mi" | "km";
  duration?: number;
  durationUnit?: "min" | "sec";
}

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootStackNavigator() {
  const screenOptions = useScreenOptions();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Main"
        component={MainTabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="VoiceInput"
        component={VoiceInputScreen}
        options={{
          presentation: "modal",
          headerTitle: "Log Workout",
        }}
      />
      <Stack.Screen
        name="WorkoutConfirm"
        component={WorkoutConfirmScreen}
        options={{
          headerTitle: "Confirm Workout",
        }}
      />
    </Stack.Navigator>
  );
}
