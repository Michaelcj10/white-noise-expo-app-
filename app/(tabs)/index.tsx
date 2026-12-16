import { PaywallModal } from "@/components/PaywallModal";
import { ShimmerLoader, SoundCardSkeleton } from "@/components/ShimmerLoader";
import {
  SOUND_CATEGORIES,
  SoundCategory,
  WHITE_NOISE_SOUNDS,
} from "@/constants/sound";
import { useAccessibility } from "@/contexts/accessibility";
import { useNotification } from "@/contexts/notification";
import { useQuickPlay } from "@/contexts/quickplay";
import { useRevenueCat } from "@/contexts/revenuecat";
import { Analytics } from "@/utils/analytics";
import { soundCache } from "@/utils/soundCache";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { FlashList } from "@shopify/flash-list";
import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from "expo-av";
import * as Haptics from "expo-haptics";
import * as Network from "expo-network";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  InteractionManager,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBackgroundPlay } from "../../contexts/backgroundplay";
import { themes, useTheme } from "../../contexts/themecontext";
import { getContrastText, tokens } from "../../theme/tokens";
import {
  hidePlayingNotification,
  NOTIFICATION_ACTIONS,
  setupAudioNotifications,
  showPlayingNotification,
} from "../../utils/audioNotification";

// Import the extracted SoundCard component
import { SoundCard, SoundItem, Theme } from "@/components/SoundCard";

/* ---------- Platform helpers ---------- */
const isWeb = Platform.OS === "web";

/* ---------- Storage (web-safe) ---------- */
const FAVORITES_KEY = "favorite_sound_ids";

const getHighContrastTheme = (baseTheme: typeof themes.dark) => ({
  ...baseTheme,
  background: "#000000",
  surface: "#000000",
  card: "#000000",
  border: "#ffffff",
  tabBarBorder: "#ffffff",
  text: "#ffffff",
  sectionHeader: "#ffffff",
  tabBar: "#000000",
  switchTrackOff: "#333333",
  switchThumbOff: "#ffffff",
});

const Storage = {
  async getItem(key: string) {
    if (isWeb && typeof window !== "undefined") {
      return window.localStorage.getItem(key);
    }
    return SecureStore.getItemAsync(key);
  },
  async setItem(key: string, value: string) {
    if (isWeb && typeof window !== "undefined") {
      window.localStorage.setItem(key, value);
      return;
    }
    return SecureStore.setItemAsync(key, value);
  },
};

