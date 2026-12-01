import "@/src/touch-error-filter";
import { useCallback, useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { LogBox, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { useFonts } from "expo-font";

import { Icon } from "@/src/components/icon";
import { ErrorBoundary } from "@/src/components/error-boundary";
import { queryClient } from "@/src/query-client";
import { ToastProvider } from "@/src/components/toast";
import { UserProvider } from "@/src/user";
import { Welcome } from "@/src/components/welcome";
import { useTheme } from "@/src/theme";

// Disable logbox errors etc so that users can see the app
// and agent works as expected.
LogBox.ignoreAllLogs(true);

export default function RootLayout() {
  const { colors } = useTheme();
  // Almarai Arabic family — regular for body, extra-bold for big numbers.
  const [fontsLoaded, fontError] = useFonts({
    Almarai: require("../assets/fonts/Almarai-Regular.ttf"),
    "Almarai-Bold": require("../assets/fonts/Almarai-Bold.ttf"),
    "Almarai-ExtraBold": require("../assets/fonts/Almarai-ExtraBold.ttf"),
  });
  // Never block the app on fonts: continue on error or after a short timeout
  // (falls back to the system font instead of a blank white screen).
  const [fontTimeout, setFontTimeout] = useState(false);
  const canRender = fontsLoaded || !!fontError || fontTimeout;
  const [showWelcome, setShowWelcome] = useState(true);
  const hideWelcome = useCallback(() => setShowWelcome(false), []);

  useEffect(() => {
    const t = setTimeout(() => setFontTimeout(true), 4000);
    return () => clearTimeout(t);
  }, []);

  // One app level ErrorBoundary; a render crash shows a reload screen
  // instead of a blank app. GestureHandlerRootView must wrap the whole tree
  // or any gesture/swipe/drawer screen crashes in Expo Go.
  if (!canRender) return <View style={[styles.root, { backgroundColor: colors.surface }]} />;

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: colors.surface }]}>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <KeyboardProvider>
            <UserProvider>
              <ToastProvider>
                {/* Prewarm the vector icon font so glyphs render on first paint (Expo Go Android) */}
                <View style={styles.prewarm} pointerEvents="none">
                  <Icon name="cube" size={1} />
                </View>
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }} />
                {showWelcome ? <Welcome onDone={hideWelcome} /> : null}
              </ToastProvider>
            </UserProvider>
          </KeyboardProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  prewarm: {
    position: "absolute",
    width: 1,
    height: 1,
    opacity: 0,
  },
});
