import React, { useState, useRef, useEffect } from "react";
import { StyleSheet, View, Pressable, Platform, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system";
import * as Haptics from "expo-haptics";
import { Feather } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  withSpring,
  cancelAnimation,
} from "react-native-reanimated";

import { ThemedView } from "@/components/ThemedView";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import type { RootStackParamList, ParsedWorkout } from "@/navigation/RootStackNavigator";

const AnimatedView = Animated.createAnimatedComponent(View);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function VoiceInputScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { theme, isDark } = useTheme();
  
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  
  const recordingRef = useRef<Audio.Recording | null>(null);
  
  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(0.5);
  const buttonScale = useSharedValue(1);

  useEffect(() => {
    checkPermission();
    return () => {
      if (recordingRef.current) {
        recordingRef.current.stopAndUnloadAsync();
      }
    };
  }, []);

  useEffect(() => {
    if (isRecording) {
      pulseScale.value = withRepeat(
        withTiming(1.3, { duration: 1000 }),
        -1,
        true
      );
      pulseOpacity.value = withRepeat(
        withTiming(0, { duration: 1000 }),
        -1,
        true
      );
    } else {
      cancelAnimation(pulseScale);
      cancelAnimation(pulseOpacity);
      pulseScale.value = withTiming(1);
      pulseOpacity.value = withTiming(0.5);
    }
  }, [isRecording]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }));

  const buttonAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: buttonScale.value }],
  }));

  async function checkPermission() {
    const { status } = await Audio.requestPermissionsAsync();
    setHasPermission(status === "granted");
  }

  async function startRecording() {
    try {
      setError(null);
      setTranscript("");
      
      if (Platform.OS !== "web") {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      
      recordingRef.current = recording;
      setIsRecording(true);
    } catch (err) {
      console.error("Failed to start recording:", err);
      setError("Failed to start recording. Please try again.");
    }
  }

  async function stopRecording() {
    if (!recordingRef.current) return;

    try {
      if (Platform.OS !== "web") {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }

      setIsRecording(false);
      setIsProcessing(true);

      await recordingRef.current.stopAndUnloadAsync();
      const uri = recordingRef.current.getURI();
      recordingRef.current = null;

      if (!uri) {
        throw new Error("No recording URI");
      }

      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const transcribeResponse = await apiRequest("POST", "/api/transcribe-audio", {
        audioBase64: base64,
        mimeType: "audio/m4a",
      });
      
      const transcribeData = await transcribeResponse.json();
      const transcribedText = transcribeData.transcript || "";
      setTranscript(transcribedText);

      const parseResponse = await apiRequest("POST", "/api/parse-workout", {
        transcript: transcribedText,
      });
      
      const parsedData = await parseResponse.json();

      setIsProcessing(false);
      
      navigation.navigate("WorkoutConfirm", {
        transcript: transcribedText,
        parsedWorkout: parsedData as ParsedWorkout,
      });
    } catch (err) {
      console.error("Error processing recording:", err);
      setError("Failed to process your recording. Please try again.");
      setIsProcessing(false);
    }
  }

  const handleMicPress = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  const handlePressIn = () => {
    buttonScale.value = withSpring(0.95, { damping: 15, stiffness: 150 });
  };

  const handlePressOut = () => {
    buttonScale.value = withSpring(1, { damping: 15, stiffness: 150 });
  };

  if (hasPermission === null) {
    return (
      <ThemedView style={styles.container}>
        <ActivityIndicator size="large" color={theme.primary} />
      </ThemedView>
    );
  }

  if (hasPermission === false) {
    return (
      <ThemedView style={styles.container}>
        <View style={[styles.content, { paddingBottom: insets.bottom + Spacing.xl }]}>
          <View style={styles.centerContent}>
            <Feather name="mic-off" size={64} color={theme.textSecondary} />
            <ThemedText type="h2" style={styles.permissionTitle}>
              Microphone Access Required
            </ThemedText>
            <ThemedText type="body" style={[styles.permissionText, { color: theme.textSecondary }]}>
              YapTrack needs microphone access to record your workout descriptions.
            </ThemedText>
            <Button onPress={checkPermission} style={styles.permissionButton}>
              Grant Permission
            </Button>
          </View>
        </View>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.content, { paddingBottom: insets.bottom + Spacing.xl }]}>
        <View style={styles.centerContent}>
          {isProcessing ? (
            <>
              <ActivityIndicator size="large" color={theme.primary} />
              <ThemedText type="h3" style={styles.statusText}>
                Processing your workout...
              </ThemedText>
            </>
          ) : (
            <>
              <View style={styles.micContainer}>
                {isRecording ? (
                  <AnimatedView
                    style={[
                      styles.pulse,
                      { backgroundColor: Colors.light.danger },
                      pulseStyle,
                    ]}
                  />
                ) : null}
                <AnimatedPressable
                  onPress={handleMicPress}
                  onPressIn={handlePressIn}
                  onPressOut={handlePressOut}
                  style={[
                    styles.micButton,
                    {
                      backgroundColor: isRecording
                        ? Colors.light.danger
                        : isDark
                        ? Colors.dark.primary
                        : Colors.light.primary,
                    },
                    buttonAnimatedStyle,
                  ]}
                >
                  <Feather
                    name={isRecording ? "square" : "mic"}
                    size={40}
                    color="#FFFFFF"
                  />
                </AnimatedPressable>
              </View>
              
              <ThemedText type="h3" style={styles.statusText}>
                {isRecording ? "Recording..." : "Tap to start recording"}
              </ThemedText>
              
              <ThemedText
                type="small"
                style={[styles.hintText, { color: theme.textSecondary }]}
              >
                {isRecording
                  ? "Describe your workout, then tap to stop"
                  : "Tell me about your workout - exercises, sets, reps, weights, or cardio activities"}
              </ThemedText>
            </>
          )}
          
          {error ? (
            <View style={[styles.errorContainer, { backgroundColor: Colors.light.danger + "20" }]}>
              <Feather name="alert-circle" size={20} color={Colors.light.danger} />
              <ThemedText type="small" style={{ color: Colors.light.danger, marginLeft: Spacing.sm }}>
                {error}
              </ThemedText>
            </View>
          ) : null}
        </View>
        
        {transcript ? (
          <View style={[styles.transcriptContainer, { backgroundColor: theme.backgroundDefault }]}>
            <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm }}>
              Transcript
            </ThemedText>
            <ThemedText type="body">{transcript}</ThemedText>
          </View>
        ) : null}
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
  },
  centerContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  micContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing["3xl"],
  },
  pulse: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  micButton: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  statusText: {
    textAlign: "center",
    marginBottom: Spacing.md,
  },
  hintText: {
    textAlign: "center",
    paddingHorizontal: Spacing["2xl"],
  },
  permissionTitle: {
    textAlign: "center",
    marginTop: Spacing["2xl"],
    marginBottom: Spacing.md,
  },
  permissionText: {
    textAlign: "center",
    paddingHorizontal: Spacing["2xl"],
    marginBottom: Spacing["2xl"],
  },
  permissionButton: {
    paddingHorizontal: Spacing["3xl"],
  },
  errorContainer: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing["2xl"],
  },
  transcriptContainer: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.lg,
  },
});