/* ---------- Mixer Modal ---------- */
const MixerModal = React.memo(function MixerModal({
  visible,
  onClose,
  theme,
  themeMode,
  activeSounds,
  onToggleSound,
  favorites,
  onToggleFavorite,
  pro,
  isPlaying,
}: {
  visible: boolean;
  onClose: () => void;
  theme: Theme;
  themeMode: "light" | "dark";
  activeSounds: Map<
    number,
    { sound: any; soundItem: any; volume: number; isMuted: boolean }
  >;
  onToggleSound: (soundItem: any) => void | Promise<void>;
  favorites: Set<number>;
  onToggleFavorite: (soundId: number) => void;
  pro: boolean;
  isPlaying: boolean;
}) {
  const [optimisticToggles, setOptimisticToggles] = useState<Set<number>>(
    new Set(),
  );

  useEffect(() => {
    setOptimisticToggles(new Set());
  }, [activeSounds]);

  const handleToggleSound = useCallback(
    async (soundItem: any) => {
      setOptimisticToggles((prev) => {
        const newSet = new Set(prev);
        if (newSet.has(soundItem.id)) {
          newSet.delete(soundItem.id);
        } else {
          newSet.add(soundItem.id);
        }
        return newSet;
      });
      try {
        await onToggleSound(soundItem);
      } finally {
        // Drop the optimistic flip once the toggle settles, including when it
        // was rejected (max sounds, load failure) and activeSounds never changed
        setOptimisticToggles((prev) => {
          if (!prev.has(soundItem.id)) return prev;
          const newSet = new Set(prev);
          newSet.delete(soundItem.id);
          return newSet;
        });
      }
    },
    [onToggleSound],
  );

  const handleClose = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
  }, [onClose]);

  const handleFavoritePress = useCallback(
    (soundId: number) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onToggleFavorite(soundId);
    },
    [onToggleFavorite],
  );

  // Memoize first sound ID calculation
  const firstSoundId = useMemo(() => {
    return activeSounds.size > 0 ? Array.from(activeSounds.keys())[0] : null;
  }, [activeSounds]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={mixerStyles.overlay}>
        <View
          style={[
            mixerStyles.container,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={mixerStyles.header}>
            <Text style={[mixerStyles.title, { color: theme.text }]}>
              Sound Mixer
            </Text>
          </View>
          <Text style={[mixerStyles.subtitle, { color: theme.textSecondary }]}>
            Mix multiple sounds together
          </Text>

          <TouchableOpacity
            onPress={handleClose}
            style={[mixerStyles.doneButton, { backgroundColor: theme.primary }]}
          >
            <Ionicons name="checkmark" size={18} color="white" />
            <Text style={mixerStyles.doneButtonText}>Done</Text>
          </TouchableOpacity>

          <ScrollView showsVerticalScrollIndicator={false}>
            {WHITE_NOISE_SOUNDS.map((soundItem) => {
              const isOptimistic = optimisticToggles.has(soundItem.id);
              const isActuallyActive = activeSounds.has(soundItem.id);
              const isActive = isOptimistic
                ? !isActuallyActive
                : isActuallyActive;
              const isLocked = soundItem.premium && !pro;
              const isFirstSound =
                isActuallyActive && soundItem.id === firstSoundId;
              const cannotUnselect =
                isFirstSound && isPlaying && activeSounds.size > 1;

              return (
                <View
                  key={soundItem.id}
                  style={[
                    mixerStyles.soundItem,
                    {
                      backgroundColor: isActive ? theme.card : theme.background,
                      borderColor: isActive ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <View style={mixerStyles.soundRow}>
                    <View
                      style={[
                        mixerStyles.soundIcon,
                        { backgroundColor: soundItem.color },
                      ]}
                    >
                      <Ionicons
                        name={soundItem.icon as any}
                        size={20}
                        color="white"
                      />
                    </View>
                    <View style={mixerStyles.soundInfo}>
                      <Text
                        style={[mixerStyles.soundName, { color: theme.text }]}
                      >
                        {soundItem.name}
                      </Text>
                      <Text
                        style={[
                          mixerStyles.soundDesc,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {soundItem.description}
                      </Text>
                    </View>
                    {isLocked ? (
                      <View
                        style={[
                          mixerStyles.proBadge,
                          {
                            backgroundColor:
                              themeMode === "light" ? "#9b8fa8" : "#8b5cf6",
                          },
                        ]}
                      >
                        <Text style={mixerStyles.proBadgeText}>PRO</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        onPress={() => handleFavoritePress(soundItem.id)}
                        style={mixerStyles.heartButton}
                      >
                        <Ionicons
                          name={
                            favorites?.has(soundItem.id)
                              ? "heart"
                              : "heart-outline"
                          }
                          size={24}
                          color={
                            favorites?.has(soundItem.id)
                              ? "#FF6B6B"
                              : theme.textSecondary
                          }
                        />
                      </TouchableOpacity>
                    )}
                    {cannotUnselect && (
                      <Ionicons
                        name="lock-closed"
                        size={16}
                        color={theme.textSecondary}
                        style={mixerStyles.lockIcon}
                      />
                    )}
                    <Switch
                      value={isActive}
                      onValueChange={() => handleToggleSound(soundItem)}
                      disabled={cannotUnselect}
                      trackColor={{ false: theme.border, true: theme.primary }}
                      thumbColor={isActive ? "white" : theme.textSecondary}
                    />
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
});

const mixerStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "#0006", justifyContent: "flex-end" },
  container: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    borderTopWidth: 1,
    maxHeight: "80%",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  title: { fontSize: 22, fontWeight: "700" },
  subtitle: { opacity: 0.7, marginBottom: 20 },
  doneButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    alignItems: "center",
    marginBottom: 12,
    borderRadius: 24,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
  },
  doneButtonText: { color: "white", fontWeight: "600" },
  soundItem: {
    marginBottom: 16,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  soundRow: { flexDirection: "row", alignItems: "center" },
  soundIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  soundInfo: { flex: 1 },
  soundName: { fontSize: 16, fontWeight: "600" },
  soundDesc: { fontSize: 12 },
  proBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginRight: 8,
  },
  proBadgeText: {
    color: "white",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  heartButton: { padding: 8, marginRight: 8 },
  lockIcon: { marginRight: 8, opacity: 0.6 },
});

/* ---------- Timer Modal ---------- */
const TIMER_OPTIONS = [
  { label: "No Timer", value: null },
  { label: "5 minutes", value: 5 },
  { label: "10 minutes", value: 10 },
  { label: "15 minutes", value: 15 },
  { label: "30 minutes", value: 30 },
  { label: "1 hour", value: 60 },
  { label: "3 hours", value: 180 },
  { label: "6 hours", value: 360 },
  { label: "8 hours", value: 480 },
];

const TimerModal = React.memo(function TimerModal({
  visible,
  onClose,
  onSetTimer,
  theme,
  currentTimer,
}: {
  visible: boolean;
  onClose: () => void;
  onSetTimer: (minutes: number | null) => void;
  theme: Theme;
  currentTimer: number | null;
}) {
  const handleSelectTimer = useCallback(
    (value: number | null) => {
      onSetTimer(value);
      onClose();
    },
    [onSetTimer, onClose],
  );

  const handleClose = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
  }, [onClose]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={timerStyles.overlay}>
        <View
          style={[
            timerStyles.container,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <TouchableOpacity
            onPress={handleClose}
            style={[timerStyles.doneButton, { backgroundColor: theme.primary }]}
          >
            <Ionicons name="checkmark" size={20} color="white" />
            <Text style={timerStyles.doneButtonText}>Done</Text>
          </TouchableOpacity>

          <View style={timerStyles.header}>
            <Text style={[timerStyles.title, { color: theme.text }]}>
              Sleep Timer
            </Text>
          </View>
          <Text style={[timerStyles.subtitle, { color: theme.textSecondary }]}>
            Set how long the sound should play
          </Text>

          <ScrollView showsVerticalScrollIndicator={false}>
            {TIMER_OPTIONS.map((option, index) => {
              const isSelected = currentTimer === option.value;
              return (
                <TouchableOpacity
                  key={index}
                  onPress={() => handleSelectTimer(option.value)}
                  style={[
                    timerStyles.option,
                    {
                      backgroundColor: isSelected
                        ? theme.primary + "20"
                        : theme.card,
                      borderWidth: isSelected ? 2 : 1,
                      borderColor: isSelected ? theme.primary : theme.border,
                    },
                  ]}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={option.value === null ? "close-circle" : "timer"}
                    size={24}
                    color={isSelected ? theme.primary : theme.textSecondary}
                  />
                  <Text
                    style={[
                      timerStyles.optionText,
                      {
                        color: theme.text,
                        fontWeight: isSelected ? "600" : "400",
                      },
                    ]}
                  >
                    {option.label}
                  </Text>
                  {isSelected && (
                    <Ionicons
                      name="checkmark-circle"
                      size={24}
                      color={theme.primary}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
});

const timerStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "#0006", justifyContent: "flex-end" },
  container: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    borderTopWidth: 1,
    maxHeight: "70%",
  },
  doneButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    alignItems: "center",
    marginBottom: 12,
    borderRadius: 24,
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  doneButtonText: { color: "white", fontWeight: "600" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  title: { fontSize: 22, fontWeight: "700" },
  subtitle: { opacity: 0.7, marginBottom: 20 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  optionText: { fontSize: 16, marginLeft: 12, flex: 1 },
});

/* ================== EMPTY STATE ================== */
const EmptyPlayerState = React.memo(function EmptyPlayerState({
  theme,
}: {
  theme: Theme;
}) {
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.1,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [pulseAnim]);

  return (
    <View style={emptyStyles.container}>
      <Animated.View
        style={[emptyStyles.iconWrapper, { transform: [{ scale: pulseAnim }] }]}
      >
        <View
          style={[
            emptyStyles.iconCircle,
            { backgroundColor: theme.primary + "20" },
          ]}
        >
          <Ionicons name="musical-notes" size={48} color={theme.primary} />
        </View>
      </Animated.View>
      <Text style={[emptyStyles.title, { color: theme.text }]}>
        No Sounds Playing
      </Text>
      <Text style={[emptyStyles.subtitle, { color: theme.textSecondary }]}>
        Tap on any sound below to start your relaxing experience
      </Text>
    </View>
  );
});

const emptyStyles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  iconWrapper: { marginBottom: 24 },
  iconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    marginBottom: 12,
    textAlign: "center",
  },
  subtitle: { fontSize: 16, textAlign: "center", lineHeight: 24 },
});

/* ================== CATEGORY TAB ================== */
/* ================== CATEGORY TAB ================== */
const CategoryTab = React.memo(function CategoryTab({
  category,
  isSelected,
  theme,
  themeMode,
  customColor,
  onPress,
}: {
  category: string;
  isSelected: boolean;
  theme: Theme;
  themeMode?: string;
  customColor?: string;
  onPress: () => void;
}) {
  const backgroundColor = isSelected
    ? customColor || (themeMode === "light" ? "#F2B84B" : theme.primary)
    : theme.surface;

  const textColor = isSelected ? getContrastText(backgroundColor) : theme.text;

  return (
    <TouchableOpacity
      style={[
        categoryStyles.tab,
        { backgroundColor, borderColor: theme.border },
      ]}
      onPress={onPress}
      accessible={true}
      accessibilityLabel={category}
      accessibilityRole="tab"
      accessibilityState={{ selected: isSelected }}
    >
      <Text
        style={[
          categoryStyles.text,
          {
            color: textColor,
            fontWeight: isSelected ? "700" : "600",
          },
        ]}
      >
        {category}
      </Text>
    </TouchableOpacity>
  );
});

const categoryStyles = StyleSheet.create({
  tab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  text: { fontSize: 14, fontWeight: "600" },
});

/* ================== ANIMATED LIST ITEM ================== */
const AnimatedListItem = React.memo(function AnimatedListItem({
  children,
  delay,
  shouldAnimate,
}: {
  children: React.ReactNode;
  delay: number;
  shouldAnimate: boolean;
}) {
  const fadeAnim = useRef(new Animated.Value(shouldAnimate ? 0 : 1)).current;
  const translateXAnim = useRef(
    new Animated.Value(shouldAnimate ? 20 : 0),
  ).current;

  useEffect(() => {
    if (!shouldAnimate) return;

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        delay,
        useNativeDriver: true,
      }),
      Animated.timing(translateXAnim, {
        toValue: 0,
        duration: 500,
        delay,
        useNativeDriver: true,
      }),
    ]).start();
  }, [shouldAnimate, delay, fadeAnim, translateXAnim]);

  return (
    <Animated.View
      style={{
        opacity: fadeAnim,
        transform: [{ translateX: translateXAnim }],
      }}
    >
      {children}
    </Animated.View>
  );
});

/* ================== NETWORK & ANALYTICS ================== */
const checkNetworkConnectivity = async (): Promise<boolean> => {
  try {
    const state = await Network.getNetworkStateAsync();
    return state.isConnected === true && state.isInternetReachable === true;
  } catch {
    return false;
  }
};

const safeAnalytics = {
  trackSoundPlayed: (
    id: number,
    name: string,
    premium: boolean,
    mode: "single" | "mixer",
  ) => {
    try {
      Analytics.trackSoundPlayed(id, name, premium, mode);
    } catch {}
  },
  trackSoundPaused: () => {
    try {
      Analytics.trackSoundPaused();
    } catch {}
  },
  trackSoundResumed: () => {
    try {
      Analytics.trackSoundResumed();
    } catch {}
  },
  trackAllSoundsStopped: (count: number) => {
    try {
      Analytics.trackAllSoundsStopped(count);
    } catch {}
  },
  trackTimerSet: (minutes: number) => {
    try {
      Analytics.trackTimerSet(minutes);
    } catch {}
  },
  trackTimerCleared: () => {
    try {
      Analytics.trackTimerCleared();
    } catch {}
  },
  trackTimerCompleted: (minutes: number) => {
    try {
      Analytics.trackTimerCompleted(minutes);
    } catch {}
  },
  trackPaywallViewed: (source: string) => {
    try {
      Analytics.trackPaywallViewed(source as any);
    } catch {}
  },
  trackFavoriteAdded: (id: number, name: string, premium: boolean) => {
    try {
      Analytics.trackFavoriteAdded(id, name, premium);
    } catch {}
  },
  trackFavoriteRemoved: (id: number, name: string) => {
    try {
      Analytics.trackFavoriteRemoved(id, name);
    } catch {}
  },
  trackSoundDownloaded: (id: number, name: string) => {
    try {
      Analytics.trackSoundDownloaded(id, name);
    } catch {}
  },
  trackCategorySelected: (category: string, count: number) => {
    try {
      Analytics.trackCategorySelected(category, count);
    } catch {}
  },
  incrementUserProperty: (property: string, value: number) => {
    try {
      Analytics.incrementUserProperty(property, value);
    } catch {}
  },
};

/* ================== ANIMATED CONTROL BUTTON ================== */
const AnimatedControlButton = React.memo(function AnimatedControlButton({
  onPress,
  iconName,
  style = {},
  iconColor,
  size = 24,
  theme,
}: {
  onPress?: () => void;
  iconName: string;
  style?: any;
  iconColor?: string;
  size?: number;
  theme: Theme;
}) {
  const buttonScale = useRef(new Animated.Value(1)).current;

  const handlePress = useCallback(() => {
    if (!onPress) return;
    Animated.sequence([
      Animated.timing(buttonScale, {
        toValue: 0.9,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(buttonScale, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
    onPress();
  }, [onPress, buttonScale]);

  return (
    <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
      <TouchableOpacity
        style={[
          controlStyles.button,
          { backgroundColor: theme.primary },
          style,
        ]}
        onPress={handlePress}
        activeOpacity={0.8}
        disabled={!onPress}
      >
        <Ionicons
          name={iconName as any}
          size={size}
          color={iconColor || "white"}
        />
      </TouchableOpacity>
    </Animated.View>
  );
});

const controlStyles = StyleSheet.create({
  button: {
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 20,
    elevation: 5,
  },
});

/* ================== MAIN SCREEN ================== */
type ActiveSoundData = {
  id: number;
  sound: any;
  soundItem: any;
  volume: number;
  isMuted: boolean;
};

export default function SoundsScreen() {
  const { theme: baseTheme, themeMode } = useTheme();
  const { backgroundPlayEnabled } = useBackgroundPlay();
  const {
    isQuickPlaying,
    favoriteSoundId,
    setIsMainPlaying,
    setStopMainSounds,
    stopQuickSounds,
  } = useQuickPlay();

  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const isTablet = screenWidth >= 768;
  const { textSize, highContrastMode } = useAccessibility();

  // Memoize theme to prevent unnecessary re-renders
  const theme = useMemo(
    () => (highContrastMode ? getHighContrastTheme(baseTheme) : baseTheme),
    [highContrastMode, baseTheme],
  ) as Theme;

  // Memoize scaled font sizes
  const scaledFontSizes = useMemo(() => {
    const multiplier =
      textSize === "small" ? 0.85 : textSize === "large" ? 1.15 : 1;
    return {
      name: Math.round(18 * multiplier),
      description: Math.round(14 * multiplier),
    };
  }, [textSize]);

  // State
  const [activeSounds, setActiveSounds] = useState<
    Map<number, ActiveSoundData>
  >(new Map());
  const [selectedCategory, setSelectedCategory] = useState<
    SoundCategory | "Favourites"
  >(SOUND_CATEGORIES.ALL);
  const [isPlaying, setIsPlaying] = useState(false);
  const [globalMuted, setGlobalMuted] = useState(false);
  const [loadingSounds, setLoadingSounds] = useState<Set<number>>(new Set());
  const [selectedSounds, setSelectedSounds] = useState<Set<number>>(new Set());
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [timerMinutes, setTimerMinutes] = useState<number | null>(null);
  const [timerSeconds, setTimerSeconds] = useState<number>(0);
  // Bumped whenever a timer is (re)set so the countdown restarts even when the
  // chosen duration is unchanged
  const [timerResetToken, setTimerResetToken] = useState(0);
  const [timerModalVisible, setTimerModalVisible] = useState(false);
  const [mixerModalVisible, setMixerModalVisible] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [favorites, setFavorites] = useState<Set<number>>(new Set());
  const [shouldAnimateList, setShouldAnimateList] = useState(false);

  // Refs
  const timerIntervalRef = useRef<any>(null);
  const timerRemainingMsRef = useRef(0);
  const timerEndsAtRef = useRef<number | null>(null);
  const playerSlide = useRef(new Animated.Value(300)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const activeSoundsRef = useRef(activeSounds);
  const isPlayingRef = useRef(false);
  // Latest play request; lets a newer tap supersede an in-flight load
  const playRequestRef = useRef({ token: 0, soundId: -1 });
  // Bumped by stop/pause/resume so in-flight async work can detect it is stale
  const playbackEpochRef = useRef(0);
  // Bumped only by stop, so a pause during loading doesn't discard the sound
  const stopEpochRef = useRef(0);
  const loadingSoundsRef = useRef<Set<number>>(new Set());
  const fadeTokensRef = useRef(new WeakMap<object, number>());
  const stallTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const resumeAllSoundsRef = useRef<() => Promise<void>>(async () => {});
  const listAnimationEnabledRef = useRef(true);

  // RevenueCat
  const { isPro: pro, isLoading: revenueCatLoading } = useRevenueCat();
  const { showNotification } = useNotification();

  // Snackbar state
  const [snackbars, setSnackbars] = useState<{ id: number; message: string }[]>(
    [],
  );
  const snackbarIdCounter = useRef(0);
  const snackbarAnimRefs = useRef<
    Map<number, { opacity: Animated.Value; translateY: Animated.Value }>
  >(new Map());

  // ==================== MEMOIZED CALLBACKS ====================

  // Modal handlers
  const openTimerModal = useCallback(() => setTimerModalVisible(true), []);
  const closeTimerModal = useCallback(() => setTimerModalVisible(false), []);
  const closeMixerModal = useCallback(() => setMixerModalVisible(false), []);
  const closePaywall = useCallback(() => setPaywallOpen(false), []);

  const openMixerModal = useCallback(() => {
    if (!pro) {
      setPaywallOpen(true);
    } else {
      setMixerModalVisible(true);
    }
  }, [pro]);

  const openPaywall = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setPaywallOpen(true);
  }, []);

  // Snackbar
  const showSnackbar = useCallback((message: string) => {
    const id = snackbarIdCounter.current++;
    const opacity = new Animated.Value(0);
    const translateY = new Animated.Value(0);

    snackbarAnimRefs.current.set(id, { opacity, translateY });

    setSnackbars((prev) => {
      prev.forEach((snackbar, index) => {
        const anim = snackbarAnimRefs.current.get(snackbar.id);
        if (anim) {
          Animated.timing(anim.translateY, {
            toValue: (index + 1) * 70,
            duration: 300,
            useNativeDriver: true,
          }).start();
        }
      });
      return [...prev, { id, message }];
    });

    Animated.sequence([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.delay(2500),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setSnackbars((prev) => {
        const filtered = prev.filter((s) => s.id !== id);
        snackbarAnimRefs.current.delete(id);
        filtered.forEach((snackbar, index) => {
          const anim = snackbarAnimRefs.current.get(snackbar.id);
          if (anim) {
            Animated.timing(anim.translateY, {
              toValue: index * 70,
              duration: 300,
              useNativeDriver: true,
            }).start();
          }
        });
        return filtered;
      });
    });
  }, []);

  // Audio session configuration
  const configureAudioSession = useCallback(async () => {
    try {
      if (Audio?.setAudioModeAsync) {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          staysActiveInBackground: backgroundPlayEnabled && !isWeb,
          playsInSilentModeIOS: true,
          shouldDuckAndroid: true,
          playThroughEarpieceAndroid: false,
          interruptionModeIOS: InterruptionModeIOS.DuckOthers,
          interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
        });
      }
    } catch (error) {
      console.error("Error configuring audio session:", error);
    }
  }, [backgroundPlayEnabled]);

  // State helpers that keep refs in sync immediately, so async handlers never
  // read a value that React hasn't re-rendered yet
  const updateActiveSounds = useCallback(
    (next: Map<number, ActiveSoundData>) => {
      activeSoundsRef.current = next;
      setActiveSounds(next);
    },
    [],
  );

  const updatePlaying = useCallback((playing: boolean) => {
    isPlayingRef.current = playing;
    setIsPlaying(playing);
  }, []);

  const updateLoading = useCallback((soundId: number, loading: boolean) => {
    if (loading) {
      loadingSoundsRef.current.add(soundId);
    } else {
      loadingSoundsRef.current.delete(soundId);
    }
    setLoadingSounds((prev) => {
      if (prev.has(soundId) === loading) return prev;
      const next = new Set(prev);
      if (loading) {
        next.add(soundId);
      } else {
        next.delete(soundId);
      }
      return next;
    });
  }, []);

  const clearTimerState = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    timerEndsAtRef.current = null;
    timerRemainingMsRef.current = 0;
    setTimerMinutes(null);
    setTimerSeconds(0);
  }, []);

  const clearStallTimer = useCallback((soundId: number) => {
    const timer = stallTimersRef.current.get(soundId);
    if (timer) {
      clearTimeout(timer);
      stallTimersRef.current.delete(soundId);
    }
  }, []);

  // Fade functions. A new fade on the same sound cancels the previous one, and
  // the returned promise resolves when the fade finishes or is cancelled.
  const fadeSound = useCallback(
    (sound: any, from: number, to: number, duration: number): Promise<void> =>
      new Promise((resolve) => {
        if (!sound) {
          resolve();
          return;
        }
        const tokens = fadeTokensRef.current;
        const token = (tokens.get(sound) ?? 0) + 1;
        tokens.set(sound, token);

        const steps = 30;
        const stepDuration = duration / steps;
        let currentStep = 0;

        const tick = () => {
          if (tokens.get(sound) !== token) {
            resolve();
            return;
          }
          if (currentStep >= steps) {
            sound.setVolumeAsync(to).catch(() => {});
            resolve();
            return;
          }
          const progress = currentStep / steps;
          sound.setVolumeAsync(from + (to - from) * progress).catch(() => {});
          currentStep++;
          setTimeout(tick, stepDuration);
        };
        tick();
      }),
    [],
  );

  const cancelFade = useCallback((sound: any) => {
    if (!sound) return;
    const tokens = fadeTokensRef.current;
    tokens.set(sound, (tokens.get(sound) ?? 0) + 1);
  }, []);

  const fadeInSound = useCallback(
    (sound: any, targetVolume: number, duration: number = 1500) =>
      fadeSound(sound, 0, targetVolume, duration),
    [fadeSound],
  );

  const fadeOutSound = useCallback(
    (sound: any, startVolume: number, duration: number = 1500) =>
      fadeSound(sound, startVolume, 0, duration),
    [fadeSound],
  );

  const unloadSound = useCallback(
    async (sound: any) => {
      if (!sound) return;
      cancelFade(sound);
      try {
        sound.setOnPlaybackStatusUpdate(null);
      } catch {}
      await sound.stopAsync().catch(() => {});
      await sound.unloadAsync().catch(() => {});
    },
    [cancelFade],
  );

  // Retry helper
  const retryAudioOperation = useCallback(
    async <T,>(
      operation: () => Promise<T>,
      operationName: string,
      maxRetries: number = 3,
      delayMs: number = 500,
    ): Promise<T | null> => {
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          return await operation();
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
        } catch (error) {
          if (attempt < maxRetries) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
        }
      }
      return null;
    },
    [],
  );

  // Cleanup sounds
  const cleanupExistingSounds = useCallback(async (): Promise<void> => {
    const existing = Array.from(activeSoundsRef.current.values());
    if (existing.length === 0) return;

    existing.forEach((data) => clearStallTimer(data.id));
    await Promise.all(existing.map((data) => unloadSound(data?.sound)));

    try {
      await hidePlayingNotification();
    } catch {}
  }, [clearStallTimer, unloadSound]);

  // Keeps UI state honest when the OS stops audio behind our back (calls,
  // audio focus loss) or a sound errors out
  const handleSoundStatus = useCallback(
    (soundId: number, status: any) => {
      const data = activeSoundsRef.current.get(soundId);
      // Ignore sounds that aren't committed yet or were already removed
      if (!data) return;

      if (!status.isLoaded) {
        if (!status.error) return;
        clearStallTimer(soundId);
        unloadSound(data.sound);
        const next = new Map(activeSoundsRef.current);
        next.delete(soundId);
        updateActiveSounds(next);
        showSnackbar(`${data.soundItem.name} stopped unexpectedly`);
        if (next.size === 0) {
          updatePlaying(false);
          clearTimerState();
          hidePlayingNotification().catch(() => {});
        }
        return;
      }

      if (status.isPlaying || status.isBuffering || !isPlayingRef.current) {
        clearStallTimer(soundId);
        return;
      }
      if (stallTimersRef.current.has(soundId)) return;

      // Debounce: status flips briefly during normal start/seek
      const timer = setTimeout(async () => {
        stallTimersRef.current.delete(soundId);
        if (!isPlayingRef.current) return;
        const current = activeSoundsRef.current.get(soundId);
        if (!current) return;
        try {
          const latest = await current.sound.getStatusAsync();
          if (
            latest.isLoaded &&
            !latest.isPlaying &&
            !latest.isBuffering &&
            isPlayingRef.current
          ) {
            playbackEpochRef.current++;
            updatePlaying(false);
            activeSoundsRef.current.forEach((d) => {
              d.sound.pauseAsync().catch(() => {});
            });
            showPlayingNotification(current.soundItem.name, true).catch(
              () => {},
            );
          }
        } catch {}
      }, 1500);
      stallTimersRef.current.set(soundId, timer);
    },
    [
      clearStallTimer,
      unloadSound,
      updateActiveSounds,
      updatePlaying,
      clearTimerState,
      showSnackbar,
    ],
  );

  // Load new sound
  const loadNewSound = useCallback(
    async (soundItem: any) => {
      let source: any;
      try {
        // Don't auto-download during initial load - it can interfere with streaming playback
        // Downloads will happen explicitly via the download button
        const sourcePromise = soundCache.getSource(soundItem, false, false);
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Timeout")), 5000),
        );
        source = await Promise.race([sourcePromise, timeoutPromise]);
        console.log(`📦 Got source for ${soundItem.name}:`, source);
      } catch (err) {
        console.error(`🔴 Failed to get source for ${soundItem.name}:`, err);
        throw new Error(`Cannot load ${soundItem.name}`);
      }

      // Reconfigure audio session before creating sound (fixes stale session after idle)
      await configureAudioSession();

      // Create sound with timeout to prevent infinite hang when audio system is stalled
      console.log(`🎵 Creating audio for ${soundItem.name}...`);

      // Use SimpleExoPlayer for streaming (better buffering), MediaPlayer for local
      const isStreaming =
        !soundItem.isLocal && !soundCache.isDownloaded(soundItem.id);

      const createSoundPromise = Audio.Sound.createAsync(
        source,
        {
          isLooping: true,
          volume: 0,
          shouldPlay: false,
          progressUpdateIntervalMillis: 1000,
          // SimpleExoPlayer handles streaming better, MediaPlayer for local files
          androidImplementation: isStreaming
            ? "SimpleExoPlayer"
            : "MediaPlayer",
        },
        undefined,
        false,
      );

      let timedOut = false;
      const createSoundTimeout = new Promise<never>((_, reject) =>
        setTimeout(() => {
          timedOut = true;
          reject(
            new Error("Audio creation timeout - audio system may be stalled"),
          );
        }, 10000),
      );
      // If creation finishes after the timeout, nobody owns the sound, so unload it
      createSoundPromise
        .then((result) => {
          if (timedOut) result.sound.unloadAsync().catch(() => {});
        })
        .catch(() => {});

      let newSound;
      try {
        const result = await Promise.race([
          createSoundPromise,
          createSoundTimeout,
        ]);
        newSound = result.sound;
        console.log(`✅ Audio created for ${soundItem.name}`);
      } catch (err) {
        console.error(`🔴 Audio creation failed for ${soundItem.name}:`, err);
        throw err;
      }

      newSound.setOnPlaybackStatusUpdate((status: any) =>
        handleSoundStatus(soundItem.id, status),
      );

      return {
        sound: newSound,
        soundItem,
        volume: 0.5,
        isMuted: globalMuted,
        id: soundItem.id,
      } as ActiveSoundData;
    },
    [globalMuted, configureAudioSession, handleSoundStatus],
  );

  // ==================== SOUND CARD HANDLERS (MEMOIZED) ====================

  // Used when playback can't continue and nothing is left to control
  const resetPlayback = useCallback(() => {
    activeSoundsRef.current.forEach((data) => clearStallTimer(data.id));
    updateActiveSounds(new Map());
    updatePlaying(false);
    clearTimerState();
    hidePlayingNotification().catch(() => {});
  }, [clearStallTimer, updateActiveSounds, updatePlaying, clearTimerState]);

  const handlePlaySound = useCallback(
    async (soundItem: SoundItem) => {
      if (soundItem.premium && !pro) {
        safeAnalytics.trackPaywallViewed("premium_sound");
        setPaywallOpen(true);
        return;
      }

      // Tapping the sound that is already selected must not reload it
      const current = activeSoundsRef.current;
      if (current.size === 1 && current.has(soundItem.id)) {
        if (!isPlayingRef.current) {
          await resumeAllSoundsRef.current();
        }
        return;
      }

      // Ignore repeat taps while this exact sound is still loading
      if (
        playRequestRef.current.soundId === soundItem.id &&
        loadingSoundsRef.current.has(soundItem.id)
      ) {
        return;
      }

      safeAnalytics.trackSoundPlayed(
        soundItem.id,
        soundItem.name,
        soundItem.premium,
        "single",
      );

      const token = playRequestRef.current.token + 1;
      playRequestRef.current = { token, soundId: soundItem.id };
      const stopEpoch = stopEpochRef.current;
      // A newer tap or a stop while loading makes this request stale
      const isStale = () =>
        playRequestRef.current.token !== token ||
        stopEpoch !== stopEpochRef.current;

      updateLoading(soundItem.id, true);

      try {
        // Quick play shares the audio session; don't let both play at once
        await stopQuickSounds().catch(() => {});

        const [, loadResult] = await Promise.allSettled([
          cleanupExistingSounds(),
          loadNewSound(soundItem),
        ]);
        if (loadResult.status === "rejected") {
          throw loadResult.reason;
        }
        const soundData = loadResult.value;

        if (isStale()) {
          await unloadSound(soundData.sound);
          return;
        }

        const playSuccess = await retryAudioOperation(
          () => soundData.sound.playAsync(),
          "Play",
          3,
          500,
        );

        if (isStale()) {
          await unloadSound(soundData.sound);
          return;
        }

        if (!playSuccess) {
          await unloadSound(soundData.sound);
          // The previous sounds were already unloaded to make room
          resetPlayback();
          showSnackbar(`Failed to play ${soundItem.name}`);
          return;
        }

        playbackEpochRef.current++;
        fadeInSound(
          soundData.sound,
          soundData.isMuted ? 0 : soundData.volume,
          500,
        );

        const newActiveSounds = new Map<number, ActiveSoundData>();
        newActiveSounds.set(soundItem.id, soundData);

        updateActiveSounds(newActiveSounds);
        updatePlaying(true);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setSelectedSounds(new Set());

        showPlayingNotification(soundItem.name, false).catch(() => {});

        // Auto-cache remote sounds for offline use after successful playback
        // Skip local sounds (isLocal: true) as they're already bundled with the app
        // Respect the free-tier download limit
        if (!soundItem.isLocal && soundCache.canDownloadMore(pro)) {
          InteractionManager.runAfterInteractions(() => {
            setTimeout(() => {
              soundCache
                .initiateDownload(soundItem, pro)
                .then((success) => {
                  if (success) {
                    console.log(
                      `✅ Auto-cached ${soundItem.name} for offline use`,
                    );
                  }
                })
                .catch(() => {});
            }, 2000);
          });
        }
      } catch (error) {
        console.error("🔴 Playback error for sound:", soundItem.name, error);
        // The previous sounds were already unloaded to make room, so don't
        // leave the UI pointing at them
        if (!isStale()) {
          resetPlayback();
          showNotification("Playback Error", "Could not play sound.", "error");
        }
      } finally {
        // Keep the spinner if a newer request for the same sound owns it
        if (
          playRequestRef.current.token === token ||
          playRequestRef.current.soundId !== soundItem.id
        ) {
          updateLoading(soundItem.id, false);
        }
      }
    },
    [
      pro,
      stopQuickSounds,
      cleanupExistingSounds,
      loadNewSound,
      retryAudioOperation,
      fadeInSound,
      unloadSound,
      updateLoading,
      updateActiveSounds,
      updatePlaying,
      resetPlayback,
      showSnackbar,
      showNotification,
    ],
  );

  const handleToggleFavorite = useCallback(
    (soundId: number) => {
      const sound = WHITE_NOISE_SOUNDS.find((s) => s.id === soundId);
      const isPremium = sound?.premium || false;

      if (isPremium && !pro) {
        safeAnalytics.trackPaywallViewed("favorite");
        setPaywallOpen(true);
        return;
      }

      setFavorites((prev) => {
        const newFavorites = new Set(prev);
        if (newFavorites.has(soundId)) {
          newFavorites.delete(soundId);
          safeAnalytics.trackFavoriteRemoved(soundId, sound?.name || "Unknown");
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

          // Reset to all sounds if removing last favorite while viewing Favourites
          if (newFavorites.size === 0 && selectedCategory === "Favourites") {
            setSelectedCategory(SOUND_CATEGORIES.ALL);
          }
        } else {
          newFavorites.add(soundId);
          safeAnalytics.trackFavoriteAdded(
            soundId,
            sound?.name || "Unknown",
            isPremium,
          );
          safeAnalytics.incrementUserProperty("total_favorites_added", 1);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }

        // Save to storage
        Storage.setItem(
          FAVORITES_KEY,
          JSON.stringify(Array.from(newFavorites)),
        );

        return newFavorites;
      });
    },
    [pro, selectedCategory],
  );

  // ==================== PLAYBACK CONTROLS ====================

  const pauseAllSounds = useCallback(async () => {
    const sounds = Array.from(activeSoundsRef.current.values());
    if (sounds.length === 0) return;

    const epoch = ++playbackEpochRef.current;
    // Flip state first so the UI responds immediately and stall detection
    // doesn't mistake our own pause for an interruption
    updatePlaying(false);
    safeAnalytics.trackSoundPaused();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (sounds[0]?.soundItem?.name) {
      showPlayingNotification(sounds[0].soundItem.name, true).catch(() => {});
    }

    await Promise.all(
      sounds.map((data) => fadeOutSound(data.sound, data.volume, 1000)),
    );

    // A resume or stop during the fade supersedes this pause
    if (epoch !== playbackEpochRef.current) return;

    await Promise.all(
      sounds.map((data) => data.sound.pauseAsync().catch(() => {})),
    );
  }, [fadeOutSound, updatePlaying]);

  const resumeAllSounds = useCallback(async () => {
    const sounds = Array.from(activeSoundsRef.current.values());
    if (sounds.length === 0) return;

    const epoch = ++playbackEpochRef.current;

    // The session can go stale after an interruption or long idle
    await configureAudioSession();

    const results = await Promise.all(
      sounds.map(async (data) => {
        cancelFade(data.sound);
        await data.sound.setVolumeAsync(0).catch(() => {});
        const played = await retryAudioOperation(
          () => data.sound.playAsync(),
          "Resume",
          3,
          300,
        );
        return !!played;
      }),
    );

    // A pause or stop while resuming supersedes this resume
    if (epoch !== playbackEpochRef.current) return;

    if (!results.some(Boolean)) {
      showSnackbar("Couldn't resume playback");
      return;
    }

    sounds.forEach((data, index) => {
      if (results[index]) {
        fadeInSound(data.sound, data.isMuted ? 0 : data.volume, 1000);
      }
    });
    updatePlaying(true);
    safeAnalytics.trackSoundResumed();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (sounds[0]?.soundItem?.name) {
      showPlayingNotification(sounds[0].soundItem.name, false).catch(() => {});
    }
  }, [
    configureAudioSession,
    cancelFade,
    retryAudioOperation,
    fadeInSound,
    showSnackbar,
    updatePlaying,
  ]);

  useEffect(() => {
    resumeAllSoundsRef.current = resumeAllSounds;
  }, [resumeAllSounds]);

  const stopAllSounds = useCallback(async () => {
    const sounds = Array.from(activeSoundsRef.current.values());
    const soundCount = sounds.length;

    // Invalidate any in-flight load, fade or pause/resume
    stopEpochRef.current++;
    playbackEpochRef.current++;
    playRequestRef.current = {
      token: playRequestRef.current.token + 1,
      soundId: -1,
    };

    clearTimerState();
    stallTimersRef.current.forEach((timer) => clearTimeout(timer));
    stallTimersRef.current.clear();
    loadingSoundsRef.current.clear();
    setLoadingSounds(new Set());

    // Update the UI first, then tear down the players
    updateActiveSounds(new Map());
    updatePlaying(false);
    setGlobalMuted(false);
    if (soundCount > 0) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    await Promise.all(sounds.map((data) => unloadSound(data?.sound)));

    if (soundCount > 0) {
      safeAnalytics.trackAllSoundsStopped(soundCount);
    }

    hidePlayingNotification().catch(() => {});
  }, [clearTimerState, updateActiveSounds, updatePlaying, unloadSound]);

  // Gentle stop for the sleep timer so audio doesn't cut out abruptly
  const fadeOutAndStop = useCallback(async () => {
    const sounds = Array.from(activeSoundsRef.current.values());
    if (sounds.length === 0) return;

    const epoch = ++playbackEpochRef.current;
    clearTimerState();

    await Promise.all(
      sounds.map((data) => fadeOutSound(data.sound, data.volume, 4000)),
    );

    // The user acted during the fade (pause/resume/new sound/stop)
    if (epoch !== playbackEpochRef.current) return;

    await stopAllSounds();
  }, [clearTimerState, fadeOutSound, stopAllSounds]);

  const toggleSoundInMixer = useCallback(
    async (soundItem: any) => {
      const current = activeSoundsRef.current;

      if (current.has(soundItem.id)) {
        const data = current.get(soundItem.id);
        clearStallTimer(soundItem.id);

        const next = new Map(current);
        next.delete(soundItem.id);
        updateActiveSounds(next);

        if (next.size === 0) {
          updatePlaying(false);
          clearTimerState();
          hidePlayingNotification().catch(() => {});
        } else {
          // Keep the notification pointing at a sound that is still active
          const firstName = Array.from(next.values())[0]?.soundItem?.name;
          if (firstName) {
            showPlayingNotification(firstName, !isPlayingRef.current).catch(
              () => {},
            );
          }
        }

        await unloadSound(data?.sound);
        return;
      }

      if (soundItem.premium && !pro) {
        safeAnalytics.trackPaywallViewed("premium_sound");
        setPaywallOpen(true);
        return;
      }

      if (current.size >= 3) {
        showSnackbar("Maximum 3 sounds can be mixed together");
        return;
      }

      if (loadingSoundsRef.current.has(soundItem.id)) return;

      const stopEpoch = stopEpochRef.current;
      const isStale = () => stopEpoch !== stopEpochRef.current;
      updateLoading(soundItem.id, true);

      try {
        if (current.size === 0) {
          await stopQuickSounds().catch(() => {});
        }

        const soundData = await loadNewSound(soundItem);

        if (isStale() || activeSoundsRef.current.size >= 3) {
          await unloadSound(soundData.sound);
          if (!isStale()) {
            showSnackbar("Maximum 3 sounds can be mixed together");
          }
          return;
        }

        // Join playback if it is running, or start it if the mixer is empty.
        // While paused the new sound stays paused with the others.
        const shouldPlay =
          isPlayingRef.current || activeSoundsRef.current.size === 0;

        if (shouldPlay) {
          const playSuccess = await retryAudioOperation(
            () => soundData.sound.playAsync(),
            "Mixer play",
            3,
            500,
          );

          if (isStale()) {
            await unloadSound(soundData.sound);
            return;
          }

          if (!playSuccess) {
            await unloadSound(soundData.sound);
            showNotification(
              "Playback Error",
              "Could not load sound.",
              "error",
            );
            return;
          }

          // Sounds are created silent, so fade in or it would never be heard
          fadeInSound(
            soundData.sound,
            soundData.isMuted ? 0 : soundData.volume,
            500,
          );
        }

        const next = new Map(activeSoundsRef.current);
        next.set(soundItem.id, soundData);
        updateActiveSounds(next);

        if (shouldPlay && !isPlayingRef.current) {
          playbackEpochRef.current++;
          updatePlaying(true);
          showPlayingNotification(soundItem.name, false).catch(() => {});
        }
      } catch {
        showNotification("Playback Error", "Could not load sound.", "error");
      } finally {
        updateLoading(soundItem.id, false);
      }
    },
    [
      pro,
      loadNewSound,
      retryAudioOperation,
      fadeInSound,
      unloadSound,
      stopQuickSounds,
      clearStallTimer,
      clearTimerState,
      updateActiveSounds,
      updatePlaying,
      updateLoading,
      showSnackbar,
      showNotification,
    ],
  );

  const handleSetTimer = useCallback(
    (minutes: number | null) => {
      if (minutes === null) {
        safeAnalytics.trackTimerCleared();
        clearTimerState();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        return;
      }

      safeAnalytics.trackTimerSet(minutes);
      timerRemainingMsRef.current = minutes * 60 * 1000;
      timerEndsAtRef.current = null;
      setTimerMinutes(minutes);
      setTimerSeconds(minutes * 60);
      setTimerResetToken((token) => token + 1);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    },
    [clearTimerState],
  );

  // Category selection
  const handleSelectCategory = useCallback(
    (category: SoundCategory | "Favourites") => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setSelectedCategory(category);
    },
    [],
  );

  // Format time
  const formatTime = useCallback((seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    }
    return `${minutes}:${secs.toString().padStart(2, "0")}`;
  }, []);

  // ==================== EFFECTS ====================

  // Initialize sound cache and notifications once
  useEffect(() => {
    const initServices = async () => {
      try {
        await soundCache.initialize();
        setupAudioNotifications();
      } catch {}
    };
    initServices();
  }, []);

  // (Re)configure the audio session when background play changes
  useEffect(() => {
    configureAudioSession();
  }, [configureAudioSession]);

  // Load favorites
  useEffect(() => {
    const loadFavorites = async () => {
      try {
        const stored = await Storage.getItem(FAVORITES_KEY);
        if (stored) {
          const ids = JSON.parse(stored);
          if (Array.isArray(ids)) {
            setFavorites(new Set(ids));
          }
        }
      } catch {}
      setTimeout(() => {
        setIsInitialLoad(false);
        // Trigger animations on initial load after favorites load
        setShouldAnimateList(true);
        listAnimationEnabledRef.current = true;
      }, 800);
    };
    loadFavorites();
  }, []);

  // Reset animation flag after initial load animations complete
  useEffect(() => {
    if (!isInitialLoad) {
      const timer = setTimeout(() => {
        listAnimationEnabledRef.current = false;
        setShouldAnimateList(false);
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [isInitialLoad]);

  // Reload favorites on focus and trigger list animations
  useFocusEffect(
    useCallback(() => {
      // Only animate on tab focus if not the initial load
      if (!isInitialLoad) {
        setShouldAnimateList(true);
        listAnimationEnabledRef.current = true;
      }

      const loadFavorites = async () => {
        try {
          const stored = await Storage.getItem(FAVORITES_KEY);
          if (stored) {
            const ids = JSON.parse(stored);
            if (Array.isArray(ids)) {
              setFavorites(new Set(ids));
            }
          }
        } catch {}
      };
      loadFavorites();

      // Reset animation flag after animations complete (tab focus)
      if (!isInitialLoad) {
        const timer = setTimeout(() => {
          listAnimationEnabledRef.current = false;
          setShouldAnimateList(false);
        }, 2000);
        return () => clearTimeout(timer);
      }
    }, [isInitialLoad]),
  );

  // Timer effect. Counts down against a wall-clock end time so throttled or
  // delayed JS timers can't stretch the countdown, and keeps the remaining
  // time across pause/resume.
  useEffect(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    if (timerMinutes === null || !isPlaying) return;

    const endsAt = Date.now() + timerRemainingMsRef.current;
    timerEndsAtRef.current = endsAt;

    const tick = () => {
      // A newer timer replaced this one
      if (timerEndsAtRef.current !== endsAt) return;

      const remaining = Math.max(0, endsAt - Date.now());
      timerRemainingMsRef.current = remaining;
      setTimerSeconds(Math.ceil(remaining / 1000));

      if (remaining <= 0) {
        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
        timerEndsAtRef.current = null;
        safeAnalytics.trackTimerCompleted(timerMinutes);
        fadeOutAndStop();
      }
    };
    timerIntervalRef.current = setInterval(tick, 1000);

    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      if (timerEndsAtRef.current === endsAt) {
        timerRemainingMsRef.current = Math.max(0, endsAt - Date.now());
        timerEndsAtRef.current = null;
      }
    };
  }, [timerMinutes, isPlaying, timerResetToken, fadeOutAndStop]);

  // Sync playing state
  useEffect(() => {
    setIsMainPlaying(isPlaying);
  }, [isPlaying, setIsMainPlaying]);

  // Register stop callback
  const stopAllSoundsRef = useRef(stopAllSounds);
  useEffect(() => {
    stopAllSoundsRef.current = stopAllSounds;
  }, [stopAllSounds]);
  useEffect(() => {
    setStopMainSounds(async () => await stopAllSoundsRef.current());
    return () => {
      setStopMainSounds(null);
    };
  }, [setStopMainSounds]);

  // Player slide animation
  useEffect(() => {
    if (activeSounds.size > 0 || selectedSounds.size > 0) {
      Animated.parallel([
        Animated.spring(playerSlide, {
          toValue: 0,
          tension: 50,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 1,
          duration: 300,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(playerSlide, {
          toValue: 300,
          duration: 300,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: 300,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [activeSounds.size, selectedSounds.size, playerSlide, overlayOpacity]);

  // Pan responder for swipe-down to close
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () =>
        activeSounds.size > 0 || selectedSounds.size > 0,
      onMoveShouldSetPanResponder: (_, { dy }) => Math.abs(dy) > 10,
      onPanResponderMove: (_, { dy }) => {
        // Allow swiping down (positive dy)
        if (dy > 0) {
          playerSlide.setValue(Math.min(dy, 300));
        }
      },
      onPanResponderRelease: (_, { dy, vy }) => {
        // If swiped down more than 80px or velocity > 1.5, close the player
        if (dy > 80 || vy > 1.5) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          stopAllSounds();
          Animated.timing(playerSlide, {
            toValue: 300,
            duration: 200,
            easing: Easing.in(Easing.ease),
            useNativeDriver: true,
          }).start();
        } else {
          // Snap back to open
          Animated.spring(playerSlide, {
            toValue: 0,
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }).start();
        }
      },
    }),
  ).current;

  // Clear selected when active changes
  useEffect(() => {
    if (activeSounds.size > 0) {
      setSelectedSounds(new Set());
    }
  }, [activeSounds.size]);

  // App state changes
  const pauseAllSoundsRef = useRef(pauseAllSounds);
  useEffect(() => {
    pauseAllSoundsRef.current = pauseAllSounds;
  }, [pauseAllSounds]);

  // Track previous app state to detect foreground transitions
  const appStateRef = useRef(AppState.currentState);
  const configureAudioSessionRef = useRef(configureAudioSession);

  useEffect(() => {
    configureAudioSessionRef.current = configureAudioSession;
  }, [configureAudioSession]);

  useEffect(() => {
    const handleAppStateChange = async (
      nextAppState: typeof AppState.currentState,
    ) => {
      const previousState = appStateRef.current;
      appStateRef.current = nextAppState;

      // When app becomes active after being inactive/background, reconfigure audio session
      // This fixes the "spinning forever" bug when audio system becomes stale after idle
      if (
        nextAppState === "active" &&
        (previousState === "background" || previousState === "inactive")
      ) {
        try {
          await configureAudioSessionRef.current();
        } catch {}
      }

      // Pause sounds when going to background (if background play disabled).
      // "inactive" is excluded: on iOS it also fires for permission dialogs,
      // Control Center and the app switcher while the app is still visible.
      if (
        nextAppState === "background" &&
        !backgroundPlayEnabled &&
        activeSoundsRef.current.size > 0
      ) {
        pauseAllSoundsRef.current();
      }
    };
    const subscription = AppState.addEventListener(
      "change",
      handleAppStateChange,
    );
    return () => subscription?.remove();
  }, [backgroundPlayEnabled]);

  // Notification listener
  const notificationPauseRef = useRef(pauseAllSounds);
  const notificationResumeRef = useRef(resumeAllSounds);
  useEffect(() => {
    notificationPauseRef.current = pauseAllSounds;
    notificationResumeRef.current = resumeAllSounds;
  }, [pauseAllSounds, resumeAllSounds]);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(
      async (response) => {
        const action = response.actionIdentifier;
        switch (action) {
          case NOTIFICATION_ACTIONS.PAUSE:
            await notificationPauseRef.current();
            break;
          case NOTIFICATION_ACTIONS.PLAY:
            await notificationResumeRef.current();
            break;
          case NOTIFICATION_ACTIONS.STOP:
            await stopAllSoundsRef.current();
            break;
        }
      },
    );
    return () => {
      subscription.remove();
    };
  }, []);

  // activeSoundsRef is updated synchronously via updateActiveSounds

  // Cleanup on unmount
  useEffect(() => {
    const stallTimers = stallTimersRef.current;
    return () => {
      stallTimers.forEach((timer) => clearTimeout(timer));
      stallTimers.clear();
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      activeSoundsRef.current.forEach((data) => {
        data.sound.setOnPlaybackStatusUpdate(null);
        data.sound.unloadAsync().catch(() => {});
      });
      hidePlayingNotification().catch(() => {});
    };
  }, []);

  // ==================== MEMOIZED DATA ====================

  const filteredSounds = useMemo(() => {
    return WHITE_NOISE_SOUNDS.filter((sound) => {
      if (selectedCategory === "Favourites") return favorites.has(sound.id);
      return (
        selectedCategory === SOUND_CATEGORIES.ALL ||
        sound.category === selectedCategory
      );
    });
  }, [selectedCategory, favorites]);

  const firstActiveSound = useMemo(() => {
    return activeSounds.size > 0 ? Array.from(activeSounds.values())[0] : null;
  }, [activeSounds]);

  const additionalSounds = useMemo(() => {
    return activeSounds.size > 1
      ? Array.from(activeSounds.values()).slice(1)
      : [];
  }, [activeSounds]);

  // ==================== RENDER ====================

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.background, paddingTop: insets.top },
      ]}
    >
      <StatusBar
        barStyle={themeMode === "dark" ? "light-content" : "dark-content"}
        backgroundColor={theme.background}
      />

      {/* Loading banner */}
      {revenueCatLoading && !pro && (
        <View style={styles.bannerContainer}>
          <ShimmerLoader width="100%" height={60} borderRadius={12} />
        </View>
      )}

      {/* Pro banner */}
      {!revenueCatLoading && !pro && (
        <TouchableOpacity
          onPress={openPaywall}
          activeOpacity={0.85}
          style={[
            styles.proBanner,
            {
              backgroundColor: themeMode === "light" ? "#FFFFFF" : theme.accent,
              borderColor:
                themeMode === "light" ? "#F2B84B" : theme.accentPressed,
              borderWidth: themeMode === "light" ? 2 : 1,
            },
          ]}
        >
          <View style={styles.proBannerLeft}>
            <Ionicons
              name="star"
              size={24}
              color={
                themeMode === "light"
                  ? "#F2B84B"
                  : getContrastText(theme.accent)
              }
              style={styles.proBannerIcon}
            />
            <View style={styles.proBannerContent}>
              <Text
                style={[
                  styles.proBannerTitle,
                  {
                    color:
                      themeMode === "light"
                        ? "#1C1A12"
                        : getContrastText(theme.accent),
                  },
                ]}
              >
                Go Pro
              </Text>
              <Text
                style={[
                  styles.proBannerSubtitle,
                  {
                    color:
                      (themeMode === "light"
                        ? "#6B6554"
                        : getContrastText(theme.accent)) + "80",
                  },
                ]}
              >
                All sounds, unlimited mixing
              </Text>
            </View>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={
              themeMode === "light" ? "#F2B84B" : getContrastText(theme.accent)
            }
          />
        </TouchableOpacity>
      )}

      {/* Category tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.categoryTabs}
        contentContainerStyle={styles.categoryTabsContent}
      >
        {favorites.size > 0 && (
          <CategoryTab
            category="Favourites"
            isSelected={selectedCategory === "Favourites"}
            theme={theme}
            themeMode={themeMode}
            onPress={() => handleSelectCategory("Favourites")}
          />
        )}
        {Object.values(SOUND_CATEGORIES).map((category) => (
          <CategoryTab
            key={category}
            category={category}
            isSelected={selectedCategory === category}
            theme={theme}
            themeMode={themeMode}
            onPress={() => handleSelectCategory(category)}
          />
        ))}
      </ScrollView>

      {/* Sound list */}
      <View style={styles.soundsList}>
        {isInitialLoad ? (
          <ScrollView showsVerticalScrollIndicator={false}>
            {isTablet ? (
              <>
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <SoundCardSkeleton />
                  </View>
                  <View style={{ flex: 1 }}>
                    <SoundCardSkeleton />
                  </View>
                </View>
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <SoundCardSkeleton />
                  </View>
                  <View style={{ flex: 1 }}>
                    <SoundCardSkeleton />
                  </View>
                </View>
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <SoundCardSkeleton />
                  </View>
                  <View style={{ flex: 1 }}>
                    <SoundCardSkeleton />
                  </View>
                </View>
              </>
            ) : (
              <>
                <SoundCardSkeleton />
                <SoundCardSkeleton />
                <SoundCardSkeleton />
                <SoundCardSkeleton />
                <SoundCardSkeleton />
                <SoundCardSkeleton />
              </>
            )}
            <View style={{ height: 100 }} />
          </ScrollView>
        ) : filteredSounds.length === 0 ? (
          <ScrollView showsVerticalScrollIndicator={false}>
            <EmptyPlayerState theme={theme} />
          </ScrollView>
        ) : (
          <FlashList
            data={filteredSounds}
            numColumns={isTablet ? 2 : 1}
            key={isTablet ? "tablet-2col" : "mobile-1col"}
            renderItem={({ item: soundItem, index }) => (
              <AnimatedListItem
                delay={Math.min(index * 50, 300)}
                shouldAnimate={shouldAnimateList}
              >
                <View
                  style={
                    isTablet
                      ? {
                          flex: 1,
                          marginLeft: index % 2 === 1 ? 6 : 0,
                          marginRight: index % 2 === 0 ? 6 : 0,
                        }
                      : undefined
                  }
                >
                  <SoundCard
                    soundItem={soundItem as SoundItem}
                    isActive={activeSounds.has(soundItem.id)}
                    isLoading={loadingSounds.has(soundItem.id)}
                    isFavorite={favorites.has(soundItem.id)}
                    isQuickPlayActive={
                      isQuickPlaying && favoriteSoundId === String(soundItem.id)
                    }
                    isPro={pro}
                    theme={theme}
                    themeMode={themeMode}
                    scaledNameSize={scaledFontSizes.name}
                    scaledDescSize={scaledFontSizes.description}
                    onPress={handlePlaySound}
                    onFavorite={handleToggleFavorite}
                  />
                </View>
              </AnimatedListItem>
            )}
            keyExtractor={(item) => String(item.id)}
            showsVerticalScrollIndicator={false}
            ListFooterComponent={<View style={{ height: 100 }} />}
          />
        )}
      </View>

      {/* Player controls */}
      {(activeSounds.size > 0 || selectedSounds.size > 0) && (
        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.playerControls,
            isTablet && styles.playerControlsTablet,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              transform: [{ translateY: playerSlide }],
            },
          ]}
        >
          {/* Drag handle indicator */}
          <View
            style={[styles.dragHandle, { backgroundColor: theme.border }]}
          />

          {timerMinutes !== null && (
            <View style={styles.timerDisplay}>
              <Ionicons
                name="timer-outline"
                size={14}
                color={themeMode === "light" ? "#F2B84B" : theme.primary}
              />
              <Text
                style={[
                  styles.timerText,
                  { color: themeMode === "light" ? "#F2B84B" : theme.primary },
                ]}
              >
                {formatTime(timerSeconds)}
              </Text>
            </View>
          )}

          <View style={styles.playerRow}>
            {(activeSounds.size > 0 || selectedSounds.size > 0) && (
              <View style={styles.soundInfoContainer}>
                <View
                  style={[
                    styles.soundIconCircle,
                    {
                      backgroundColor:
                        firstActiveSound?.soundItem?.color ||
                        WHITE_NOISE_SOUNDS.find(
                          (s) => s.id === Array.from(selectedSounds)[0],
                        )?.color,
                    },
                  ]}
                >
                  {activeSounds.size > 0 &&
                  !loadingSounds.has(firstActiveSound?.soundItem?.id) ? (
                    <Ionicons
                      name={
                        firstActiveSound?.soundItem?.icon || "musical-notes"
                      }
                      size={22}
                      color="white"
                    />
                  ) : selectedSounds.size > 0 ? (
                    <ActivityIndicator size="small" color="white" />
                  ) : (
                    <Ionicons name="musical-notes" size={22} color="white" />
                  )}
                </View>

                <View style={styles.soundNameContainer}>
                  <Text
                    numberOfLines={1}
                    style={[styles.soundNameText, { color: theme.text }]}
                  >
                    {firstActiveSound?.soundItem?.name ||
                      WHITE_NOISE_SOUNDS.find(
                        (s) => s.id === Array.from(selectedSounds)[0],
                      )?.name ||
                      "No sound"}
                  </Text>
                  {additionalSounds.length > 0 && (
                    <View style={styles.additionalSoundsRow}>
                      {additionalSounds.map((data) => (
                        <View
                          key={data.soundItem.id}
                          style={[
                            styles.additionalSoundBadge,
                            { backgroundColor: data.soundItem.color },
                          ]}
                        >
                          <Ionicons
                            name={data.soundItem.icon}
                            size={12}
                            color="white"
                          />
                          <Text
                            style={styles.additionalSoundText}
                            numberOfLines={1}
                          >
                            {data.soundItem.name}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                  {activeSounds.size === 0 && selectedSounds.size > 0 && (
                    <Text
                      style={[styles.loadingText, { color: theme.primary }]}
                    >
                      Loading...
                    </Text>
                  )}
                </View>
              </View>
            )}

            <View style={styles.controlsRow}>
              <AnimatedControlButton
                onPress={openMixerModal}
                iconName="options"
                size={20}
                theme={theme}
                style={{
                  backgroundColor:
                    activeSounds.size > 1 ? theme.primary : theme.card,
                  borderWidth: 1,
                  borderColor: theme.border,
                  width: 40,
                  height: 40,
                }}
                iconColor={activeSounds.size > 1 ? "white" : theme.text}
              />
              <AnimatedControlButton
                onPress={openTimerModal}
                iconName="timer"
                size={20}
                theme={theme}
                style={{
                  backgroundColor: timerMinutes ? theme.primary : theme.card,
                  borderWidth: 1,
                  borderColor: theme.border,
                  width: 40,
                  height: 40,
                }}
                iconColor={timerMinutes ? "white" : theme.text}
              />
              <AnimatedControlButton
                onPress={
                  selectedSounds.size > 0 && activeSounds.size === 0
                    ? undefined
                    : isPlaying
                      ? pauseAllSounds
                      : resumeAllSounds
                }
                iconName={
                  selectedSounds.size > 0 && activeSounds.size === 0
                    ? "hourglass"
                    : isPlaying
                      ? "pause"
                      : "play"
                }
                size={20}
                theme={theme}
                style={{
                  width: 40,
                  height: 40,
                  backgroundColor: theme.primary,
                  opacity:
                    selectedSounds.size > 0 && activeSounds.size === 0
                      ? 0.6
                      : 1,
                }}
                iconColor="white"
              />
              <AnimatedControlButton
                onPress={stopAllSounds}
                iconName="stop"
                size={20}
                theme={theme}
                style={{ backgroundColor: theme.error, width: 40, height: 40 }}
                iconColor="white"
              />
            </View>
          </View>
        </Animated.View>
      )}

      {/* Modals */}
      <MixerModal
        visible={mixerModalVisible}
        onClose={closeMixerModal}
        theme={theme}
        themeMode={themeMode}
        activeSounds={activeSounds}
        onToggleSound={toggleSoundInMixer}
        favorites={favorites}
        onToggleFavorite={handleToggleFavorite}
        pro={pro}
        isPlaying={isPlaying}
      />
      <TimerModal
        visible={timerModalVisible}
        onClose={closeTimerModal}
        onSetTimer={handleSetTimer}
        theme={theme}
        currentTimer={timerMinutes}
      />
      <PaywallModal visible={paywallOpen} onClose={closePaywall} />

      {/* Snackbars */}
      {snackbars.map((snackbar, index) => {
        const anim = snackbarAnimRefs.current.get(snackbar.id);
        return (
          <Animated.View
            key={snackbar.id}
            style={[
              styles.snackbar,
              {
                backgroundColor: theme.primary,
                opacity: anim?.opacity,
                zIndex: 9999 - index,
                transform: [
                  { translateY: anim?.translateY || new Animated.Value(0) },
                ],
              },
            ]}
          >
            <Text style={styles.snackbarText}>{snackbar.message}</Text>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  bannerContainer: {
    marginTop: tokens.spacing.md,
    marginHorizontal: tokens.spacing.lg,
  },
  proBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: tokens.spacing.lg,
    borderRadius: tokens.radius.button,
    marginTop: tokens.spacing.md,
    marginHorizontal: tokens.spacing.lg,
    borderWidth: 1,
  },
  proBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  proBannerIcon: {
    marginRight: tokens.spacing.md,
  },
  proBannerContent: {
    flex: 1,
  },
  proBannerTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 2,
  },
  proBannerSubtitle: {
    fontSize: 13,
    fontWeight: "400",
  },
  proBannerTouchable: { flexDirection: "row", alignItems: "center", flex: 1 },
  proBannerText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
    marginLeft: tokens.spacing.lg,
    flex: 1,
  },
  categoryTabs: {
    paddingTop: tokens.spacing.md,
    paddingBottom: tokens.spacing.sm,
    marginTop: tokens.spacing.lg,
    maxHeight: 60,
  },
  categoryTabsContent: {
    paddingHorizontal: tokens.spacing.lg,
    gap: tokens.spacing.sm,
    alignItems: "center",
  },
  soundsList: { flex: 1, padding: tokens.spacing.md },

  timerDisplay: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: tokens.spacing.sm,
    marginBottom: tokens.spacing.md,
  },
  timerText: { fontSize: 13, fontWeight: "600" },
  playerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing.md,
    justifyContent: "space-between",
  },
  soundInfoContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing.md,
  },
  soundIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  soundNameContainer: { flex: 1, minWidth: 0 },
  soundNameText: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: tokens.spacing.sm,
  },
  additionalSoundsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing.sm,
    marginTop: tokens.spacing.sm,
    flexWrap: "wrap",
  },
  playerControls: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: tokens.spacing.md,
    paddingTop: tokens.spacing.lg,
    paddingBottom: 80,
    borderTopWidth: 1,
    borderTopLeftRadius: tokens.radius.tile,
    borderTopRightRadius: tokens.radius.tile,
    elevation: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    zIndex: 2,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: tokens.spacing.md,
  },
  playerControlsTablet: {
    maxWidth: 600,
    alignSelf: "center",
    left: tokens.spacing.lg,
    right: tokens.spacing.lg,
    borderRadius: tokens.radius.tile,
    borderWidth: 1,
    bottom: 85,
    paddingBottom: tokens.spacing.md,
  },
  additionalSoundBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing.sm,
    paddingHorizontal: tokens.spacing.sm,
    paddingVertical: tokens.spacing.sm,
    borderRadius: tokens.radius.small,
  },
  additionalSoundText: { fontSize: 11, color: "white", fontWeight: "600" },
  loadingText: { fontSize: 12, fontWeight: "500" },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.spacing.sm,
    flexShrink: 0,
  },
  snackbar: {
    position: "absolute",
    top: 120,
    left: tokens.spacing.lg,
    right: tokens.spacing.lg,
    padding: tokens.spacing.lg,
    borderRadius: tokens.radius.button,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  snackbarText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: 0.3,
  },
});
