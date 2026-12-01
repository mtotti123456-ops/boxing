// Design tokens for this app. Dark-only "dark blue utility" theme, filled
// from /app/design_guidelines.json. The app is Arabic-first (RTL) for field
// technicians: high-contrast surfaces, big bold numbers.
//
// The keys match the "color" block of /app/design_guidelines.json. Keep every
// key; do not add a second theme or colors file; do not write color literals
// in components (dynamic data colors from the API are the only exception).
//
// Styling a screen or component: build the sheet with makeStyles so colors
// and layout live together:
//   const useStyles = makeStyles((colors) => ({
//     card: { backgroundColor: colors.surfaceSecondary, padding: 16 },
//   }));
// For color props that are not styles (icon color, placeholderTextColor,
// ActivityIndicator) read useTheme().colors inside the component.

import { useMemo } from "react";
import { Appearance, StyleSheet, useColorScheme } from "react-native";

export type ColorScheme = "light" | "dark";

// Shared RTL text props — every Arabic Text style spreads these.
export const rtlText = { textAlign: "right" as const, writingDirection: "rtl" as const };

// Almarai Arabic family (loaded in app/_layout.tsx).
export const fonts = { regular: "Almarai", bold: "Almarai-Bold", extraBold: "Almarai-ExtraBold" } as const;

// 8pt grid spacing (from design_guidelines.json).
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { sm: 8, md: 14, lg: 22, pill: 999 } as const;

const light = {
  // ---------------------------------------------------------------------------
  // Surfaces: backgrounds, from the screen down to small fills.
  // Each `on` key is the text and icon color for that background.
  // ---------------------------------------------------------------------------
  surface: "#0E1525",
  onSurface: "#F0F4F8",
  surfaceSecondary: "#17223B",
  onSurfaceSecondary: "#FFFFFF",
  surfaceTertiary: "#223154",
  onSurfaceTertiary: "#94A3B8",
  surfaceInverse: "#FFFFFF",
  onSurfaceInverse: "#0E1525",
  muted: "#94A3B8",

  // ---------------------------------------------------------------------------
  // Brand: the identity color and the fills built from it.
  // ---------------------------------------------------------------------------
  brand: "#1D4ED8",
  onBrand: "#FFFFFF",
  brandPrimary: "#2563EB",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#3B82F6",
  onBrandSecondary: "#FFFFFF",
  brandTertiary: "#1E3A8A",
  onBrandTertiary: "#93C5FD",

  // ---------------------------------------------------------------------------
  // Status: semantic only, never decorative.
  // ---------------------------------------------------------------------------
  success: "#059669",
  onSuccess: "#ECFDF5",
  warning: "#D97706",
  onWarning: "#FFFBEB",
  error: "#DC2626",
  onError: "#FEF2F2",
  info: "#0284C7",
  onInfo: "#F0F9FF",

  // ---------------------------------------------------------------------------
  // Lines
  // ---------------------------------------------------------------------------
  border: "#273752",
  borderStrong: "#3B82F6",
  divider: "#1E293B",

  // ---------------------------------------------------------------------------
  // Extras for this app: scrim over content + brighter status text tones
  // readable on the dark navy surfaces.
  // ---------------------------------------------------------------------------
  overlay: "rgba(4, 10, 22, 0.72)",
  successText: "#34D399",
  errorText: "#F87171",
  // Bright cyan from the owner's desktop tool ("WELCOME" text).
  accent: "#00CFFF",
  onAccent: "#0A1A3A",
};

export type ThemeColors = typeof light;

export const defaultScheme = "light" satisfies ColorScheme;

export const themes: { light: ThemeColors; dark?: ThemeColors } = { light };

// In-app theme toggle, only after `dark` exists in `themes`.
export function setColorScheme(scheme: ColorScheme | null) {
  // RN 0.86 re-reads the device scheme only for the literal "unspecified";
  // null would pin useColorScheme() to null and the app to light.
  Appearance.setColorScheme?.(scheme ?? "unspecified");
}

// Keep native surfaces (alerts, pickers, navigation chrome) on the schemes this
// app ships: light only forces light; once `dark` exists the device decides.
// Optional call because react-native-web does not implement it.
setColorScheme?.(themes.dark ? null : defaultScheme);

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const scheme: ColorScheme = (system === "light" || system === "dark") && themes[system] ? system : defaultScheme;
  return { scheme, colors: themes[scheme] ?? themes.light };
}

// Themed StyleSheet: returns a hook that builds the sheet from the active
// scheme's colors and memoizes it until the scheme changes.
export function makeStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  factory: (colors: ThemeColors) => T & StyleSheet.NamedStyles<any>,
): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)), [colors]);
  };
}
