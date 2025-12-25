import AsyncStorage from "@react-native-async-storage/async-storage";

export interface Workout {
  id: string;
  date: string;
  exercises: Exercise[];
  notes?: string;
  duration?: number;
  createdAt: string;
}

export interface Exercise {
  id: string;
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

export interface UserPreferences {
  displayName: string;
  weightUnit: "lbs" | "kg";
  distanceUnit: "mi" | "km";
  avatarIndex: number;
}

const WORKOUTS_KEY = "@yaptrack_workouts";
const PREFERENCES_KEY = "@yaptrack_preferences";

export const storage = {
  async getWorkouts(): Promise<Workout[]> {
    try {
      const data = await AsyncStorage.getItem(WORKOUTS_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error("Error reading workouts:", error);
      return [];
    }
  },

  async saveWorkout(workout: Workout): Promise<void> {
    try {
      const workouts = await this.getWorkouts();
      workouts.unshift(workout);
      await AsyncStorage.setItem(WORKOUTS_KEY, JSON.stringify(workouts));
    } catch (error) {
      console.error("Error saving workout:", error);
      throw error;
    }
  },

  async deleteWorkout(id: string): Promise<void> {
    try {
      const workouts = await this.getWorkouts();
      const filtered = workouts.filter((w) => w.id !== id);
      await AsyncStorage.setItem(WORKOUTS_KEY, JSON.stringify(filtered));
    } catch (error) {
      console.error("Error deleting workout:", error);
      throw error;
    }
  },

  async getPreferences(): Promise<UserPreferences> {
    try {
      const data = await AsyncStorage.getItem(PREFERENCES_KEY);
      return data
        ? JSON.parse(data)
        : {
            displayName: "Athlete",
            weightUnit: "lbs",
            distanceUnit: "mi",
            avatarIndex: 0,
          };
    } catch (error) {
      console.error("Error reading preferences:", error);
      return {
        displayName: "Athlete",
        weightUnit: "lbs",
        distanceUnit: "mi",
        avatarIndex: 0,
      };
    }
  },

  async savePreferences(prefs: UserPreferences): Promise<void> {
    try {
      await AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs));
    } catch (error) {
      console.error("Error saving preferences:", error);
      throw error;
    }
  },

  async clearAll(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([WORKOUTS_KEY, PREFERENCES_KEY]);
    } catch (error) {
      console.error("Error clearing storage:", error);
      throw error;
    }
  },
};
