// "الصق القائمة" tool (from the owner's desktop script): paste a list and
// tap احسب. For every line, the LAST whole number in it is added to the
// total, e.g. "شريطي 8M 2" adds 2 ("8M" is not a whole number).

import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/src/components/icon";
import { AppHeader, Screen } from "@/src/components/screen";
import { makeStyles, rtlText, spacing, useTheme } from "@/src/theme";

// Arabic-Indic (٠-٩) and Persian (۰-۹) digits -> 0-9.
function toLatinDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function sumList(text: string): { total: number; lines: number } {
  let total = 0;
  let lines = 0;
  for (const line of toLatinDigits(text).split("\n")) {
    const nums = line.split(/\s+/).filter((t) => /^\d+$/.test(t));
    if (nums.length) {
      total += parseInt(nums[nums.length - 1], 10);
      lines += 1;
    }
  }
  return { total, lines };
}

const useStyles = makeStyles((colors) => ({
  scroll: { padding: spacing.lg, gap: spacing.md },
  label: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-Bold", fontSize: 16 },
  input: {
    minHeight: 260,
    borderRadius: 14,
    backgroundColor: colors.surfaceTertiary,
    color: colors.onSurface,
    fontFamily: "Almarai",
    fontSize: 16,
    lineHeight: 26,
    padding: 14,
    textAlign: "right",
    textAlignVertical: "top",
  },
  row: { flexDirection: "row-reverse", gap: spacing.sm },
  calcBtn: {
    flex: 1,
    height: 56,
    borderRadius: 999,
    backgroundColor: colors.accent,
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  calcBtnText: { color: colors.onAccent, fontFamily: "Almarai-ExtraBold", fontSize: 18 },
  clearBtn: {
    width: 56,
    height: 56,
    borderRadius: 999,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  resultCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    alignItems: "center",
    gap: 4,
  },
  resultText: { color: colors.onSurface, fontFamily: "Almarai-ExtraBold", fontSize: 30, textAlign: "center" },
  resultSub: { ...rtlText, color: colors.muted, fontFamily: "Almarai", fontSize: 13, textAlign: "center" },
}));

export default function CalcScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ total: number; lines: number } | null>(null);

  return (
    <Screen>
      <AppHeader title="حساب المجموع" subtitle="يجمع آخر رقم في كل سطر" onBack={() => router.back()} />
      <KeyboardAwareScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + spacing.xl }]}
        keyboardShouldPersistTaps="handled"
        bottomOffset={16}
      >
        <Text style={styles.label}>الصق القائمة</Text>
        <TextInput
          testID="calc-input"
          style={styles.input}
          value={text}
          onChangeText={(t) => {
            setText(t);
            setResult(null);
          }}
          multiline
          placeholder={"مثال: شريطي 8M 2"}
          placeholderTextColor={colors.muted}
        />
        <View style={styles.row}>
          <Pressable testID="calc-button" style={styles.calcBtn} onPress={() => setResult(sumList(text))}>
            <Icon name="calculator" size={20} color={colors.onAccent} />
            <Text style={styles.calcBtnText}>احسب</Text>
          </Pressable>
          <Pressable
            testID="calc-clear-button"
            accessibilityLabel="مسح"
            style={styles.clearBtn}
            onPress={() => {
              setText("");
              setResult(null);
            }}
          >
            <Icon name="trash" size={20} color={colors.errorText} />
          </Pressable>
        </View>
        {result ? (
          <View style={styles.resultCard}>
            <Text style={styles.resultText} testID="calc-result">
              المجموع = {result.total}
            </Text>
            <Text style={styles.resultSub}>من {result.lines} سطر فيه رقم</Text>
          </View>
        ) : null}
      </KeyboardAwareScrollView>
    </Screen>
  );
}
