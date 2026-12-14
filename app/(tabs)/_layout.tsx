// app/(tabs)/_layout.tsx
import { WHITE_NOISE_SOUNDS } from "@/constants/sound";
import { useBackgroundPlay } from "@/contexts/backgroundplay";
import { useQuickPlay } from "@/contexts/quickplay";
import { useScroll } from "@/contexts/scroll";
import { useToast } from "@/contexts/toast";
import { Analytics } from "@/utils/analytics";
import { soundCache } from "@/utils/soundCache";
import { Ionicons } from "@expo/vector-icons";
import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from "expo-av";
import * as Haptics from "expo-haptics";
import { Tabs, useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../contexts/themecontext";
import { getContrastText } from "../../theme/tokens";

// Storage helper (same as in settings)
const Storage = {
  async getItem(key: string) {
    try {
      // Check if we're on web platform with localStorage available
      if (typeof window !== "undefined" && window.localStorage) {
        try {
          return window.localStorage.getItem(key);
        } catch {
          console.warn(`localStorage not available for key ${key}`);
        }
      }
      // Native platform - try SecureStore
      if (
        typeof SecureStore !== "undefined" &&
        typeof SecureStore.getItemAsync === "function"
      ) {
        return await SecureStore.getItemAsync(key);
      }
      return null;
    } catch (error) {
      console.warn(`Error reading ${key}:`, error);
      return null;
    }
  },
  async setItem(key: string, value: string) {
    try {
      // Check if we're on web platform with localStorage available
      if (typeof window !== "undefined" && window.localStorage) {
        try {
          window.localStorage.setItem(key, value);
          return;
        } catch {
          console.warn(`localStorage not available for key ${key}`);
        }
      }
      // Native platform - try SecureStore
      if (
        typeof SecureStore !== "undefined" &&
        typeof SecureStore.setItemAsync === "function"
      ) {
        return await SecureStore.setItemAsync(key, value);
      }
    } catch (error) {
      console.warn(`Error writing ${key}:`, error);
    }
  },
};

export default function TabLayout() {
  const { theme, themeMode } = useTheme();
  const router = useRouter();
  const { scrollToTop } = useScroll();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const {
    favoriteSoundId,
    setFavoriteSoundId,
    isQuickPlaying,
    setIsQuickPlaying,
    stopMainSounds,
    setStopQuickSounds,
  } = useQuickPlay();
  const { backgroundPlayEnabled } = useBackgroundPlay();
  const quickPlaySoundRef = useRef<any>(null);
  const quickPlayBusyRef = useRef(false);
  const [showNoQuickPlayModal, setShowNoQuickPlayModal] = useState(false);
  const { width: screenWidth } = useWindowDimensions();

  const loadFavoriteSound = async () => {
    const storedId = await Storage.getItem("favorite_sound_id");
    setFavoriteSoundId(storedId);
  };

  // Reload favorite when tab changes (in case it was updated in settings)
  useEffect(() => {
    const interval = setInterval(loadFavoriteSound, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopQuickPlay = useCallback(async () => {
    const sound = quickPlaySoundRef.current;
    quickPlaySoundRef.current = null;
    setIsQuickPlaying(false);
    if (sound) {
      try {
        sound.setOnPlaybackStatusUpdate(null);
        await sound.stopAsync().catch(() => {});
        await sound.unloadAsync().catch(() => {});
      } catch {}
    }
  }, [setIsQuickPlaying]);

  // Let the main screen stop quick play before it starts its own sounds
  useEffect(() => {
    setStopQuickSounds(stopQuickPlay);
    return () => setStopQuickSounds(null);
  }, [setStopQuickSounds, stopQuickPlay]);

  const handlePanicPress = async (
    e?: { preventDefault?: () => void } | any,
  ) => {
    if (e && typeof (e as any).preventDefault === "function") {
      (e as any).preventDefault();
    }

    if (quickPlayBusyRef.current) return;

    // Toggling off must work even if the favourite was changed or cleared
    if (quickPlaySoundRef.current) {
      quickPlayBusyRef.current = true;
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        await stopQuickPlay();
        Analytics.trackQuickPlayStopped();
      } finally {
        quickPlayBusyRef.current = false;
      }
      return;
    }

    if (!favoriteSoundId) {
      // Light haptic for error/no action
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setShowNoQuickPlayModal(true);
      return;
    }

    const favoriteSound = WHITE_NOISE_SOUNDS.find(
      (s) => String(s.id) === favoriteSoundId,
    );

    if (!favoriteSound) {
      showToast("Favorite sound not found", "error");
      return;
    }

    quickPlayBusyRef.current = true;
    try {
      // Heavy haptic feedback for starting quick play (emergency action)
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

      // Stop main screen sounds if any are playing
      await stopMainSounds();

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        staysActiveInBackground: backgroundPlayEnabled,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
        interruptionModeIOS: InterruptionModeIOS.DuckOthers,
        interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
      });

      // Use the offline cache when available so quick play works without network
      await soundCache.initialize();
      const source = await soundCache.getSource(favoriteSound, false, false);

      const { sound: newSound } = await Audio.Sound.createAsync(source, {
        isLooping: true,
        volume: 0.5,
        shouldPlay: true,
      });

      newSound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded && (status as any).error) {
          stopQuickPlay();
        }
      });

      quickPlaySoundRef.current = newSound;
      setIsQuickPlaying(true);

      // Track quick play used
      Analytics.trackQuickPlayUsed(favoriteSound.id, favoriteSound.name);
    } catch (error) {
      showToast("Could not play sound", "error");
      console.error("Error playing quick sound:", error);
    } finally {
      quickPlayBusyRef.current = false;
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      const sound = quickPlaySoundRef.current;
      quickPlaySoundRef.current = null;
      sound?.unloadAsync().catch(() => {});
    };
  }, []);

  // Animation for panic button
  const scaleAnim = React.useRef(new Animated.Value(1)).current;

  const animateButtonPress = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.85,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleButtonPress = (
    e?: { preventDefault: () => void } | undefined,
  ) => {
    // Immediate light haptic feedback on button press for responsiveness
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    animateButtonPress();
    handlePanicPress(e);
  };

  // Placeholder for tab bar spacing - just an empty view
  const PanicButtonPlaceholder = () => {
    return <View style={{ width: 64, height: 40 }} />;
  };

  // Actual floating panic button - absolutely positioned using screen width for exact centering
  const PanicButton = () => {
    const favoriteSound = WHITE_NOISE_SOUNDS.find(
      (s) => String(s.id) === favoriteSoundId,
    );

    const buttonSize = 64;
    const containerWidth = 100; // Wider to accommodate label
    const labelText = favoriteSoundId
      ? favoriteSound?.name.substring(0, 12) || "Quick Play"
      : "Set Quick Play";

    return (
      <Animated.View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          bottom: insets.bottom > 0 ? insets.bottom + 8 : 28,
          left: (screenWidth - containerWidth) / 2,
          width: containerWidth,
          zIndex: 999,
          alignItems: "center",
          transform: [{ scale: scaleAnim }],
        }}
      >
        <TouchableOpacity
          onPress={handleButtonPress}
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            backgroundColor: isQuickPlaying ? "#3b82f6" : (themeMode === "light" ? "#F2B84B" : theme.primary),
            justifyContent: "center",
            alignItems: "center",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
            elevation: 8,
          }}
        >
          <Ionicons
            name={
              isQuickPlaying
                ? "stop"
                : ((favoriteSound?.icon ||
                    "heart") as keyof typeof Ionicons.glyphMap)
            }
            size={28}
            color={isQuickPlaying ? "white" : (themeMode === "light" ? "#1C1A12" : "white")}
          />
          {isQuickPlaying && (
            <View
              style={{
                position: "absolute",
                top: -4,
                right: -4,
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor: theme.success,
                borderWidth: 2,
                borderColor: theme.background,
              }}
            />
          )}
        </TouchableOpacity>
        <Text
          style={{
            fontSize: 12,
            fontWeight: "600",
            color: theme.textSecondary,
            marginTop: 6,
            textAlign: "center",
          }}
          numberOfLines={1}
        >
          {labelText}
        </Text>
      </Animated.View>
    );
  };

  return (
    <>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: themeMode === "light" ? "#F2B84B" : theme.primary,
          tabBarInactiveTintColor: theme.textSecondary,
          headerShown: false,
          tabBarStyle: {
            backgroundColor: theme.tabBar,
            borderTopColor: theme.tabBarBorder,
            borderTopWidth: 0,
            paddingTop: 8,
            paddingBottom: insets.bottom > 0 ? insets.bottom + 4 : 24,
            height: 70 + (insets.bottom > 0 ? insets.bottom + 4 : 24),
            shadowColor: "#000",
            shadowOffset: { width: 0, height: -2 },
            shadowOpacity: themeMode === "dark" ? 0.1 : 0.05,
            shadowRadius: 4,
            elevation: 8,
          },
          tabBarLabelStyle: {
            fontSize: 12,
            fontWeight: "600",
            marginTop: 4,
          },
          tabBarItemStyle: {
            paddingVertical: 4,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Sounds",
            tabBarIcon: ({ color, focused }) => (
              <Ionicons
                name="radio"
                size={focused ? 28 : 24}
                color={color}
                style={{
                  transform: [{ scale: focused ? 1.1 : 1 }],
                }}
              />
            ),
          }}
          listeners={{
            tabPress: (e) => {
              scrollToTop();
            },
          }}
        />

        <Tabs.Screen
          redirect={false}
          name="panic"
          options={{
            title: "",
            tabBarLabel: () => null,
            tabBarIcon: () => <PanicButtonPlaceholder />,
            tabBarItemStyle: {
              // Minimal width - just enough for the placeholder
              maxWidth: 70,
            },
          }}
          listeners={{
            tabPress: (e) => {
              // Prevent navigation to a "panic" screen
              e.preventDefault();
              handlePanicPress(e);
            },
            tabLongPress: (e) => {
              // Also handle long press
              handlePanicPress(e);
            },
          }}
        />

        <Tabs.Screen
          name="settings"
          options={{
            title: "Settings",
            tabBarIcon: ({ color, focused }) => (
              <Ionicons
                name="settings"
                size={focused ? 28 : 24}
                color={color}
                style={{
                  transform: [
                    { scale: focused ? 1.1 : 1 },
                    { rotate: focused ? "15deg" : "0deg" },
                  ],
                }}
              />
            ),
          }}
          listeners={{
            tabPress: (e) => {
              scrollToTop();
            },
          }}
        />
      </Tabs>

      {/* Floating center button - absolutely positioned for proper centering */}
      <PanicButton />

      {/* No Quick Play Sound Modal */}
      <Modal visible={showNoQuickPlayModal} animationType="fade" transparent>
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0, 0, 0, 0.5)",
            justifyContent: "center",
            alignItems: "center",
            padding: 20,
          }}
        >
          <View
            style={{
              backgroundColor: theme.surface,
              borderRadius: 20,
              padding: 24,
              width: "100%",
              maxWidth: 400,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 8,
              elevation: 8,
            }}
          >
            <View
              style={{
                alignItems: "center",
                marginBottom: 20,
              }}
            >
              <View
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 30,
                  backgroundColor: theme.primary + "20",
                  justifyContent: "center",
                  alignItems: "center",
                  marginBottom: 16,
                }}
              >
                <Ionicons name="flash-off" size={32} color={theme.primary} />
              </View>
              <Text
                style={{
                  fontSize: 22,
                  fontWeight: "700",
                  color: theme.text,
                  marginBottom: 8,
                  textAlign: "center",
                }}
              >
                No Quick Play Sound
              </Text>
              <Text
                style={{
                  fontSize: 16,
                  color: theme.textSecondary,
                  textAlign: "center",
                  lineHeight: 22,
                }}
              >
                Please select a quick play sound in Settings first.
              </Text>
            </View>

            <View style={{ gap: 12 }}>
              <TouchableOpacity
                onPress={(e) => {
                  e.preventDefault();
                  setShowNoQuickPlayModal(false);
                  router.push("/(tabs)/settings");
                }}
                style={{
                  backgroundColor: theme.primary,
                  paddingVertical: 12,
                  paddingHorizontal: 16,
                  borderRadius: 24,
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  gap: 6,
                }}
              >
                <Ionicons name="settings" size={18} color={getContrastText(theme.primary)} />
                <Text
                  style={{
                    color: getContrastText(theme.primary),
                    fontSize: 16,
                    fontWeight: "600",
                  }}
                >
                  Go to Settings
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setShowNoQuickPlayModal(false)}
                style={{
                  backgroundColor: "transparent",
                  borderWidth: 1.5,
                  borderColor: theme.error,
                  paddingVertical: 12,
                  paddingHorizontal: 16,
                  borderRadius: 24,
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  gap: 6,
                }}
              >
                <Ionicons name="close" size={18} color={theme.error} />
                <Text
                  style={{
                    color: theme.error,
                    fontSize: 16,
                    fontWeight: "600",
                  }}
                >
                  Cancel
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
