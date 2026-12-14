// contexts/ThemeContext.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import React, { createContext, useContext, useEffect, useState } from "react";
import { tokens, getColors } from "../theme/tokens";

// Map tokens to the existing theme shape for backward compatibility
const createThemeFromTokens = (colorScheme: "dark" | "light") => {
  const tokenColors = getColors(colorScheme);
  const categoryColors = tokens.categoryColors;

  return {
    // Core backgrounds
    background: tokenColors.background,
    surface: tokenColors.surface,
    card: tokenColors.surfaceRaised,

    // Borders and dividers
    border: tokenColors.border,
    tabBarBorder: tokenColors.border,

    // Typography hierarchy
    text: tokenColors.textPrimary,
    textSecondary: tokenColors.textSecondary,
    textMuted: tokenColors.textSecondary,
    sectionHeader: tokenColors.textPrimary,

    // Interface
    tabBar: tokenColors.background,

    // Accent colors
    primary: tokenColors.accent,
    secondary: tokenColors.accentPressed,
    accent: tokenColors.accent,

    // Status colors - keep these for compatibility
    success: "#6eb3d4",
    warning: "#d4a46c",
    error: "#d46c6c",

    // Category colors from tokens
    rain: categoryColors.nature,
    ocean: categoryColors.nature,
    forest: categoryColors.nature,
    fire: categoryColors.urban,
    night: categoryColors.sleep,
    urban: categoryColors.urban,

    // Controls
    switchTrackOff: tokenColors.border,
    switchThumbOff: tokenColors.accent,
  };
};

export const themes = {
  dark: createThemeFromTokens("dark"),
  light: createThemeFromTokens("light"),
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
