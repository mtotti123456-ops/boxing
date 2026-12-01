// Welcome screen shown for 3 seconds when the app opens: the owner's logo
// (with his name in the image) and "WELCOME", then it fades away.

import { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, useWindowDimensions } from "react-native";
import { Image } from "expo-image";

import { useTheme } from "@/src/theme";

// Public URL of the logo the owner uploaded (Emergent asset storage).
const LOGO_URL = "https://customer-assets-39nsmqrw.emergentagent.net/job_box-manager-11--8devbd8p/artifacts/46244075e7dc721b_IMG_2360.jpeg";
// Background of the logo image, so the picture blends into the screen.
const LOGO_BG = "#0E1329";

export function Welcome({ onDone }: { onDone: () => void }) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const opacity = useRef(new Animated.Value(1)).current;
  const size = Math.min(460, width - 32, height * 0.6);

  useEffect(() => {
    const t = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => onDone());
    }, 3000);
    return () => clearTimeout(t);
  }, [opacity, onDone]);

  return (
    <Animated.View style={[styles.root, { opacity, backgroundColor: LOGO_BG }]} testID="welcome-screen">
      <Image source={{ uri: LOGO_URL }} style={{ width: size, height: size }} contentFit="contain" transition={200} testID="welcome-logo" />
      <Text style={[styles.welcome, { color: colors.accent }]} testID="welcome-text">
        WELCOME
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", gap: 8 },
  welcome: { fontFamily: "Almarai-ExtraBold", fontSize: 30, letterSpacing: 6 },
});
