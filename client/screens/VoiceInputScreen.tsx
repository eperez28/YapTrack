import React, { useState, useRef, useCallback, useEffect } from "react";
import { StyleSheet, View, Platform, Dimensions, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import { Feather } from "@expo/vector-icons";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { BlurView } from "expo-blur";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  withRepeat,
  withSequence,
  withDelay,
  interpolate,
  Easing,
  runOnJS,
  cancelAnimation,
  FadeIn,
  FadeOut,
  SlideInDown,
} from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { Colors, Spacing, BorderRadius, Typography } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { apiRequest } from "@/lib/query-client";
import { storage, type Exercise, type Workout } from "@/lib/storage";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");
const AnimatedView = Animated.createAnimatedComponent(View);
const AnimatedBlurView = Animated.createAnimatedComponent(BlurView);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function VoiceInputScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { isDark, theme: colors } = useTheme();
  
  const [phase, setPhase] = useState<"idle" | "recording" | "processing" | "saving" | "done" | "error">("idle");
  const [transcript, setTranscript] = useState("");
  const [savedExercises, setSavedExercises] = useState<Exercise[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [soundLevel, setSoundLevel] = useState(0);
  const [showHint, setShowHint] = useState(true);
  
  const recordingRef = useRef<Audio.Recording | null>(null);
  const meteringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isRecordingRef = useRef(false);
  
  const buttonScale = useSharedValue(1);
  const glowOpacity = useSharedValue(0);
  const pulseScale = useSharedValue(1);
  const ringScale = useSharedValue(1);
  const hintOpacity = useSharedValue(1);

  const primaryColor = colors.primary;
  const successColor = colors.success;

  useEffect(() => {
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1.05, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) })
      ),
      -1
    );
  }, [pulseScale]);

  useEffect(() => {
    if (showHint) {
      const timer = setTimeout(() => {
        hintOpacity.value = withTiming(0.6, { duration: 500 });
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [showHint, hintOpacity]);

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: buttonScale.value * pulseScale.value }],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));

  const hintStyle = useAnimatedStyle(() => ({
    opacity: hintOpacity.value,
  }));

  const cleanup = useCallback(() => {
    if (meteringIntervalRef.current) {
      clearInterval(meteringIntervalRef.current);
      meteringIntervalRef.current = null;
    }
  }, []);

  const goBack = useCallback(() => {
    cleanup();
    navigation.goBack();
  }, [cleanup, navigation]);

  const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);

  const saveWorkout = useCallback(async (transcriptText: string) => {
    setPhase("processing");
    setTranscript(transcriptText);
    
    try {
      const parseResponse = await apiRequest("POST", "/api/parse-workout", {
        transcript: transcriptText,
      });
      
      const parsedData = await parseResponse.json();
      
      if (!parsedData.exercises || parsedData.exercises.length === 0) {
        setError("Could not understand workout. Please try again.");
        setPhase("error");
        return;
      }

      setPhase("saving");
      
      const exercises: Exercise[] = parsedData.exercises.map((ex: Exercise) => ({
        ...ex,
        id: generateId(),
      }));

      setSavedExercises(exercises);

      const workout: Workout = {
        id: generateId(),
        date: new Date().toISOString().split("T")[0],
        exercises,
        notes: parsedData.notes || undefined,
        createdAt: new Date().toISOString(),
      };

      await storage.saveWorkout(workout);
      
      setPhase("done");
      
      if (Platform.OS !== "web") {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }

      setTimeout(() => {
        goBack();
      }, 2000);
    } catch (err) {
      console.error("Error saving workout:", err);
      setError("Failed to save workout. Please try again.");
      setPhase("error");
    }
  }, [goBack]);

  const processRecording = useCallback(async () => {
    if (!recordingRef.current) return;

    cleanup();
    setPhase("processing");

    try {
      await recordingRef.current.stopAndUnloadAsync();
      const uri = recordingRef.current.getURI();
      recordingRef.current = null;
      isRecordingRef.current = false;

      if (!uri) {
        throw new Error("No recording URI");
      }

      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: "base64",
      });

      const transcribeResponse = await apiRequest("POST", "/api/transcribe-audio", {
        audioBase64: base64,
        mimeType: "audio/m4a",
      });
      
      const transcribeData = await transcribeResponse.json();
      const transcribedText = transcribeData.transcript || "";
      
      if (!transcribedText.trim()) {
        setError("No speech detected. Please try again.");
        setPhase("error");
        return;
      }

      await saveWorkout(transcribedText);
    } catch (err: any) {
      const errorMessage = err?.message || err?.toString() || "Unknown error";
      console.error("Error processing recording:", errorMessage, err);
      setError(`Failed to process recording: ${errorMessage}`);
      setPhase("error");
    }
  }, [cleanup, saveWorkout]);

  const startMetering = useCallback(() => {
    meteringIntervalRef.current = setInterval(async () => {
      if (!recordingRef.current) return;
      
      try {
        const status = await recordingRef.current.getStatusAsync();
        if (status.isRecording && status.metering !== undefined) {
          const db = status.metering;
          const normalizedLevel = Math.min(1, Math.max(0, (db + 60) / 60));
          setSoundLevel(normalizedLevel);
        }
      } catch (err) {
        console.error("Metering error:", err);
      }
    }, 100);
  }, []);

  const startRecording = useCallback(async () => {
    if (isRecordingRef.current) return;
    
    try {
      setError(null);
      setShowHint(false);
      
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== "granted") {
        setHasPermission(false);
        setError("Microphone permission is required to record workouts.");
        setPhase("error");
        return;
      }
      setHasPermission(true);
      
      if (Platform.OS !== "web") {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        {
          ...Audio.RecordingOptionsPresets.HIGH_QUALITY,
          isMeteringEnabled: true,
        }
      );
      
      recordingRef.current = recording;
      isRecordingRef.current = true;
      setPhase("recording");
      
      buttonScale.value = withSpring(0.92, { damping: 15 });
      glowOpacity.value = withTiming(1, { duration: 200 });
      ringScale.value = withRepeat(
        withSequence(
          withTiming(1.3, { duration: 800, easing: Easing.out(Easing.ease) }),
          withTiming(1, { duration: 800, easing: Easing.in(Easing.ease) })
        ),
        -1
      );
      startMetering();
    } catch (err: any) {
      console.error("Failed to start recording:", err);
      const errorMessage = err?.message || "Unknown error";
      setError(`Failed to start recording: ${errorMessage}`);
      setPhase("error");
    }
  }, [buttonScale, glowOpacity, ringScale, startMetering]);

  const stopRecording = useCallback(async () => {
    if (!isRecordingRef.current || !recordingRef.current) return;
    
    buttonScale.value = withSpring(1, { damping: 15 });
    glowOpacity.value = withTiming(0, { duration: 200 });
    cancelAnimation(ringScale);
    ringScale.value = 1;
    
    if (Platform.OS !== "web") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    
    await processRecording();
  }, [buttonScale, glowOpacity, ringScale, processRecording]);

  const checkPermission = useCallback(async () => {
    const { status } = await Audio.requestPermissionsAsync();
    setHasPermission(status === "granted");
  }, []);

  useFocusEffect(
    useCallback(() => {
      checkPermission();
      
      return () => {
        cleanup();
        if (recordingRef.current) {
          recordingRef.current.stopAndUnloadAsync().catch(() => {});
          recordingRef.current = null;
        }
        isRecordingRef.current = false;
      };
    }, [checkPermission, cleanup])
  );

  const handleRetry = useCallback(() => {
    setError(null);
    setPhase("idle");
    setTranscript("");
    setSavedExercises([]);
    setShowHint(true);
    hintOpacity.value = 1;
  }, [hintOpacity]);

  const handleCancel = useCallback(async () => {
    if (Platform.OS !== "web") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    cleanup();
    if (recordingRef.current) {
      try {
        await recordingRef.current.stopAndUnloadAsync();
      } catch (e) {}
      recordingRef.current = null;
    }
    isRecordingRef.current = false;
    goBack();
  }, [cleanup, goBack]);

  const longPressGesture = Gesture.LongPress()
    .minDuration(50)
    .onStart(() => {
      runOnJS(startRecording)();
    })
    .onEnd(() => {
      runOnJS(stopRecording)();
    });

  const renderSoundBars = () => {
    const barCount = 7;
    return (
      <View style={styles.soundBarsContainer}>
        {Array.from({ length: barCount }).map((_, i) => {
          const offset = Math.abs(i - 3);
          const baseHeight = 24 - offset * 4;
          const dynamicHeight = baseHeight + soundLevel * (40 - offset * 5);
          return (
            <View
              key={i}
              style={[
                styles.soundBar,
                { 
                  height: Math.max(8, dynamicHeight),
                  opacity: 0.5 + soundLevel * 0.5,
                }
              ]}
            />
          );
        })}
      </View>
    );
  };

  const renderExerciseSummary = () => {
    if (savedExercises.length === 0) return null;
    
    return (
      <Animated.View 
        entering={SlideInDown.duration(400).springify()}
        style={styles.summaryCard}
      >
        <BlurView intensity={80} tint={isDark ? "dark" : "light"} style={styles.summaryBlur}>
          <View style={styles.summaryContent}>
            <View style={styles.summaryHeader}>
              <View style={[styles.checkCircle, { backgroundColor: successColor }]}>
                <Feather name="check" size={20} color="#fff" />
              </View>
              <ThemedText style={styles.summaryTitle}>Workout Saved</ThemedText>
            </View>
            
            <View style={styles.exerciseList}>
              {savedExercises.slice(0, 3).map((ex, i) => (
                <View key={i} style={styles.exerciseItem}>
                  <Feather 
                    name={ex.type === "cardio" ? "activity" : "target"} 
                    size={16} 
                    color={colors.textSecondary} 
                  />
                  <ThemedText style={styles.exerciseName}>{ex.name}</ThemedText>
                  <ThemedText style={styles.exerciseDetail}>
                    {ex.type === "cardio" 
                      ? `${ex.distance || ex.duration || "-"}${ex.distanceUnit || ex.durationUnit || ""}`
                      : `${ex.sets || 0}x${ex.reps || 0}${ex.weight ? ` @ ${ex.weight}${ex.weightUnit || "lbs"}` : ""}`
                    }
                  </ThemedText>
                </View>
              ))}
              {savedExercises.length > 3 && (
                <ThemedText style={styles.moreExercises}>
                  +{savedExercises.length - 3} more
                </ThemedText>
              )}
            </View>
          </View>
        </BlurView>
      </Animated.View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: isDark ? "#0A0A0A" : "#F5F7FA" }]}>
      <View style={[styles.header, { paddingTop: insets.top + Spacing.md }]}>
        <Pressable onPress={handleCancel} style={styles.closeButton}>
          <BlurView intensity={40} tint={isDark ? "dark" : "light"} style={styles.closeButtonBlur}>
            <Feather name="x" size={22} color={colors.text} />
          </BlurView>
        </Pressable>
        
        <ThemedText style={styles.headerTitle}>Log Workout</ThemedText>
        
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.mainContent}>
        {(phase === "idle" || phase === "recording") && (
          <Animated.View 
            entering={FadeIn.duration(300)}
            style={styles.recordingArea}
          >
            <View style={styles.micWrapper}>
              <AnimatedView style={[styles.glowRing, glowStyle, { borderColor: primaryColor }]} />
              
              <GestureDetector gesture={longPressGesture}>
                <AnimatedView style={[styles.micButton, buttonStyle, { backgroundColor: primaryColor }]}>
                  <Feather 
                    name="mic" 
                    size={40} 
                    color="#fff" 
                  />
                </AnimatedView>
              </GestureDetector>
            </View>

            {phase === "recording" ? (
              <Animated.View entering={FadeIn} style={styles.feedbackArea}>
                {renderSoundBars()}
                <ThemedText style={[styles.statusLabel, { color: primaryColor }]}>
                  Listening...
                </ThemedText>
                <ThemedText style={styles.hintLabel}>
                  Release when done
                </ThemedText>
              </Animated.View>
            ) : (
              <Animated.View style={[styles.feedbackArea, hintStyle]}>
                <ThemedText style={styles.instructionText}>
                  Hold to record
                </ThemedText>
                <ThemedText style={styles.hintLabel}>
                  Speak naturally about your workout
                </ThemedText>
                <View style={styles.exampleContainer}>
                  <ThemedText style={styles.exampleLabel}>Try saying:</ThemedText>
                  <ThemedText style={styles.exampleText}>
                    "I did 3 sets of 10 bench press at 135 pounds, then ran 2 miles"
                  </ThemedText>
                </View>
              </Animated.View>
            )}
          </Animated.View>
        )}

        {(phase === "processing" || phase === "saving") && (
          <Animated.View 
            entering={FadeIn.duration(300)}
            style={styles.processingArea}
          >
            <View style={styles.processingIndicator}>
              <View style={[styles.processingDot, { backgroundColor: primaryColor }]} />
              <View style={[styles.processingDot, styles.processingDotDelay1, { backgroundColor: primaryColor }]} />
              <View style={[styles.processingDot, styles.processingDotDelay2, { backgroundColor: primaryColor }]} />
            </View>
            
            <ThemedText style={styles.processingText}>
              {phase === "processing" ? "Understanding your workout..." : "Saving..."}
            </ThemedText>
            
            {transcript ? (
              <View style={styles.transcriptCard}>
                <BlurView intensity={60} tint={isDark ? "dark" : "light"} style={styles.transcriptBlur}>
                  <ThemedText style={styles.transcriptText}>"{transcript}"</ThemedText>
                </BlurView>
              </View>
            ) : null}
          </Animated.View>
        )}

        {phase === "done" && renderExerciseSummary()}

        {phase === "error" && (
          <Animated.View 
            entering={FadeIn.duration(300)}
            style={styles.errorArea}
          >
            <View style={[styles.errorIcon, { backgroundColor: colors.dangerMuted }]}>
              <Feather name="alert-circle" size={32} color={colors.danger} />
            </View>
            
            <ThemedText style={styles.errorTitle}>Something went wrong</ThemedText>
            <ThemedText style={styles.errorMessage}>{error}</ThemedText>
            
            <View style={styles.errorButtons}>
              <Pressable 
                onPress={handleRetry}
                style={[styles.primaryButton, { backgroundColor: primaryColor }]}
              >
                <ThemedText style={styles.primaryButtonText}>Try Again</ThemedText>
              </Pressable>
              
              <Pressable onPress={handleCancel} style={styles.secondaryButton}>
                <ThemedText style={[styles.secondaryButtonText, { color: colors.textSecondary }]}>
                  Cancel
                </ThemedText>
              </Pressable>
            </View>
          </Animated.View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
  },
  closeButtonBlur: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    ...Typography.h2,
    textAlign: "center",
  },
  headerSpacer: {
    width: 40,
  },
  mainContent: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: Spacing.xl,
  },
  recordingArea: {
    alignItems: "center",
  },
  micWrapper: {
    width: 160,
    height: 160,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing["2xl"],
  },
  glowRing: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 3,
  },
  micButton: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  feedbackArea: {
    alignItems: "center",
    minHeight: 160,
  },
  soundBarsContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 48,
    gap: 6,
    marginBottom: Spacing.lg,
  },
  soundBar: {
    width: 4,
    backgroundColor: "#5B7C99",
    borderRadius: 2,
  },
  statusLabel: {
    ...Typography.h3,
    marginBottom: Spacing.xs,
  },
  instructionText: {
    ...Typography.h1,
    marginBottom: Spacing.sm,
    textAlign: "center",
  },
  hintLabel: {
    ...Typography.callout,
    color: "#6B7280",
    textAlign: "center",
  },
  exampleContainer: {
    marginTop: Spacing.xl,
    padding: Spacing.lg,
    backgroundColor: "rgba(91, 124, 153, 0.08)",
    borderRadius: BorderRadius.lg,
    maxWidth: 300,
  },
  exampleLabel: {
    ...Typography.caption,
    color: "#6B7280",
    marginBottom: Spacing.xs,
  },
  exampleText: {
    ...Typography.callout,
    fontStyle: "italic",
    color: "#4B5563",
    lineHeight: 22,
  },
  processingArea: {
    alignItems: "center",
  },
  processingIndicator: {
    flexDirection: "row",
    gap: 8,
    marginBottom: Spacing.xl,
  },
  processingDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    opacity: 0.4,
  },
  processingDotDelay1: {
    opacity: 0.6,
  },
  processingDotDelay2: {
    opacity: 0.8,
  },
  processingText: {
    ...Typography.h3,
    marginBottom: Spacing.xl,
  },
  transcriptCard: {
    borderRadius: BorderRadius.lg,
    overflow: "hidden",
    maxWidth: SCREEN_WIDTH - Spacing.xl * 2,
  },
  transcriptBlur: {
    padding: Spacing.lg,
  },
  transcriptText: {
    ...Typography.body,
    fontStyle: "italic",
    textAlign: "center",
  },
  summaryCard: {
    borderRadius: BorderRadius.xl,
    overflow: "hidden",
    marginHorizontal: Spacing.md,
  },
  summaryBlur: {
    padding: Spacing.xl,
  },
  summaryContent: {
    gap: Spacing.lg,
  },
  summaryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  checkCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTitle: {
    ...Typography.h2,
  },
  exerciseList: {
    gap: Spacing.sm,
  },
  exerciseItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  exerciseName: {
    ...Typography.body,
    flex: 1,
  },
  exerciseDetail: {
    ...Typography.callout,
    color: "#6B7280",
  },
  moreExercises: {
    ...Typography.caption,
    color: "#9CA3AF",
    marginTop: Spacing.xs,
  },
  errorArea: {
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
  },
  errorIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.lg,
  },
  errorTitle: {
    ...Typography.h2,
    marginBottom: Spacing.sm,
  },
  errorMessage: {
    ...Typography.body,
    color: "#6B7280",
    textAlign: "center",
    marginBottom: Spacing.xl,
    maxWidth: 280,
  },
  errorButtons: {
    gap: Spacing.md,
    width: "100%",
    maxWidth: 280,
  },
  primaryButton: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
  },
  primaryButtonText: {
    ...Typography.h4,
    color: "#fff",
  },
  secondaryButton: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    alignItems: "center",
  },
  secondaryButtonText: {
    ...Typography.h4,
  },
});
