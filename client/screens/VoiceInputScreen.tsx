import React, { useState, useRef, useEffect, useCallback } from "react";
import { StyleSheet, View, Pressable, Platform, Dimensions, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system";
import * as Haptics from "expo-haptics";
import { Feather } from "@expo/vector-icons";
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
} from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { Colors, Spacing, BorderRadius, Typography } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { apiRequest } from "@/lib/query-client";
import { storage, type Exercise, type Workout } from "@/lib/storage";
import type { RootStackParamList } from "@/navigation/RootStackNavigator";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");
const AnimatedView = Animated.createAnimatedComponent(View);
const AnimatedText = Animated.createAnimatedComponent(ThemedText);

const SILENCE_THRESHOLD = -40;
const SILENCE_DURATION_MS = 1500;
const MIN_RECORDING_DURATION_MS = 1000;

function Word({ word, isConfirmed, delay }: { word: string; isConfirmed: boolean; delay: number }) {
  const colorProgress = useSharedValue(0);
  
  useEffect(() => {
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
  
  const [phase, setPhase] = useState<"starting" | "recording" | "processing" | "saving" | "done" | "error">("starting");
  const [displayWords, setDisplayWords] = useState<{ word: string; confirmed: boolean }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [soundLevel, setSoundLevel] = useState(0);
  
  const recordingRef = useRef<Audio.Recording | null>(null);
  const recordingStartTimeRef = useRef<number>(0);
  const meteringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastSoundTimeRef = useRef<number>(Date.now());
  
  const expandProgress = useSharedValue(0);
  const waveScale1 = useSharedValue(1);
  const waveScale2 = useSharedValue(1);
  const waveScale3 = useSharedValue(1);
  const micPulse = useSharedValue(1);
  const soundPulse = useSharedValue(1);

  const primaryColor = isDark ? Colors.dark.primary : Colors.light.primary;

  const expandStyle = useAnimatedStyle(() => ({
    transform: [{ scale: expandProgress.value }],
    opacity: interpolate(expandProgress.value, [0, 0.5, 1], [0, 1, 1]),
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

  const micStyle = useAnimatedStyle(() => ({
    transform: [{ scale: micPulse.value }],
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
    waveScale2.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 0 }),
        withTiming(2, { duration: 1500, easing: Easing.out(Easing.ease) })
      ),
      -1
    );
    waveScale3.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 0 }),
        withTiming(2, { duration: 1500, easing: Easing.out(Easing.ease) })
      ),
      -1
    );
    micPulse.value = withRepeat(
      withSequence(
        withTiming(1.05, { duration: 500 }),
        withTiming(1, { duration: 500 })
      ),
      -1
    );
  }, [waveScale1, waveScale2, waveScale3, micPulse]);

  const stopWaveAnimation = useCallback(() => {
    cancelAnimation(waveScale1);
    cancelAnimation(waveScale2);
    cancelAnimation(waveScale3);
    cancelAnimation(micPulse);
    waveScale1.value = 1;
    waveScale2.value = 1;
    waveScale3.value = 1;
    micPulse.value = 1;
  }, [waveScale1, waveScale2, waveScale3, micPulse]);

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
      }, 1000);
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
    } catch (err) {
      console.error("Error processing recording:", err);
      setError("Failed to process recording. Please try again.");
      setPhase("error");
    }
  }, [cleanup, saveWorkout]);

  const startSilenceDetection = useCallback(() => {
    lastSoundTimeRef.current = Date.now();
    
    meteringIntervalRef.current = setInterval(async () => {
      if (!recordingRef.current) return;
      
      try {
        const status = await recordingRef.current.getStatusAsync();
        if (status.isRecording && status.metering !== undefined) {
          const db = status.metering;
          const normalizedLevel = Math.min(1, Math.max(0, (db + 60) / 60));
          setSoundLevel(normalizedLevel);
          
          soundPulse.value = withTiming(1 + normalizedLevel * 0.5, { duration: 100 });
          
          if (db > SILENCE_THRESHOLD) {
            lastSoundTimeRef.current = Date.now();
          } else {
            const silenceDuration = Date.now() - lastSoundTimeRef.current;
            const recordingDuration = Date.now() - recordingStartTimeRef.current;
            
            if (silenceDuration >= SILENCE_DURATION_MS && recordingDuration >= MIN_RECORDING_DURATION_MS) {
              processRecording();
            }
          }
        }
      } catch (err) {
        console.error("Metering error:", err);
      }
    }, 100);
  }, [processRecording, soundPulse]);

  const startRecording = useCallback(async () => {
    try {
      setError(null);
      setDisplayWords([]);
      
      if (Platform.OS !== "web") {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
      recordingStartTimeRef.current = Date.now();
      setPhase("recording");
      
      startWaveAnimation();
      startSilenceDetection();
    } catch (err) {
      console.error("Failed to start recording:", err);
      setError("Failed to start recording. Please try again.");
      setPhase("error");
    }
  }, [startWaveAnimation, startSilenceDetection]);

  const checkPermissionAndStart = useCallback(async () => {
    const { status } = await Audio.requestPermissionsAsync();
    const granted = status === "granted";
    setHasPermission(granted);
    
    if (granted) {
      expandProgress.value = withSpring(1, { damping: 15, stiffness: 100 }, () => {
        runOnJS(startRecording)();
      });
    }
  }, [expandProgress, startRecording]);

  useFocusEffect(
    useCallback(() => {
      checkPermissionAndStart();
      
      return () => {
        cleanup();
        if (recordingRef.current) {
          recordingRef.current.stopAndUnloadAsync().catch(() => {});
          recordingRef.current = null;
        }
        expandProgress.value = 0;
      };
    }, [checkPermissionAndStart, cleanup, expandProgress])
  );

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
    goBack();
  }, [cleanup, goBack]);

  const handleRetry = useCallback(() => {
    setError(null);
    setPhase("starting");
    setDisplayWords([]);
    startRecording();
  }, [startRecording]);

  if (hasPermission === false) {
    return (
      <View style={[styles.container, { backgroundColor: primaryColor }]}>
        <View style={[styles.content, { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl }]}>
          <View style={styles.centerContent}>
            <Feather name="mic-off" size={64} color="rgba(255,255,255,0.9)" />
            <ThemedText type="h2" style={styles.whiteText}>
              Microphone Access Required
            </ThemedText>
            <ThemedText type="body" style={styles.whiteSubtext}>
              YapTrack needs microphone access to record your workout.
            </ThemedText>
            <Pressable onPress={checkPermissionAndStart} style={styles.retryButton}>
              <ThemedText type="h4" style={styles.whiteText}>Try Again</ThemedText>
            </Pressable>
          </View>
          <Pressable onPress={goBack} style={styles.cancelButton}>
            <Feather name="x" size={28} color="rgba(255,255,255,0.9)" />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: isDark ? Colors.dark.backgroundRoot : Colors.light.backgroundRoot }]}>
      <AnimatedView 
        style={[
          styles.expandingCircle,
          { backgroundColor: primaryColor },
          expandStyle,
        ]}
      />
      
      <View style={[styles.content, { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl }]}>
        <Pressable onPress={handleCancel} style={[styles.cancelButton, { top: insets.top + Spacing.md }]}>
          <Feather name="x" size={28} color="rgba(255,255,255,0.9)" />
        </Pressable>

        <View style={styles.centerContent}>
          {phase === "error" ? (
            <>
              <Feather name="alert-circle" size={64} color="rgba(255,255,255,0.9)" />
              <ThemedText type="h2" style={[styles.whiteText, { marginTop: Spacing.xl }]}>
                {error || "Something went wrong"}
              </ThemedText>
              <Pressable onPress={handleRetry} style={styles.retryButton}>
                <ThemedText type="h4" style={styles.whiteText}>Try Again</ThemedText>
              </Pressable>
            </>
          ) : phase === "done" ? (
            <>
              <Feather name="check-circle" size={80} color="rgba(255,255,255,0.95)" />
              <ThemedText type="h2" style={[styles.whiteText, { marginTop: Spacing.xl }]}>
                Workout Saved
              </ThemedText>
              <View style={styles.transcriptContainer}>
                <View style={styles.wordContainer}>
                  {displayWords.map((item, i) => (
                    <Word key={i} word={item.word} isConfirmed={item.confirmed} delay={i * 50} />
                  ))}
                </View>
              </View>
            </>
          ) : (
            <>
              <View style={styles.micContainer}>
                <AnimatedView style={[styles.wave, waveStyle1, { borderColor: "rgba(255,255,255,0.4)" }]} />
                <AnimatedView style={[styles.wave, waveStyle2, { borderColor: "rgba(255,255,255,0.3)" }]} />
                <AnimatedView style={[styles.wave, waveStyle3, { borderColor: "rgba(255,255,255,0.2)" }]} />
                <AnimatedView style={[styles.micCircle, micStyle]}>
                  {phase === "processing" || phase === "saving" ? (
                    <ActivityIndicator size="large" color="rgba(255,255,255,0.9)" />
                  ) : (
                    <Feather name="mic" size={40} color="rgba(255,255,255,0.95)" />
                  )}
                </AnimatedView>
              </View>

              {phase === "recording" ? (
                <View style={styles.soundBarsContainer}>
                  {[0, 1, 2, 3, 4].map(i => (
                    <AnimatedView
                      key={i}
                      style={[
                        styles.soundBar,
                        soundBarStyle,
                        { height: 8 + soundLevel * 24 + Math.random() * 8 }
                      ]}
                    />
                  ))}
                </View>
              ) : null}

              <ThemedText type="h2" style={[styles.whiteText, { marginTop: Spacing["2xl"] }]}>
                {phase === "processing" || phase === "saving" ? "Processing..." : "Listening..."}
              </ThemedText>

              <View style={styles.transcriptContainer}>
                {displayWords.length > 0 ? (
                  <View style={styles.wordContainer}>
                    {displayWords.map((item, i) => (
                      <Word key={i} word={item.word} isConfirmed={item.confirmed} delay={i * 50} />
                    ))}
                  </View>
                ) : phase === "recording" ? (
                  <ThemedText type="body" style={styles.hintText}>
                    Describe your workout...
                  </ThemedText>
                ) : null}
              </View>

              {phase === "recording" ? (
                <ThemedText type="small" style={styles.tipText}>
                  Stop talking when done - saves automatically
                </ThemedText>
              ) : null}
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
  },
  expandingCircle: {
    position: "absolute",
    width: Math.max(SCREEN_WIDTH, SCREEN_HEIGHT) * 2.5,
    height: Math.max(SCREEN_WIDTH, SCREEN_HEIGHT) * 2.5,
    borderRadius: Math.max(SCREEN_WIDTH, SCREEN_HEIGHT) * 1.25,
    left: SCREEN_WIDTH / 2 - Math.max(SCREEN_WIDTH, SCREEN_HEIGHT) * 1.25,
    bottom: -Math.max(SCREEN_WIDTH, SCREEN_HEIGHT) * 1.25 - 50,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    zIndex: 10,
  },
  centerContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButton: {
    position: "absolute",
    right: Spacing.lg,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 20,
  },
  micContainer: {
    width: 160,
    height: 160,
    alignItems: "center",
    justifyContent: "center",
  },
  wave: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 2,
  },
  micCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  soundBarsContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: Spacing.lg,
    height: 40,
  },
  soundBar: {
    width: 4,
    backgroundColor: "rgba(255,255,255,0.6)",
    borderRadius: 2,
  },
  whiteText: {
    color: "rgba(255,255,255,0.95)",
    textAlign: "center",
  },
  whiteSubtext: {
    color: "rgba(255,255,255,0.75)",
    textAlign: "center",
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.xl,
  },
  transcriptContainer: {
    marginTop: Spacing["2xl"],
    paddingHorizontal: Spacing.xl,
    minHeight: 80,
    alignItems: "center",
  },
  wordContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
  },
  word: {
    color: "rgba(255,255,255,0.95)",
    fontSize: Typography.body.fontSize,
  },
  hintText: {
    color: "rgba(255,255,255,0.5)",
    textAlign: "center",
    fontStyle: "italic",
  },
  tipText: {
    color: "rgba(255,255,255,0.6)",
    textAlign: "center",
    marginTop: Spacing["3xl"],
  },
  retryButton: {
    marginTop: Spacing["2xl"],
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing["2xl"],
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: BorderRadius.lg,
  },
});
