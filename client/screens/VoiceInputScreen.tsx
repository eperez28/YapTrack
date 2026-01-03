import React, { useState, useRef, useCallback } from "react";
import { StyleSheet, View, Platform, Dimensions, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import { Feather } from "@expo/vector-icons";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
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
} from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { apiRequest } from "@/lib/query-client";
import { storage, type Exercise, type Workout } from "@/lib/storage";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");
const AnimatedView = Animated.createAnimatedComponent(View);

function Word({ word, isConfirmed, delay }: { word: string; isConfirmed: boolean; delay: number }) {
  const colorProgress = useSharedValue(0);
  
  React.useEffect(() => {
    if (isConfirmed) {
      colorProgress.value = withDelay(delay, withTiming(1, { duration: 250, easing: Easing.out(Easing.ease) }));
    }
  }, [isConfirmed, delay, colorProgress]);

  const style = useAnimatedStyle(() => {
    const greyValue = Math.round(interpolate(colorProgress.value, [0, 1], [150, 255]));
    return {
      color: `rgba(${greyValue}, ${greyValue}, ${greyValue}, ${interpolate(colorProgress.value, [0, 1], [0.6, 0.95])})`,
    };
  });

  return (
    <Animated.Text style={[styles.word, style]}>
      {word}{" "}
    </Animated.Text>
  );
}

