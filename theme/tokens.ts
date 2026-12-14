// Design tokens from AGENTS.md
export const tokens = {
  colors: {
    dark: {
      background: "#0A0903",
      surface: "#15130C",
      surfaceRaised: "#1F1C12",
      border: "#2E2A1B",
      textPrimary: "#F4EFE3",
      textSecondary: "#A39D8A",
      accent: "#F2B84B",
      accentPressed: "#C98F2E",
      timer: "#5B5FA8",
    },
    light: {
      background: "#FAF6EC",
      surface: "#FFFFFF",
      surfaceRaised: "#FFFFFF",
      border: "#E6DFCC",
      textPrimary: "#1C1A12",
      textSecondary: "#6B6554",
      accent: "#6FA77A",
      accentPressed: "#5a8f67",
      timer: "#5B5FA8",
    },
  },
  categoryColors: {
    nature: "#6FA77A",
    urban: "#7A8FB0",
    ambient: "#B58BC4",
    sleep: "#E0A36B",
  },
  radius: {
    tile: 20,
    button: 24,
    card: 16,
    small: 8,
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
  },
  typography: {
    heading: {
      fontFamily: "Fraunces",
      fontSize: 24,
      fontWeight: "700" as const,
      lineHeight: 32,
    },
    headingLarge: {
      fontFamily: "Fraunces",
      fontSize: 32,
      fontWeight: "700" as const,
      lineHeight: 40,
    },
    body: {
      fontFamily: "DM Sans",
      fontSize: 16,
      fontWeight: "400" as const,
      lineHeight: 24,
    },
    bodySmall: {
      fontFamily: "DM Sans",
      fontSize: 14,
      fontWeight: "400" as const,
      lineHeight: 20,
    },
    label: {
      fontFamily: "DM Sans",
      fontSize: 12,
      fontWeight: "600" as const,
      lineHeight: 16,
    },
  },
  touch: {
    minTarget: 44,
  },
  animation: {
    fast: 300,
    normal: 500,
    slow: 1000,
  },
};

export type ColorScheme = "dark" | "light";

export const getColors = (scheme: ColorScheme) => tokens.colors[scheme];

export const getCategoryColor = (
  category: string | undefined,
): string => {
  const normalized = (category || "").toLowerCase();
  if (normalized.includes("nature")) return tokens.categoryColors.nature;
  if (normalized.includes("urban")) return tokens.categoryColors.urban;
  if (normalized.includes("ambient")) return tokens.categoryColors.ambient;
  if (normalized.includes("sleep")) return tokens.categoryColors.sleep;
  return tokens.categoryColors.nature;
};

/**
 * Get the appropriate text color for a background to maintain WCAG AA contrast.
 * Returns white for dark backgrounds, dark text for light backgrounds.
 */
export const getContrastText = (backgroundColor: string): string => {
  // Calculate relative luminance for WCAG contrast
  const hex = backgroundColor.replace("#", "");
  const r = parseInt(hex.substr(0, 2), 16) / 255;
  const g = parseInt(hex.substr(2, 2), 16) / 255;
  const b = parseInt(hex.substr(4, 2), 16) / 255;

  const luminance =
    0.299 * r + 0.587 * g + 0.114 * b;

  // If luminance > 0.5, background is light, use dark text
  return luminance > 0.5 ? "#1C1A12" : "#FFFFFF";
};
