// Lightweight bottom sheet built on RN Modal (slide-up card + dim backdrop).
// Content is scrollable + keyboard-safe so action buttons never fall out of
// reach on small screens (react-native-keyboard-controller, native only).

import type { ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";

import { Icon } from "@/src/components/icon";
import { makeStyles, rtlText, useTheme } from "@/src/theme";

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.surfaceSecondary,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 10,
    paddingHorizontal: 16,
    maxHeight: "85%",
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  handle: { alignSelf: "center", width: 44, height: 4, borderRadius: 999, backgroundColor: colors.surfaceTertiary, marginBottom: 10 },
  head: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  title: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-ExtraBold", fontSize: 18, flex: 1 },
  closeBtn: { width: 40, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center" },
}));

export function Sheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const content = (
    <View style={styles.backdrop}>
      <Pressable style={styles.flex} onPress={onClose} accessibilityLabel="إغلاق" testID="sheet-backdrop" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.handle} />
        <View style={styles.head}>
          <Text style={styles.title}>{title}</Text>
          <Pressable testID="sheet-close-button" onPress={onClose} style={styles.closeBtn}>
            <Icon name="close" size={18} color={colors.onSurfaceTertiary} />
          </Pressable>
        </View>
        <ScrollView
          style={styles.scroll}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </View>
    </View>
  );
  return (
    <Modal transparent visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      {Platform.OS === "web" ? (
        content
      ) : (
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.flex}>
          {content}
        </KeyboardAvoidingView>
      )}
    </Modal>
  );
}
