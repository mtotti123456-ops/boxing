// Manager-only: search a material across ALL boxes, grouped by material,
// showing which box has it and how many.

import { useState } from "react";
import { ActivityIndicator, FlatList, Keyboard, Pressable, Text, TextInput, View } from "react-native";
import { Redirect, router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, qk } from "@/src/api";
import type { SearchRow } from "@/src/api";
import { Icon } from "@/src/components/icon";
import { Screen, AppHeader } from "@/src/components/screen";
import { makeStyles, rtlText, spacing, useTheme } from "@/src/theme";
import { useUser } from "@/src/user";

const useStyles = makeStyles((colors) => ({
  searchWrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  searchBar: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surfaceTertiary,
    borderRadius: 999,
    paddingHorizontal: 16,
    height: 52,
  },
  searchInput: { flex: 1, color: colors.onSurface, fontFamily: "Almarai-Bold", fontSize: 16, textAlign: "right" },
  list: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl },
  group: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
  },
  groupHead: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  groupName: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-ExtraBold", fontSize: 18 },
  groupTotal: { ...rtlText, color: colors.onBrandTertiary, fontFamily: "Almarai-Bold", fontSize: 13 },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.divider },
  dot: { width: 12, height: 12, borderRadius: 999 },
  boxName: { ...rtlText, color: colors.onSurfaceSecondary, fontFamily: "Almarai-Bold", fontSize: 15, flex: 1 },
  qty: { fontFamily: "Almarai-ExtraBold", fontSize: 22, color: colors.successText, minWidth: 48, textAlign: "left" },
  qtyZero: { ...rtlText, fontFamily: "Almarai-Bold", fontSize: 14, color: colors.errorText },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md },
  hint: { ...rtlText, color: colors.muted, fontFamily: "Almarai", fontSize: 15, textAlign: "center" },
}));

type Group = { material: string; rows: SearchRow[]; total: number };

export default function SearchScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, ready } = useUser();
  const [q, setQ] = useState("");

  const searchQuery = useQuery({
    queryKey: qk.search(q),
    queryFn: () => api.search(q),
    enabled: !!user && user.role === "manager" && q.trim().length > 0,
  });

  if (!ready) return null;
  if (!user || user.role !== "manager") return <Redirect href="/" />;

  const rows = searchQuery.data ?? [];
  const groups: Group[] = [];
  const index = new Map<string, Group>();
  for (const r of rows) {
    const existing = index.get(r.material);
    if (existing) {
      existing.rows.push(r);
      existing.total += r.qty;
    } else {
      const group = { material: r.material, rows: [r], total: r.qty };
      index.set(r.material, group);
      groups.push(group);
    }
  }

  return (
    <Screen>
      <AppHeader title="البحث في المواد" subtitle="ابحث عن مادة في كل الصناديق" onBack={() => router.back()} />

      <View style={styles.searchWrap}>
        <View style={styles.searchBar}>
          <Icon name="search" size={20} color={colors.muted} />
          <TextInput
            testID="search-input"
            style={styles.searchInput}
            value={q}
            onChangeText={setQ}
            placeholder="مثال: شريطي 8M"
            placeholderTextColor={colors.muted}
            autoFocus
            returnKeyType="search"
            onSubmitEditing={() => Keyboard.dismiss()}
          />
          {q.length > 0 ? (
            <Pressable testID="search-clear-button" onPress={() => setQ("")} hitSlop={8}>
              <Icon name="close" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {q.trim().length === 0 ? (
        <View style={styles.center}>
          <View style={{ marginBottom: 8 }}>
            <Icon name="search" size={34} color={colors.onSurfaceTertiary} />
          </View>
          <Text style={styles.hint}>اكتب اسم المادة للبحث في كل الصناديق</Text>
        </View>
      ) : searchQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brandSecondary} />
        </View>
      ) : groups.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.hint} testID="search-empty-state">
            لم يتم العثور على مواد مطابقة
          </Text>
        </View>
      ) : (
        <FlatList
          data={groups}
          keyExtractor={(g) => g.material}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing.xl }]}
          renderItem={({ item }) => (
            <View style={styles.group}>
              <View style={styles.groupHead}>
                <Text style={styles.groupName}>{item.material}</Text>
                <Text style={styles.groupTotal}>المجموع: {item.total}</Text>
              </View>
              {item.rows.map((r) => (
                <View key={`${r.material}-${r.box_name}`} style={styles.row}>
                  <View style={[styles.dot, { backgroundColor: r.box_color }]} />
                  <Text style={styles.boxName}>{r.box_name}</Text>
                  {r.qty > 0 ? (
                    <Text style={styles.qty}>{r.qty}</Text>
                  ) : (
                    <Text style={styles.qtyZero}>خلص - 0</Text>
                  )}
                </View>
              ))}
            </View>
          )}
        />
      )}
    </Screen>
  );
}
