import React, { useState, useCallback } from "react";
import { StyleSheet, View, ScrollView, TextInput, Pressable, Switch, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

import { ThemedView } from "@/components/ThemedView";
import { ThemedText } from "@/components/ThemedText";
import { Card } from "@/components/Card";
import { Spacing, Colors, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { storage, UserPreferences } from "@/lib/storage";

const AVATARS = [
  { icon: "user" as const, color: "#2E7CF6" },
  { icon: "activity" as const, color: "#00D97E" },
  { icon: "zap" as const, color: "#FF6B6B" },
];

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme, isDark } = useTheme();

  const [preferences, setPreferences] = useState<UserPreferences>({
    displayName: "Athlete",
    weightUnit: "lbs",
    distanceUnit: "mi",
    avatarIndex: 0,
  });
  const [isEditing, setIsEditing] = useState(false);
  const [editedName, setEditedName] = useState("");

  const loadPreferences = useCallback(async () => {
    const prefs = await storage.getPreferences();
    setPreferences(prefs);
    setEditedName(prefs.displayName);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadPreferences();
    }, [loadPreferences])
  );

  const savePreferences = async (updates: Partial<UserPreferences>) => {
    const newPrefs = { ...preferences, ...updates };
    await storage.savePreferences(newPrefs);
    setPreferences(newPrefs);
    
    if (Platform.OS !== "web") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const handleSaveName = async () => {
    await savePreferences({ displayName: editedName });
    setIsEditing(false);
  };

  const toggleWeightUnit = () => {
    savePreferences({
      weightUnit: preferences.weightUnit === "lbs" ? "kg" : "lbs",
    });
  };

  const toggleDistanceUnit = () => {
    savePreferences({
      distanceUnit: preferences.distanceUnit === "mi" ? "km" : "mi",
    });
  };

  const selectAvatar = (index: number) => {
    savePreferences({ avatarIndex: index });
  };

  const handleClearData = () => {
    Alert.alert(
      "Clear All Data",
      "Are you sure you want to delete all your workout data? This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await storage.clearAll();
            await loadPreferences();
            if (Platform.OS !== "web") {
              await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            }
            Alert.alert("Data Cleared", "All your workout data has been deleted.");
          },
        },
      ]
    );
  };

  const selectedAvatar = AVATARS[preferences.avatarIndex] || AVATARS[0];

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
          Profile
        </ThemedText>

        <Card elevation={1} style={styles.profileCard}>
          <View style={styles.profileHeader}>
            <View
              style={[
                styles.avatarLarge,
                { backgroundColor: selectedAvatar.color },
              ]}
            >
              <Feather name={selectedAvatar.icon} size={40} color="#FFFFFF" />
            </View>
            <View style={styles.nameContainer}>
              {isEditing ? (
                <View style={styles.editRow}>
                  <TextInput
                    value={editedName}
                    onChangeText={setEditedName}
                    style={[
                      styles.nameInput,
                      { color: theme.text, backgroundColor: theme.backgroundSecondary },
                    ]}
                    autoFocus
                    onSubmitEditing={handleSaveName}
                  />
                  <Pressable onPress={handleSaveName} style={styles.saveButton}>
                    <Feather name="check" size={20} color={Colors.light.success} />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setEditedName(preferences.displayName);
                      setIsEditing(false);
                    }}
                    style={styles.cancelButton}
                  >
                    <Feather name="x" size={20} color={Colors.light.danger} />
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  onPress={() => setIsEditing(true)}
                  style={styles.nameRow}
                >
                  <ThemedText type="h2">{preferences.displayName}</ThemedText>
                  <Feather name="edit-2" size={16} color={theme.textSecondary} />
                </Pressable>
              )}
            </View>
          </View>

          <ThemedText
            type="small"
            style={{ color: theme.textSecondary, marginTop: Spacing.lg }}
          >
            Choose Avatar
          </ThemedText>
          <View style={styles.avatarRow}>
            {AVATARS.map((avatar, index) => (
              <Pressable
                key={index}
                onPress={() => selectAvatar(index)}
                style={[
                  styles.avatarOption,
                  { backgroundColor: avatar.color },
                  preferences.avatarIndex === index && styles.avatarSelected,
                ]}
              >
                <Feather name={avatar.icon} size={24} color="#FFFFFF" />
              </Pressable>
            ))}
          </View>
        </Card>

        <ThemedText type="h3" style={styles.sectionTitle}>
          Preferences
        </ThemedText>

        <Card elevation={1} style={styles.settingsCard}>
          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Feather name="package" size={20} color={theme.textSecondary} />
              <ThemedText type="body" style={styles.settingLabel}>
                Weight Unit
              </ThemedText>
            </View>
            <Pressable
              onPress={toggleWeightUnit}
              style={[styles.unitToggle, { backgroundColor: theme.backgroundSecondary }]}
            >
              <ThemedText
                type="small"
                style={{
                  color: preferences.weightUnit === "lbs" ? theme.primary : theme.text,
                  fontWeight: preferences.weightUnit === "lbs" ? "600" : "400",
                }}
              >
                lbs
              </ThemedText>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                /
              </ThemedText>
              <ThemedText
                type="small"
                style={{
                  color: preferences.weightUnit === "kg" ? theme.primary : theme.text,
                  fontWeight: preferences.weightUnit === "kg" ? "600" : "400",
                }}
              >
                kg
              </ThemedText>
            </Pressable>
          </View>

          <View style={[styles.settingRow, styles.settingRowBorder, { borderTopColor: theme.border }]}>
            <View style={styles.settingInfo}>
              <Feather name="map-pin" size={20} color={theme.textSecondary} />
              <ThemedText type="body" style={styles.settingLabel}>
                Distance Unit
              </ThemedText>
            </View>
            <Pressable
              onPress={toggleDistanceUnit}
              style={[styles.unitToggle, { backgroundColor: theme.backgroundSecondary }]}
            >
              <ThemedText
                type="small"
                style={{
                  color: preferences.distanceUnit === "mi" ? theme.primary : theme.text,
                  fontWeight: preferences.distanceUnit === "mi" ? "600" : "400",
                }}
              >
                mi
              </ThemedText>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                /
              </ThemedText>
              <ThemedText
                type="small"
                style={{
                  color: preferences.distanceUnit === "km" ? theme.primary : theme.text,
                  fontWeight: preferences.distanceUnit === "km" ? "600" : "400",
                }}
              >
                km
              </ThemedText>
            </Pressable>
          </View>
        </Card>

        <ThemedText type="h3" style={styles.sectionTitle}>
          Data
        </ThemedText>

        <Card elevation={1} style={styles.settingsCard}>
          <Pressable onPress={handleClearData} style={styles.dangerRow}>
            <View style={styles.settingInfo}>
              <Feather name="trash-2" size={20} color={Colors.light.danger} />
              <ThemedText type="body" style={[styles.settingLabel, { color: Colors.light.danger }]}>
                Clear All Data
              </ThemedText>
            </View>
            <Feather name="chevron-right" size={20} color={Colors.light.danger} />
          </Pressable>
        </Card>

        <View style={styles.footer}>
          <ThemedText type="caption" style={{ color: theme.textSecondary }}>
            YapTrack v1.0.0
          </ThemedText>
          <ThemedText type="caption" style={{ color: theme.textSecondary }}>
            Voice-powered workout tracking
          </ThemedText>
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
  title: {
    marginBottom: Spacing.lg,
  },
  profileCard: {
    alignItems: "center",
  },
  profileHeader: {
    alignItems: "center",
  },
  avatarLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  nameContainer: {
    marginTop: Spacing.lg,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  editRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  nameInput: {
    fontSize: 22,
    fontWeight: "600",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.xs,
    minWidth: 150,
    textAlign: "center",
  },
  saveButton: {
    padding: Spacing.sm,
  },
  cancelButton: {
    padding: Spacing.sm,
  },
  avatarRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
  avatarOption: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarSelected: {
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  sectionTitle: {
    marginTop: Spacing["2xl"],
    marginBottom: Spacing.md,
  },
  settingsCard: {
    padding: 0,
    overflow: "hidden",
  },
  settingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.lg,
  },
  settingRowBorder: {
    borderTopWidth: 1,
  },
  settingInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  settingLabel: {
    marginLeft: Spacing.xs,
  },
  unitToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
  },
  dangerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.lg,
  },
  footer: {
    alignItems: "center",
    marginTop: Spacing["4xl"],
    gap: Spacing.xs,
  },
});
