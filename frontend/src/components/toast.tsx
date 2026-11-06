// Toast host: mounted high in the tree (inside the root layout), never Alert.

import { createContext, useCallback, useContext, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Animated, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { makeStyles, useTheme } from "@/src/theme";

type ToastKind = "success" | "error" | "info";
type ToastState = { msg: string; kind: ToastKind; id: number };

const ToastContext = createContext<{ show: (msg: string, kind?: ToastKind) => void } | null>(null);

const useStyles = makeStyles((colors) => ({
  host: {
    position: "absolute",
    alignSelf: "center",
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
    maxWidth: "88%",
    shadowColor: "#000000",
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  msg: { fontFamily: "Almarai-Bold", fontSize: 14, textAlign: "center" },
}));

export function ToastProvider({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const [toast, setToast] = useState<ToastState | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (msg: string, kind: ToastKind = "info") => {
      setToast({ msg, kind, id: Date.now() });
      opacity.setValue(0);
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setToast(null));
      }, 2200);
    },
    [opacity],
  );

  const bg =
    toast?.kind === "success" ? colors.success : toast?.kind === "error" ? colors.error : colors.brandPrimary;
  const fg =
    toast?.kind === "success" ? colors.onSuccess : toast?.kind === "error" ? colors.onError : colors.onBrandPrimary;

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {toast ? (
        <Animated.View
          key={toast.id}
          pointerEvents="none"
          style={[styles.host, { top: insets.top + 52, opacity, backgroundColor: bg }]}
          testID="toast-host"
        >
          <Text style={[styles.msg, { color: fg }]}>{toast.msg}</Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
