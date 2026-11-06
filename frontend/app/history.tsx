// Manager-only: full history log (who, what, how many, date — no clock time).
// Filterable per box with a chip row.

import { useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import dayjs from "dayjs";

import { api, qk } from "@/src/api";
import type { HistoryEntry } from "@/src/api";
import { Icon } from "@/src/components/icon";
import { Screen, AppHeader } from "@/src/components/screen";
import { makeStyles, rtlText, spacing, useTheme } from "@/src/theme";
import { useUser } from "@/src/user";

const useStyles = makeStyles((colors) => ({
  chips: { flexGrow: 0, flexShrink: 0, height: 56 },
  chip: {
    height: 36,
    borderRadius: 999,
    paddingHorizontal: 16,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  chipSelected: { backgroundColor: colors.brandPrimary },
  chipText: { ...rtlText, color: colors.onSurfaceTertiary, fontFamily: "Almarai-Bold", fontSize: 13 },
  chipTextSelected: { color: colors.onBrandPrimary },
  list: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl },
  card: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
  },
  topRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  userWrap: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  user: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-Bold", fontSize: 15 },
  roleTag: { ...rtlText, color: colors.onSurfaceTertiary, fontFamily: "Almarai", fontSize: 12 },
  date: { ...rtlText, color: colors.muted, fontFamily: "Almarai", fontSize: 13 },
  actionRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8, flexWrap: "wrap" },
  actionText: { ...rtlText, color: colors.onSurfaceSecondary, fontFamily: "Almarai", fontSize: 14 },
  materialName: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-ExtraBold", fontSize: 16 },
  deltaChip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  deltaText: { fontFamily: "Almarai-ExtraBold", fontSize: 14 },
  boxChip: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: colors.surfaceTertiary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  boxChipText: { ...rtlText, color: colors.onSurfaceTertiary, fontFamily: "Almarai-Bold", fontSize: 12 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md },
  emptyText: { ...rtlText, color: colors.muted, fontFamily: "Almarai-Bold", fontSize: 15, textAlign: "center" },
}));

const ACTION_LABEL: Record<HistoryEntry["action"], string> = {
  add: "أضاف",
  sub: "أنقص",
  set: "عدّل إلى",
};

export default function HistoryScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, ready } = useUser();
  const [boxFilter, setBoxFilter] = useState("");
  // RTL chip strip: start at the right edge so "الكل" is visible first.
  const chipsRef = useRef<ScrollView>(null);

  const boxesQuery = useQuery({
    queryKey: qk.boxes("manager", ""),
    queryFn: () => api.boxes("manager", ""),
    enabled: !!user && user.role === "manager",
  });
  const historyQuery = useQuery({
    queryKey: qk.history(boxFilter),
    queryFn: () => api.history(boxFilter),
    enabled: !!user && user.role === "manager",
  });

  if (!ready) return null;
  if (!user || user.role !== "manager") return <Redirect href="/" />;

  const boxes = boxesQuery.data ?? [];
  const entries = historyQuery.data ?? [];

  return (
    <Screen>
      <AppHeader title="سجل العمليات" subtitle="كل إضافة ونقص في كل الصناديق" onBack={() => router.back()} />

      <ScrollView
        ref={chipsRef}
        horizontal
        onContentSizeChange={() => chipsRef.current?.scrollToEnd({ animated: false })}
        showsHorizontalScrollIndicator={false}
        style={styles.chips}
        contentContainerStyle={{ flexDirection: "row-reverse", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg }}
      >
        {[
          { name: "", label: "الكل" },
          ...boxes.map((b) => ({ name: b.name, label: b.name })),
        ].map((chip) => (
          <Pressable
            key={chip.label}
            testID={`history-chip-${chip.label.toLowerCase()}`}
            style={[styles.chip, boxFilter === chip.name && styles.chipSelected]}
            onPress={() => setBoxFilter(chip.name)}
          >
            <Text style={[styles.chipText, boxFilter === chip.name && styles.chipTextSelected]}>{chip.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {historyQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brandSecondary} />
        </View>
      ) : entries.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyText} testID="history-empty-state">
            لا توجد عمليات مسجلة في السجل
          </Text>
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(e) => e.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing.xl }]}
          renderItem={({ item }) => {
            const positive = item.action === "set" ? null : item.delta > 0;
            return (
              <View style={styles.card} testID="history-entry">
                <View style={styles.topRow}>
                  <View style={styles.userWrap}>
                    <View style={styles.avatar}>
                      <Icon name="person" size={16} color={colors.onBrandTertiary} />
                    </View>
                    <Text style={styles.user}>{item.user}</Text>
                    <Text style={styles.roleTag}>{item.role === "manager" ? "مدير" : "فني"}</Text>
                  </View>
                  {/* Date only — no clock time anywhere in the app */}
                  <Text style={styles.date}>{dayjs(item.created_at).format("YYYY/MM/DD")}</Text>
                </View>
                <View style={styles.actionRow}>
                  <Text style={styles.actionText}>{ACTION_LABEL[item.action]}</Text>
                  <Text style={styles.materialName}>{item.material}</Text>
                  <View
                    style={[
                      styles.deltaChip,
                      {
                        backgroundColor:
                          item.action === "set"
                            ? colors.brandTertiary
                            : positive
                              ? `${colors.success}26`
                              : `${colors.error}26`,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.deltaText,
                        {
                          color:
                            item.action === "set" ? colors.onBrandTertiary : positive ? colors.successText : colors.errorText,
                        },
                      ]}
                    >
                      {item.action === "set" ? `=${item.after}` : `${item.delta > 0 ? "+" : ""}${item.delta}`}
                    </Text>
                  </View>
                  <View style={styles.boxChip}>
                    <Text style={styles.boxChipText}>{item.box_name}</Text>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}
    </Screen>
  );
}