export default function VoiceInputScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { isDark } = useTheme();
  
  const [phase, setPhase] = useState<"idle" | "recording" | "processing" | "saving" | "done" | "error">("idle");
  const [displayWords, setDisplayWords] = useState<{ word: string; confirmed: boolean }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [soundLevel, setSoundLevel] = useState(0);
  
  const recordingRef = useRef<Audio.Recording | null>(null);
  const meteringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isRecordingRef = useRef(false);
  
  const expandProgress = useSharedValue(0);
  const buttonScale = useSharedValue(1);
  const waveScale1 = useSharedValue(1);
  const waveScale2 = useSharedValue(1);
  const waveScale3 = useSharedValue(1);
  const soundPulse = useSharedValue(1);

  const primaryColor = isDark ? Colors.dark.primary : Colors.light.primary;

  const expandStyle = useAnimatedStyle(() => ({
    transform: [{ scale: expandProgress.value }],
    opacity: interpolate(expandProgress.value, [0, 0.5, 1], [0, 1, 1]),
  }));

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: buttonScale.value }],
  }));

  const waveStyle1 = useAnimatedStyle(() => ({
    transform: [{ scale: waveScale1.value }],
    opacity: interpolate(waveScale1.value, [1, 2], [0.4, 0]),
  }));

  const waveStyle2 = useAnimatedStyle(() => ({
    transform: [{ scale: waveScale2.value }],
    opacity: interpolate(waveScale2.value, [1, 2], [0.3, 0]),
  }));

  const waveStyle3 = useAnimatedStyle(() => ({
    transform: [{ scale: waveScale3.value }],
    opacity: interpolate(waveScale3.value, [1, 2], [0.2, 0]),
  }));

  const soundBarStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: soundPulse.value }],
  }));

  const startWaveAnimation = useCallback(() => {
    waveScale1.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 0 }),
        withTiming(2, { duration: 1500, easing: Easing.out(Easing.ease) })
      ),
      -1
    );
    waveScale2.value = withDelay(300, withRepeat(
      withSequence(
        withTiming(1, { duration: 0 }),
        withTiming(2, { duration: 1500, easing: Easing.out(Easing.ease) })
      ),
      -1
    ));
    waveScale3.value = withDelay(600, withRepeat(
      withSequence(
        withTiming(1, { duration: 0 }),
        withTiming(2, { duration: 1500, easing: Easing.out(Easing.ease) })
      ),
      -1
    ));
  }, [waveScale1, waveScale2, waveScale3]);

  const stopWaveAnimation = useCallback(() => {
    cancelAnimation(waveScale1);
    cancelAnimation(waveScale2);
    cancelAnimation(waveScale3);
    waveScale1.value = 1;
    waveScale2.value = 1;
    waveScale3.value = 1;
  }, [waveScale1, waveScale2, waveScale3]);

  const cleanup = useCallback(() => {
    if (meteringIntervalRef.current) {
      clearInterval(meteringIntervalRef.current);
      meteringIntervalRef.current = null;
    }
    stopWaveAnimation();
  }, [stopWaveAnimation]);

  const goBack = useCallback(() => {
    cleanup();
    navigation.goBack();
  }, [cleanup, navigation]);

  const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);

  const animateWordsIn = useCallback((words: string[]) => {
    const wordObjects = words.map(word => ({ word, confirmed: false }));
    setDisplayWords(wordObjects);
    
    words.forEach((_, index) => {
      setTimeout(() => {
        setDisplayWords(prev => 
          prev.map((w, i) => i <= index ? { ...w, confirmed: true } : w)
        );
      }, index * 80);
    });
  }, []);

  const saveWorkout = useCallback(async (transcriptText: string) => {
    setPhase("processing");
    
    const words = transcriptText.split(/\s+/).filter(w => w.length > 0);
    animateWordsIn(words);
    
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
      }, 1200);
    } catch (err) {
      console.error("Error saving workout:", err);
      setError("Failed to save workout. Please try again.");
      setPhase("error");
    }
  }, [goBack, animateWordsIn]);

  const processRecording = useCallback(async () => {
    if (!recordingRef.current) return;

    cleanup();
    setPhase("processing");
    setDisplayWords([{ word: "Processing", confirmed: false }, { word: "your", confirmed: false }, { word: "workout...", confirmed: false }]);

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
          soundPulse.value = withTiming(1 + normalizedLevel * 0.8, { duration: 100 });
        }
      } catch (err) {
        console.error("Metering error:", err);
      }
    }, 100);
  }, [soundPulse]);

  const startRecording = useCallback(async () => {
    if (isRecordingRef.current) return;
    
    try {
      setError(null);
      setDisplayWords([]);
      
      // Request permission before recording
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
      
      buttonScale.value = withSpring(0.9, { damping: 15 });
      startWaveAnimation();
      startMetering();
    } catch (err: any) {
      console.error("Failed to start recording:", err);
      const errorMessage = err?.message || "Unknown error";
      setError(`Failed to start recording: ${errorMessage}`);
      setPhase("error");
    }
  }, [buttonScale, startWaveAnimation, startMetering]);

  const stopRecording = useCallback(async () => {
    if (!isRecordingRef.current || !recordingRef.current) return;
    
    buttonScale.value = withSpring(1, { damping: 15 });
    
    if (Platform.OS !== "web") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    
    await processRecording();
  }, [buttonScale, processRecording]);

  const checkPermission = useCallback(async () => {
    const { status } = await Audio.requestPermissionsAsync();
    const granted = status === "granted";
    setHasPermission(granted);
    
    if (granted) {
      expandProgress.value = withSpring(1, { damping: 15, stiffness: 100 });
    }
  }, [expandProgress]);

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
        expandProgress.value = 0;
      };
    }, [checkPermission, cleanup, expandProgress])
  );

  const handleRetry = useCallback(() => {
    setError(null);
    setPhase("idle");
    setDisplayWords([]);
  }, []);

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

  if (hasPermission === false) {
    return (
      <View style={[styles.container, { backgroundColor: primaryColor }]}>
        <View style={[styles.content, { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl }]}>
          <View style={styles.centerContent}>
            <Feather name="mic-off" size={64} color="rgba(255,255,255,0.9)" />
            <ThemedText style={styles.permissionText}>
              Microphone access is required to record your workout
            </ThemedText>
            <GestureDetector gesture={Gesture.Tap().onEnd(() => runOnJS(goBack)())}>
              <Animated.View style={styles.cancelButton}>
                <ThemedText style={styles.cancelButtonText}>Go Back</ThemedText>
              </Animated.View>
            </GestureDetector>
          </View>
        </View>
      </View>
    );
  }

  const renderSoundBars = () => {
    const barCount = 5;
    return (
      <View style={styles.soundBarsContainer}>
        {Array.from({ length: barCount }).map((_, i) => {
          const baseHeight = 20 + Math.sin(i * 0.8) * 10;
          const height = baseHeight + soundLevel * 40;
          return (
            <AnimatedView
              key={i}
              style={[
                styles.soundBar,
                soundBarStyle,
                { height, opacity: 0.6 + soundLevel * 0.4 }
              ]}
            />
          );
        })}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <AnimatedView 
        style={[
          styles.expandingCircle, 
          expandStyle,
          { backgroundColor: primaryColor }
        ]} 
      />
      
      <View style={[styles.content, { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl }]}>
        <GestureDetector gesture={Gesture.Tap().onEnd(() => runOnJS(handleCancel)())}>
          <Animated.View style={styles.closeButton}>
            <Feather name="x" size={28} color="rgba(255,255,255,0.9)" />
          </Animated.View>
        </GestureDetector>

        <View style={styles.centerContent}>
          {phase === "idle" && (
            <>
              <View style={styles.micContainer}>
                <AnimatedView style={[styles.wave, waveStyle1, { backgroundColor: "rgba(255,255,255,0.3)" }]} />
                <AnimatedView style={[styles.wave, waveStyle2, { backgroundColor: "rgba(255,255,255,0.2)" }]} />
                <AnimatedView style={[styles.wave, waveStyle3, { backgroundColor: "rgba(255,255,255,0.1)" }]} />
                
                <GestureDetector gesture={longPressGesture}>
                  <AnimatedView style={[styles.micButton, buttonStyle]}>
                    <Feather name="mic" size={48} color={primaryColor} />
                  </AnimatedView>
                </GestureDetector>
              </View>
              
              <ThemedText style={styles.instructionText}>
                Hold to record your workout
              </ThemedText>
              <ThemedText style={styles.hintText}>
                Release when done speaking
              </ThemedText>
            </>
          )}

          {phase === "recording" && (
            <>
              <View style={styles.micContainer}>
                <AnimatedView style={[styles.wave, waveStyle1, { backgroundColor: "rgba(255,255,255,0.3)" }]} />
                <AnimatedView style={[styles.wave, waveStyle2, { backgroundColor: "rgba(255,255,255,0.2)" }]} />
                <AnimatedView style={[styles.wave, waveStyle3, { backgroundColor: "rgba(255,255,255,0.1)" }]} />
                
                <GestureDetector gesture={longPressGesture}>
                  <AnimatedView style={[styles.micButton, styles.micButtonRecording, buttonStyle]}>
                    <Feather name="mic" size={48} color="#fff" />
                  </AnimatedView>
                </GestureDetector>
              </View>
              
              {renderSoundBars()}
              
              <ThemedText style={styles.recordingText}>
                Listening...
              </ThemedText>
              <ThemedText style={styles.hintText}>
                Release to stop
              </ThemedText>
            </>
          )}

          {(phase === "processing" || phase === "saving") && (
            <>
              <ActivityIndicator size="large" color="rgba(255,255,255,0.9)" style={styles.loader} />
              
              <View style={styles.transcriptContainer}>
                <View style={styles.wordsContainer}>
                  {displayWords.map((wordObj, index) => (
                    <Word
                      key={`${wordObj.word}-${index}`}
                      word={wordObj.word}
                      isConfirmed={wordObj.confirmed}
                      delay={0}
                    />
                  ))}
                </View>
              </View>
              
              <ThemedText style={styles.statusText}>
                {phase === "processing" ? "Understanding your workout..." : "Saving..."}
              </ThemedText>
            </>
          )}

          {phase === "done" && (
            <>
              <View style={styles.successIcon}>
                <Feather name="check-circle" size={72} color="rgba(255,255,255,0.95)" />
              </View>
              
              <View style={styles.transcriptContainer}>
                <View style={styles.wordsContainer}>
                  {displayWords.map((wordObj, index) => (
                    <Word
                      key={`${wordObj.word}-${index}`}
                      word={wordObj.word}
                      isConfirmed={wordObj.confirmed}
                      delay={0}
                    />
                  ))}
                </View>
              </View>
              
              <ThemedText style={styles.successText}>Workout saved!</ThemedText>
            </>
          )}

          {phase === "error" && (
            <>
              <View style={styles.errorIcon}>
                <Feather name="alert-circle" size={64} color="rgba(255,255,255,0.9)" />
              </View>
              
              <ThemedText style={styles.errorText}>{error}</ThemedText>
              
              <View style={styles.buttonRow}>
                <GestureDetector gesture={Gesture.Tap().onEnd(() => runOnJS(handleRetry)())}>
                  <Animated.View style={styles.retryButton}>
                    <ThemedText style={styles.retryButtonText}>Try Again</ThemedText>
                  </Animated.View>
                </GestureDetector>
                
                <GestureDetector gesture={Gesture.Tap().onEnd(() => runOnJS(handleCancel)())}>
                  <Animated.View style={styles.cancelButtonSmall}>
                    <ThemedText style={styles.cancelButtonSmallText}>Cancel</ThemedText>
                  </Animated.View>
                </GestureDetector>
              </View>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  expandingCircle: {
    position: "absolute",
    width: SCREEN_WIDTH * 3,
    height: SCREEN_WIDTH * 3,
    borderRadius: SCREEN_WIDTH * 1.5,
    bottom: -SCREEN_WIDTH * 1.5 + 50,
    left: SCREEN_WIDTH / 2 - SCREEN_WIDTH * 1.5,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
  },
  closeButton: {
    position: "absolute",
    top: 60,
    right: Spacing.xl,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  centerContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  micContainer: {
    width: 160,
    height: 160,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xl,
  },
  wave: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 80,
  },
  micButton: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "rgba(255,255,255,0.95)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  micButtonRecording: {
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  instructionText: {
    fontSize: 20,
    fontWeight: "600",
    color: "rgba(255,255,255,0.95)",
    textAlign: "center",
    marginTop: Spacing.lg,
  },
  hintText: {
    fontSize: 15,
    color: "rgba(255,255,255,0.7)",
    textAlign: "center",
    marginTop: Spacing.sm,
  },
  recordingText: {
    fontSize: 20,
    fontWeight: "600",
    color: "rgba(255,255,255,0.95)",
    textAlign: "center",
    marginTop: Spacing.xl,
  },
  soundBarsContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 60,
    gap: 8,
    marginTop: Spacing.lg,
  },
  soundBar: {
    width: 6,
    backgroundColor: "rgba(255,255,255,0.8)",
    borderRadius: 3,
  },
  transcriptContainer: {
    maxWidth: SCREEN_WIDTH - Spacing.xl * 4,
    marginVertical: Spacing.xl,
  },
  wordsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
  },
  word: {
    fontSize: 17,
    fontWeight: "500",
  },
  loader: {
    marginBottom: Spacing.xl,
  },
  statusText: {
    fontSize: 15,
    color: "rgba(255,255,255,0.7)",
    textAlign: "center",
  },
  successIcon: {
    marginBottom: Spacing.xl,
  },
  successText: {
    fontSize: 20,
    fontWeight: "600",
    color: "rgba(255,255,255,0.95)",
    textAlign: "center",
  },
  errorIcon: {
    marginBottom: Spacing.xl,
  },
  errorText: {
    fontSize: 17,
    color: "rgba(255,255,255,0.9)",
    textAlign: "center",
    marginBottom: Spacing.xl,
    paddingHorizontal: Spacing.xl,
  },
  buttonRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  retryButton: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: BorderRadius.lg,
  },
  retryButtonText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#333",
  },
  cancelButtonSmall: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: BorderRadius.lg,
  },
  cancelButtonSmallText: {
    fontSize: 15,
    fontWeight: "600",
    color: "rgba(255,255,255,0.9)",
  },
  permissionText: {
    fontSize: 17,
    color: "rgba(255,255,255,0.9)",
    textAlign: "center",
    marginTop: Spacing.xl,
    marginBottom: Spacing.xl,
    paddingHorizontal: Spacing.xl,
  },
  cancelButton: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: BorderRadius.lg,
  },
  cancelButtonText: {
    fontSize: 15,
    fontWeight: "600",
    color: "rgba(255,255,255,0.9)",
  },
});
