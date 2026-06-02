// contexts/ThemeContext.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import React, { createContext, useContext, useEffect, useState } from "react";

// White Noise App Color Palette
export const themes = {
  dark: {
    // Core backgrounds - deep navy sleep theme
    background: "#0A0E1A",
    surface: "#161B2E",
    card: "#161B2E",

    // Borders and dividers - subtle navy contrast
    border: "#1e2637",
    tabBarBorder: "#1e2637",

    // Typography hierarchy
    text: "#ffffff",
    textSecondary: "#a8b0c8",
    textMuted: "#7a84a0",
    sectionHeader: "#ffffff",

    // Interface
    tabBar: "#0A0E1A",

    // Accent colors - soft indigo theme
    primary: "#6C7CE0",
    secondary: "#7c6dd4",
    accent: "#6C7CE0",

    // Status colors - cool-toned
    success: "#6eb3d4",
    warning: "#d4a46c",
    error: "#d46c6c",

    // Sound category colors - cool, muted
    rain: "#5b8dd4",
    ocean: "#4fa3a8",
    forest: "#5a8a9a",
    fire: "#c48a6c",
    night: "#8b7fa3",
    urban: "#7a7a8a",

    // Controls
    switchTrackOff: "#1e2637",
    switchThumbOff: "#6C7CE0",
  },

  light: {
    // Core backgrounds - light sleep theme
    background: "#f0f3fa",
    surface: "#ffffff",
    card: "#ffffff",

    // Borders - subtle cool tone
    border: "#e0e5f0",
    tabBarBorder: "#e0e5f0",

    // Typography - cool tones
    text: "#1a1f35",
    textSecondary: "#5a6478",
    textMuted: "#7a8298",
    sectionHeader: "#1a1f35",

    // Interface
    tabBar: "#ffffff",
    tabBarInactive: "#a0a8c0",
    tabBarActive: "#6C7CE0",

    // Accent - soft indigo
    primary: "#6C7CE0",
    primaryMuted: "#8a9ae8",
    secondary: "#7c6dd4",
    accent: "#6C7CE0",

    // Status - cool-toned
    success: "#6eb3d4",
    warning: "#d4a46c",
    error: "#d46c6c",

    // Sound categories - cool pastels
    rain: "#8e9baa",
    ocean: "#89a3a7",
    forest: "#8a9aa0",
    fire: "#b8a089",
    night: "#9b93a8",
    urban: "#94908b",

    // Controls
    switchTrackOff: "#e5e9f5",
    switchTrackOn: "#6C7CE0",
    switchThumbOff: "#ffffff",
    switchThumbOn: "#ffffff",

    // Cards - subtle depth
    cardShadow: "rgba(26, 31, 53, 0.06)",

    // Pro banner
    proBannerBg: "#7c6dd4",
  },
};

export type Theme = typeof themes.dark;
export type ThemeMode = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  themeMode: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [themeMode, setThemeMode] = useState<ThemeMode>("dark");
  const [isLoading, setIsLoading] = useState(true);

  // Load theme from storage on app start
  useEffect(() => {
    loadTheme();
  }, []);

  const loadTheme = async () => {
    try {
      const savedTheme = await AsyncStorage.getItem("theme");
      if (savedTheme && (savedTheme === "light" || savedTheme === "dark")) {
        setThemeMode(savedTheme as ThemeMode);
      }
    } catch (error) {
      console.error("Error loading theme:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveTheme = async (mode: ThemeMode) => {
    try {
      await AsyncStorage.setItem("theme", mode);
    } catch (error) {
      console.error("Error saving theme:", error);
    }
  };

  const toggleTheme = () => {
    const newMode = themeMode === "dark" ? "light" : "dark";
    setThemeMode(newMode);
    saveTheme(newMode);
  };

  const setTheme = (mode: ThemeMode) => {
    setThemeMode(mode);
    saveTheme(mode);
  };

  const theme = themes[themeMode];

  if (isLoading) {
    return null; // Or a loading component
  }

  return (
    <ThemeContext.Provider value={{ theme, themeMode, toggleTheme, setTheme }}>
      <StatusBar style={themeMode === "dark" ? "light" : "dark"} />
      {children}
    </ThemeContext.Provider>
  );
};
