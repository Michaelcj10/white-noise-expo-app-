import { CustomSplash } from "@/components/CustomSplash";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { Ionicons } from "@expo/vector-icons";
import {
  Animated,
  AppState,
  Modal,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import "react-native-reanimated";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { AccessibilityProvider } from "../contexts/accessibility";
import { OnboardingProvider, useOnboarding } from "../contexts/onboarding";
import { ThemeProvider, useTheme } from "../contexts/themecontext";

import { MIXPANEL_TOKEN } from "@/constants/analytics";
import { BackgroundPlayProvider } from "@/contexts/backgroundplay";
import { NotificationProvider } from "@/contexts/notification";
import { QuickPlayProvider } from "@/contexts/quickplay";
import { RevenueCatProvider } from "@/contexts/revenuecat";
import { ScrollProvider } from "@/contexts/scroll";
import { ToastProvider } from "@/contexts/toast";
import { Analytics } from "@/utils/analytics";
import { tokens, getContrastText } from "@/theme/tokens";

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync().catch(() => {
  /* ignore errors */
});

// Move static data outside component to prevent recreation on every render
const ONBOARDING_SCREENS = [
  {
    title: "Find Your Sound",
    description: "Browse a curated collection of nature, ambient, urban and sleep sounds to find what helps you relax.",
    icon: "moon" as const,
    backgroundColor: "#2A2820",
  },
  {
    title: "Mix & Layer",
    description: "Blend multiple sounds together to create your perfect sleep ambiance. Adjust volumes individually.",
    icon: "layers" as const,
    backgroundColor: "#2A2820",
  },
  {
    title: "Sleep Timer",
    description: "Set a gradual fade-out or let your sounds play all night. Fall asleep worry-free.",
    icon: "timer" as const,
    backgroundColor: "#2A2820",
  },
] as const;

// Memoized Onboarding Modal Component
const OnboardingModal = React.memo(function OnboardingModal() {
  const { theme } = useTheme();
  const {
    hasCompletedOnboarding,
    setHasCompletedOnboarding,
    isLoadingOnboarding,
  } = useOnboarding();
  const [onboardingStep, setOnboardingStep] = useState(0);

  // Animated values for transitions
  const slideAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const contentOpacityAnim = useRef(new Animated.Value(1)).current;

  // Memoize current screen to prevent object recreation
  const currentScreen = ONBOARDING_SCREENS[onboardingStep];

  // Animate when step changes
  useEffect(() => {
    // Fade out old content
    Animated.parallel([
      Animated.timing(contentOpacityAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 0.9,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      // Fade in new content with slide
      Animated.parallel([
        Animated.timing(contentOpacityAnim, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 500,
          useNativeDriver: true,
        }),
      ]).start();
    });

    slideAnim.setValue(50);
  }, [onboardingStep, contentOpacityAnim, scaleAnim, slideAnim]);

  // Memoize callbacks
  const completeOnboarding = useCallback(async () => {
    await setHasCompletedOnboarding(true);
  }, [setHasCompletedOnboarding]);

  const goBack = useCallback(() => {
    setOnboardingStep((prev) => Math.max(0, prev - 1));
  }, []);

  const goNext = useCallback(() => {
    if (onboardingStep < ONBOARDING_SCREENS.length - 1) {
      setOnboardingStep((prev) => prev + 1);
    } else {
      completeOnboarding();
    }
  }, [onboardingStep, completeOnboarding]);

  // Only show if loading is done and flag is false
  if (isLoadingOnboarding || hasCompletedOnboarding !== false) {
    return null;
  }

  const isFirstStep = onboardingStep === 0;
  const isLastStep = onboardingStep === ONBOARDING_SCREENS.length - 1;
  const progressPercentage = ((onboardingStep + 1) / ONBOARDING_SCREENS.length) * 100;

  return (
    <Modal visible={true} animationType="slide" transparent={false}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
        <View style={{ flex: 1, paddingHorizontal: tokens.spacing.lg }}>
          {/* Header with close button */}
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              paddingVertical: tokens.spacing.md,
              marginBottom: tokens.spacing.lg,
            }}
          >
            <View style={{ width: 30 }} />
            {/* Progress bar */}
            <View
              style={{
                height: 2,
                flex: 1,
                backgroundColor: theme.border,
                borderRadius: 1,
                marginHorizontal: tokens.spacing.md,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  height: "100%",
                  width: `${progressPercentage}%`,
                  backgroundColor: theme.accent,
                  borderRadius: 1,
                }}
              />
            </View>
            <TouchableOpacity onPress={completeOnboarding} style={{ padding: 4 }}>
              <Ionicons
                name="close"
                size={24}
                color={theme.textSecondary}
              />
            </TouchableOpacity>
          </View>

          {/* Main Content */}
          <Animated.View
            style={{
              flex: 1,
              opacity: contentOpacityAnim,
              transform: [
                { scale: scaleAnim },
                { translateY: slideAnim },
              ],
              justifyContent: "space-between",
              paddingVertical: tokens.spacing.lg,
            }}
          >
            {/* Icon Container with enhanced design */}
            <View style={{ alignItems: "center", justifyContent: "center", marginVertical: tokens.spacing.xl }}>
              {/* Background gradient circle */}
              <View
                style={{
                  width: 180,
                  height: 180,
                  borderRadius: 90,
                  backgroundColor: theme.accent,
                  opacity: 0.15,
                  position: "absolute",
                }}
              />
              {/* Icon circle */}
              <View
                style={{
                  width: 120,
                  height: 120,
                  borderRadius: 60,
                  backgroundColor: theme.accent,
                  justifyContent: "center",
                  alignItems: "center",
                  shadowColor: theme.accent,
                  shadowOffset: { width: 0, height: 8 },
                  shadowOpacity: 0.25,
                  shadowRadius: 12,
                  elevation: 8,
                }}
              >
                <Ionicons
                  name={currentScreen.icon}
                  size={56}
                  color={getContrastText(theme.accent)}
                />
              </View>
            </View>

            {/* Text Content */}
            <View style={{ marginVertical: tokens.spacing.lg }}>
              <Text
                style={{
                  fontSize: 28,
                  fontWeight: "700",
                  color: theme.text,
                  textAlign: "center",
                  marginBottom: tokens.spacing.md,
                  letterSpacing: 0.3,
                }}
              >
                {currentScreen.title}
              </Text>
              <Text
                style={{
                  fontSize: 16,
                  lineHeight: 24,
                  color: theme.textSecondary,
                  textAlign: "center",
                  marginBottom: tokens.spacing.lg,
                }}
              >
                {currentScreen.description}
              </Text>
            </View>

            {/* Visual indicators - dots below text */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "center",
                gap: tokens.spacing.sm,
                marginBottom: tokens.spacing.xl,
              }}
            >
              {ONBOARDING_SCREENS.map((_, index) => (
                <Animated.View
                  key={index}
                  style={{
                    width: onboardingStep === index ? 10 : 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor:
                      onboardingStep === index
                        ? theme.accent
                        : theme.border,
                  }}
                />
              ))}
            </View>

            {/* Navigation Buttons */}
            <View style={{ gap: tokens.spacing.md, paddingBottom: tokens.spacing.lg }}>
              <TouchableOpacity
                onPress={goNext}
                style={{
                  paddingVertical: 16,
                  paddingHorizontal: tokens.spacing.lg,
                  borderRadius: tokens.radius.button,
                  backgroundColor: theme.accent,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: tokens.spacing.sm,
                  shadowColor: theme.accent,
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.2,
                  shadowRadius: 8,
                  elevation: 4,
                }}
              >
                <Text
                  style={{
                    color: getContrastText(theme.accent),
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  {isLastStep ? "Get Started" : "Next"}
                </Text>
                <Ionicons
                  name={isLastStep ? "arrow-forward" : "chevron-forward"}
                  size={18}
                  color={getContrastText(theme.accent)}
                />
              </TouchableOpacity>

              {!isFirstStep && (
                <TouchableOpacity
                  onPress={goBack}
                  style={{
                    paddingVertical: 14,
                    paddingHorizontal: tokens.spacing.lg,
                    borderRadius: tokens.radius.button,
                    borderWidth: 1,
                    borderColor: theme.border,
                    backgroundColor: theme.surface,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: tokens.spacing.sm,
                  }}
                >
                  <Ionicons
                    name="chevron-back"
                    size={18}
                    color={theme.text}
                  />
                  <Text
                    style={{
                      color: theme.text,
                      fontSize: 16,
                      fontWeight: "600",
                    }}
                  >
                    Back
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </Animated.View>
        </View>
      </SafeAreaView>
    </Modal>
  );
});

function RootLayoutContent() {
  const [appReady, setAppReady] = useState(false);
  const [loaded] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
  });
  const { isLoadingOnboarding } = useOnboarding();

  // Track if initialization has been done to prevent double execution
  const initRef = useRef(false);

  useEffect(() => {
    // Prevent double initialization
    if (initRef.current) return;

    async function prepare() {
      try {
        // Initialize analytics
        console.log("🔑 Mixpanel Token:", MIXPANEL_TOKEN ? "Found" : "Missing");
        if (MIXPANEL_TOKEN) {
          await Analytics.initialize(MIXPANEL_TOKEN);
          Analytics.trackAppOpened();
        } else {
          console.warn("⚠️ Mixpanel token not found - analytics disabled");
        }

        // Wait for fonts to load and onboarding status to be determined
        if (loaded && !isLoadingOnboarding) {
          initRef.current = true;

          // Hide native splash immediately since we have custom splash
          await SplashScreen.hideAsync();

          // Show custom splash for minimum duration (smoother UX)
          await new Promise((resolve) => setTimeout(resolve, 1500));

          // Mark app as ready
          setAppReady(true);
        }
      } catch (error) {
        console.warn("Error preparing app:", error);
        // Ensure app shows even if there's an error
        setAppReady(true);
      }
    }

    prepare();
  }, [loaded, isLoadingOnboarding]);

  // Track app state changes - separate effect with stable reference
  useEffect(() => {
    const handleAppStateChange = (nextAppState: string) => {
      if (nextAppState === "background" || nextAppState === "inactive") {
        Analytics.trackAppClosed();
        Analytics.flush();
      } else if (nextAppState === "active") {
        Analytics.trackAppOpened();
      }
    };

    const subscription = AppState.addEventListener(
      "change",
      handleAppStateChange,
    );
    return () => subscription.remove();
  }, []);

  // Show custom splash while loading fonts, during minimum splash duration, or waiting for onboarding status
  if (!loaded || !appReady || isLoadingOnboarding) {
    return (
      <ThemeProvider>
        <CustomSplash />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <ToastProvider>
        <NotificationProvider>
          <AccessibilityProvider>
            <RevenueCatProvider>
              <BackgroundPlayProvider>
                <QuickPlayProvider>
                  <ScrollProvider>
                    <Stack
                      screenOptions={{
                        contentStyle: { backgroundColor: "#0A0903" },
                      }}
                    >
                      <Stack.Screen
                        name="(tabs)"
                        options={{ headerShown: false }}
                      />
                      <Stack.Screen name="+not-found" />
                    </Stack>
                    <StatusBar style="auto" />

                    {/* Onboarding Modal - inside providers */}
                    <OnboardingModal />
                  </ScrollProvider>
                </QuickPlayProvider>
              </BackgroundPlayProvider>
            </RevenueCatProvider>
          </AccessibilityProvider>
        </NotificationProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider style={{ backgroundColor: "#0A0903" }}>
      <OnboardingProvider>
        <RootLayoutContent />
      </OnboardingProvider>
    </SafeAreaProvider>
  );
}
